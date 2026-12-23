/** Small, explicit XLSX/XLTX data profile -> XLSB. Publication and authorization belong to office-export. */
import { mkdtempSync, realpathSync, writeFileSync } from '../../util/fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { z } from 'zod';
import { PosError } from '../../../core/contracts/errors';
import { findActiveContent } from '../../../core/documents/active-content';
import { attr, elements, innerText, parseXml, rawDepthExceeds, rawNodeCount, rootElement, walk, type XmlElement } from '../../../core/documents/xml';
import { checkSealedOutcome, checkXlsbPageResult, XLSB_ENGINE_SHA256, XLSB_MAX_OUTPUT_BYTES, XLSB_WORKER_SHA256, type XlsbPageInput } from '../../../core/documents/sealed-readers';
import { decodeXstring, sharedStrings, workbookSheets } from '../../../core/imports/xlsx';
import { appIsPackaged } from '../../app/packaged';
import { readBoundedFile } from '../../util/bounded-file';
import type { ExternalProcessResult } from '../../util/external-process';
import { runNodeModule, type NodeRunOptions } from '../../util/node-process';
import { runInWorkDirectory } from '../../util/files';
import { sha256 } from '../../util/hash';
import { ZipReader } from '../../util/zip';
import { checkMainType, invalidPackage, packageParts, partText, type Entry } from './package';

export const XLSB_LIMITS = Object.freeze({ sourceBytes: 5 * 1024 * 1024, expandedBytes: 20 * 1024 * 1024,
  outputBytes: XLSB_MAX_OUTPUT_BYTES, entries: 128, nodes: 200_000, depth: 64, sheets: 8,
  cells: 10_000, positions: 10_000, text: 1_000_000, cellText: 32_767, styles: 64, merges: 128 });
/** Pinned in the built application, not trusted from a replaceable component manifest. */
export { XLSB_ENGINE_SHA256, XLSB_WORKER_SHA256 };
export const XLSB_ENGINE = 'SheetJS CE 0.20.3' as const;
export const XLSB_WARNINGS = [
  'Export de données XLSB limité : formules, plages nommées, protections et fonctions complexes refusées.',
  'Polices, couleurs, dimensions, mise en page, vues et liens ne sont pas conservés ; métadonnées remplacées. L’original reste disponible.',
  'Valeurs, types, positions, feuilles, fusions et formats numériques sont contrôlés au retour par le même moteur SheetJS. Ouverture Excel et Windows non qualifiée.',
] as const;
export interface XlsbInput { source: Buffer; fileName: string }
export interface XlsbExportResult { bytes: Buffer; sourceSha256: string; engine: typeof XLSB_ENGINE; fidelity: 2; warnings: string[] }
/** Explicit test seam; never supplied by an API or an input document. */
export interface XlsbPort { componentDirectory: string; run: (options: NodeRunOptions) => Promise<ExternalProcessResult>; tempRoot?: string; page?: XlsbPageConverter | null }

/**
 * SAP-06 (audit du 21/12/2026) : conversion dans une page en bac à sable du processus principal (`src/main/received-file-hosts.ts`),
 * installée par la partie locale au démarrage de l'application. Elle reçoit des octets, jamais un chemin, et rend une issue non
 * sûre, revérifiée ici. Absente (essais sous Node) : le processus séparé, sous le modèle de permissions de Node.
 */
export type XlsbPageConverter = (input: XlsbPageInput) => Promise<unknown>;
let pageConverter: XlsbPageConverter | null = null;
/** Installé une fois par la partie locale (`backend/process/service.ts`) ; `null` le retire. */
export function registerXlsbPageConverter(converter: XlsbPageConverter | null): void {
  pageConverter = converter;
}

const invalid = invalidPackage('un classeur XLSX/XLTX du profil XLSB');
const refusal = (detail: string): PosError => new PosError('UNSUPPORTED', `Export XLSB refusé : ${detail}. Aucun fichier de destination n’a été écrit.`);
const reject = (detail: string): never => { throw refusal(detail); };
/** Toute erreur imprévue de la lecture ou de la conversion sort en refus XLSB, jamais en erreur brute. */
const asRefusal = (error: unknown): PosError => PosError.is(error) ? error : refusal('source ou conversion illisible');
const local = (element: XmlElement): string => element.name.replace(/^.*:/, '');
function nodes(root: XmlElement, name: string): XmlElement[] {
  const found: XmlElement[] = [];
  if (local(root) === name) found.push(root);
  walk(root, (element) => { if (local(element) === name) found.push(element); });
  return found;
}
function coordinate(value: string): { row: number; column: number } {
  const m = /^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(value);
  if (!m) return reject('coordonnée de cellule invalide');
  let column = 0;
  for (const c of m[1]!) column = column * 26 + c.charCodeAt(0) - 64;
  const row = Number(m[2]);
  if (row > 1048576 || column > 16384) return reject('coordonnée au-delà des limites Excel');
  return { row, column };
}
function rectangle(value: string): { first: ReturnType<typeof coordinate>; last: ReturnType<typeof coordinate>; positions: number } {
  const parts = value.split(':');
  if (parts.length > 2) return reject('plage invalide');
  const first = coordinate(parts[0]!), last = coordinate(parts[1] ?? parts[0]!);
  const positions = (last.row - first.row + 1) * (last.column - first.column + 1);
  if (last.row < first.row || last.column < first.column || positions > XLSB_LIMITS.positions) return reject('plage de plus de 10 000 positions ou inversée');
  return { first, last, positions };
}
function entriesOf(bytes: Buffer): Entry[] {
  const zip = ZipReader.fromBytes(bytes);
  try {
    if (zip.entries.length > XLSB_LIMITS.entries) return reject('plus de 128 parties ZIP');
    let total = 0;
    const names = new Set<string>();
    const entries: Entry[] = [];
    for (const entry of zip.entries) {
      total += entry.size;
      if (total > XLSB_LIMITS.expandedBytes) return reject('contenu décompressé de plus de 20 Mio');
      const key = entry.name.toLowerCase();
      if (names.has(key) || /[\\\x00]|(?:^|\/)\.\.(?:\/|$)/.test(entry.name) || entry.name.startsWith('/')) return reject('parties ZIP ambiguës');
      names.add(key);
      entries.push({ name: entry.name, data: zip.read(entry) }); // Shared CRC and inflate bounds.
    }
    return entries;
  } finally { zip.close(); }
}

interface Counts { sheets: number; cells: number; positions: number; text: number; merges: number }
/** Structural and resource refusal happens before any input reaches SheetJS. */
export function inspectXlsbSource(source: Buffer, fileName: string): Counts {
  if (!['.xlsx', '.xltx'].includes(extname(fileName).toLowerCase())) return reject('seuls les fichiers .xlsx et .xltx sont qualifiés');
  if (!source.length || source.length > XLSB_LIMITS.sourceBytes) return reject('source vide ou de plus de 5 Mio');
  const entries = entriesOf(source), xml = new Map<string, XmlElement>(), texts = new Map<string, string>();
  let nodeCount = 0;
  for (const entry of entries) {
    if (!/^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/(?:core|app|custom)\.xml|xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|styles\.xml|sharedStrings\.xml|theme\/theme[0-9]+\.xml|worksheets\/(?:[^/]+\.xml|_rels\/[^/]+\.xml\.rels)))$/.test(entry.name)) return reject('objets, commentaires, dessins ou parties non qualifiées présents');
    const text = partText(entry);
    if (text === undefined || rawDepthExceeds(text, XLSB_LIMITS.depth)) return reject('XML illisible ou trop profondément imbriqué');
    nodeCount += rawNodeCount(entry.data, XLSB_LIMITS.nodes);
    if (nodeCount > XLSB_LIMITS.nodes) return reject('plus de 200 000 nœuds XML');
    let root: XmlElement;
    try { root = rootElement(parseXml(text)); } catch { return reject('XML mal formé ou déclaration externe'); }
    const rootPrefix = root.name.includes(':') ? root.name.split(':')[0] : '';
    const namespace = attr(root, rootPrefix ? `xmlns:${rootPrefix}` : 'xmlns');
    const expectedRoot = entry.name === '[Content_Types].xml' ? ['Types', 'http://schemas.openxmlformats.org/package/2006/content-types']
      : entry.name.endsWith('.rels') ? ['Relationships', 'http://schemas.openxmlformats.org/package/2006/relationships']
      : entry.name === 'xl/workbook.xml' ? ['workbook', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main']
      : entry.name === 'xl/styles.xml' ? ['styleSheet', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main']
      : entry.name === 'xl/sharedStrings.xml' ? ['sst', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main']
      : /^xl\/worksheets\/[^/]+\.xml$/.test(entry.name) ? ['worksheet', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'] : undefined;
    if (expectedRoot && (local(root) !== expectedRoot[0] || namespace !== expectedRoot[1])) return reject('racine ou espace de noms OOXML non qualifié');
    texts.set(entry.name, text); xml.set(entry.name, root);
  }
  const required = ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels'];
  if (required.some(name => !xml.has(name))) return reject('partie essentielle manquante');
  checkMainType(entries, 'xl/workbook.xml', [extname(fileName).toLowerCase() === '.xltx'
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml'
    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'], 'classeur', 'XLSX/XLTX sans macros', invalid);
  if (findActiveContent(packageParts(entries, () => true)).length) return reject('contenu actif, relation externe ou contenu invérifiable');
  const workbook = xml.get('xl/workbook.xml')!;
  if (nodes(workbook, 'definedName').length || nodes(workbook, 'workbookProtection').length || nodes(workbook, 'externalReference').length || nodes(workbook, 'extLst').length) return reject('plages nommées, protections ou extensions de classeur non qualifiées');
  const sheets = workbookSheets(texts.get('xl/workbook.xml')!, texts.get('xl/_rels/workbook.xml.rels')!).sheets;
  if (!sheets.length || sheets.length > XLSB_LIMITS.sheets) return reject('le profil accepte une à huit feuilles');
  const allSheets = nodes(workbook, 'sheet');
  if (allSheets.length !== sheets.length || new Set(sheets.map(sheet => sheet.name.toLowerCase())).size !== sheets.length) return reject('feuilles ambiguës ou non qualifiées');
  const paths = new Set(sheets.map(sheet => sheet.path));
  if (paths.size !== sheets.length || entries.some(entry => /^xl\/worksheets\/[^/]+\.xml$/.test(entry.name) && !paths.has(entry.name))) return reject('feuille non référencée ou partagée');
  for (const sheet of allSheets) if (!['visible', 'hidden', 'veryHidden'].includes(attr(sheet, 'state') ?? 'visible')) return reject('état de feuille invalide');
  const styles = xml.get('xl/styles.xml');
  if (styles) {
    for (const group of ['cellXfs', 'fonts', 'fills', 'borders', 'numFmts']) {
      const parent = nodes(styles, group)[0];
      if (parent && elements(parent).length > XLSB_LIMITS.styles) return reject('plus de 64 styles ou formats');
    }
    if (nodes(styles, 'cellStyle').some(style => attr(style, 'name') !== 'Normal' || attr(style, 'builtinId') !== '0')) return reject('styles nommés non conservés');
    if (nodes(styles, 'numFmt').some(format => (attr(format, 'formatCode') ?? '').length > 128)) return reject('format numérique trop long');
  }
  const shared = texts.get('xl/sharedStrings.xml');
  const strings = shared ? sharedStrings(shared) : [];
  if (strings.length > XLSB_LIMITS.cells || strings.some(text => text.length > XLSB_LIMITS.cellText) || strings.reduce((n, text) => n + text.length, 0) > XLSB_LIMITS.text) return reject('table de textes trop volumineuse');
  const counts: Counts = { sheets: sheets.length, cells: 0, positions: 0, text: 0, merges: 0 };
  const forbidden = new Set(['f', 'sheetProtection', 'autoFilter', 'tableParts', 'conditionalFormatting', 'dataValidations', 'drawing', 'legacyDrawing', 'oleObjects', 'controls', 'extLst', 'rowBreaks', 'colBreaks', 'scenarios']);
  for (const sheet of sheets) {
    const root = xml.get(sheet.path);
    if (!root || local(root) !== 'worksheet') return reject('feuille absente ou non tabulaire');
    walk(root, (element) => {
      if (forbidden.has(local(element))) return reject(local(element) === 'f' ? 'les formules ne sont pas conservées par ce moteur' : 'fonction de feuille non conservée');
      if (['row', 'col'].includes(local(element)) && (!['0', 'false'].includes(attr(element, 'hidden') ?? '0') || Number(attr(element, 'outlineLevel') ?? '0') !== 0 || !['0', 'false'].includes(attr(element, 'collapsed') ?? '0'))) return reject('lignes ou colonnes masquées/groupées non qualifiées');
    });
    const dimensions = nodes(root, 'dimension');
    if (dimensions.length !== 1 || !attr(dimensions[0]!, 'ref')) return reject('dimension explicite de feuille requise');
    const bounds = rectangle(attr(dimensions[0]!, 'ref')!);
    counts.positions += bounds.positions;
    if (counts.positions > XLSB_LIMITS.positions) return reject('plus de 10 000 positions cumulées');
    const rowIndices = new Set<number>();
    for (const row of nodes(root, 'row')) {
      const raw = attr(row, 'r') ?? '', value = Number(raw);
      if (!/^[1-9][0-9]{0,6}$/.test(raw) || value < bounds.first.row || value > bounds.last.row || rowIndices.has(value)) return reject('ligne ambiguë ou hors dimension');
      rowIndices.add(value);
      for (const cell of elements(row).filter(element => local(element) === 'c')) if (coordinate(attr(cell, 'r') ?? '').row !== value) return reject('cellule rattachée à une autre ligne');
    }
    const columns = nodes(root, 'col');
    if (columns.length > 128) return reject('plus de 128 descriptions de colonnes');
    for (const column of columns) {
      const min = Number(attr(column, 'min')), max = Number(attr(column, 'max'));
      if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min || max > 16384) return reject('description de colonne invalide');
    }
    const seen = new Set<string>();
    for (const cell of nodes(root, 'c')) {
      const ref = attr(cell, 'r') ?? '', pos = coordinate(ref);
      if (seen.has(ref) || pos.row < bounds.first.row || pos.row > bounds.last.row || pos.column < bounds.first.column || pos.column > bounds.last.column) return reject('cellule dupliquée ou hors dimension');
      seen.add(ref);
      const kind = attr(cell, 't') ?? 'n';
      if (!['n', 's', 'inlineStr', 'str', 'b', 'e'].includes(kind)) return reject('type de cellule non qualifié (dates numériques Excel uniquement)');
      const value = elements(cell).find(element => local(element) === 'v');
      const inline = elements(cell).find(element => local(element) === 'is');
      if (!value && !inline) continue;
      if (++counts.cells > XLSB_LIMITS.cells) return reject('plus de 10 000 cellules');
      const rawValue = value ? innerText(value) : '';
      if (kind === 'b' && !['0', '1'].includes(rawValue)) return reject('valeur booléenne invalide');
      if (kind === 'n' && (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(rawValue) || !Number.isFinite(Number(rawValue)))) return reject('valeur numérique invalide');
      if (kind === 's' || kind === 'str' || kind === 'inlineStr') {
        const raw = value ? innerText(value) : '';
        const text = kind === 's' ? (/^(?:0|[1-9][0-9]*)$/.test(raw) ? strings[Number(raw)] : undefined)
          : kind === 'inlineStr' ? (inline ? nodes(inline, 't').map(node => decodeXstring(innerText(node))).join('') : undefined) : decodeXstring(raw);
        if (text === undefined || text.length > XLSB_LIMITS.cellText) return reject('texte absent ou de plus de 32 767 caractères');
        counts.text += text.length;
        if (counts.text > XLSB_LIMITS.text) return reject('plus d’un million de caractères');
      }
    }
    const spans: ReturnType<typeof rectangle>[] = [];
    for (const merge of nodes(root, 'mergeCell')) {
      if (++counts.merges > XLSB_LIMITS.merges) return reject('plus de 128 fusions');
      const span = rectangle(attr(merge, 'ref') ?? '');
      if (span.first.row < bounds.first.row || span.first.column < bounds.first.column || span.last.row > bounds.last.row || span.last.column > bounds.last.column || spans.some(other => span.first.row <= other.last.row && span.last.row >= other.first.row && span.first.column <= other.last.column && span.last.column >= other.first.column)) return reject('fusion hors dimension ou superposée');
      spans.push(span);
    }
  }
  return counts;
}

const componentSchema = z.strictObject({ protocol: z.literal(1), version: z.literal('0.20.3'), license: z.literal('Apache-2.0'), engineSha256: z.literal(XLSB_ENGINE_SHA256), workerSha256: z.literal(XLSB_WORKER_SHA256) });
const countSchema = z.strictObject({ sheets: z.number().int().min(1).max(8), cells: z.number().int().min(0).max(10_000), positions: z.number().int().min(1).max(10_000), text: z.number().int().min(0).max(1_000_000), merges: z.number().int().min(0).max(128) });
const resultSchema = z.strictObject({ protocol: z.literal(1), sourceSha256: z.string().regex(/^[a-f0-9]{64}$/), outputSha256: z.string().regex(/^[a-f0-9]{64}$/), engineVersion: z.literal('0.20.3'), size: z.number().int().min(1).max(XLSB_LIMITS.outputBytes), counts: countSchema });
const messages: Record<string, string> = { FORMULAS: 'les formules ne sont pas conservées', ROUNDTRIP_LOSS: 'une valeur, un type ou une structure change à la relecture du XLSB', NUMERIC_LOSS: 'une valeur numérique ne peut pas être conservée', LIMIT: 'les bornes du profil sont dépassées' };
let running = false;
function defaultPort(): XlsbPort {
  // Application installée : jamais hors de la page en bac à sable (SAP-06).
  if (appIsPackaged() && !pageConverter) return reject('conversion isolée indisponible');
  const resources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const componentDirectory = appIsPackaged() ? (resources ? join(resources, 'sheetjs') : reject('ressources installées absentes')) : join(process.cwd(), 'build', 'sheetjs');
  return { componentDirectory, run: (options) => runNodeModule(options), page: pageConverter };
}

/** Avertissement d'un dossier de travail resté en place : il contient une copie du classeur ; chemin exact à supprimer. */
const leftoverNotice = (directory: string): string => `Le dossier de travail temporaire n’a pas pu être supprimé : il contient une copie du classeur, supprimez-le (${directory}).`;

interface Converted { bytes: Buffer; counts: unknown }

/** Contrôle commun de ce que rend la conversion, quel que soit l'endroit où elle a tourné. */
function checkedOutput(converted: Converted, expected: Counts): Buffer {
  const counts = countSchema.safeParse(converted.counts);
  if (!counts.success || Object.keys(expected).some(key => expected[key as keyof Counts] !== counts.data[key as keyof Counts])) return reject('conversion incomplète ou compteurs incohérents');
  const output = entriesOf(converted.bytes);
  if (!output.some(entry => entry.name === 'xl/workbook.bin') || !output.some(entry => /^xl\/worksheets\/sheet\d+\.bin$/.test(entry.name)) || output.some(entry => entry.name === 'xl/workbook.xml' || /vba|externalLinks|connections|activeX|embeddings|comments|drawings/i.test(entry.name))) return reject('le résultat n’est pas un XLSB de données');
  checkMainType(output, 'xl/workbook.bin', ['application/vnd.ms-excel.sheet.binary.macroEnabled.main'], 'classeur binaire', 'XLSB', invalid);
  return converted.bytes;
}
const failureOf = (code: string): string => messages[code] ?? 'le classeur contient une structure ou valeur non qualifiée';

/** Application : page en bac à sable, sans dossier de travail ni copie du classeur sur le disque. */
async function convertInPage(page: XlsbPageConverter, input: XlsbPageInput): Promise<Converted> {
  const outcome = checkSealedOutcome(await page(input));
  if (!outcome.ok) return reject(outcome.reason === 'timeout' ? 'délai de 30 secondes dépassé' : outcome.reason === 'memory' ? 'mémoire de la conversion dépassée' : 'la conversion s’est arrêtée');
  const result = checkXlsbPageResult(outcome.value);
  if (!result) return reject('résultat absent ou protocole invalide');
  if (!result.ok) return reject(failureOf(result.error));
  return { bytes: Buffer.from(result.bytes), counts: result.counts };
}

/** Programme du processus Node des essais : fichiers du dossier privé autour de la même conversion que la page. */
const NODE_HOST = `import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { convert, errorCode } from './worker.mjs';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const write = (value) => writeFileSync('result.json', JSON.stringify(value), { flag: 'wx', mode: 0o600 });
try {
  const source = readFileSync('source.xlsx');
  const { bytes, counts } = convert(new Uint8Array(source));
  writeFileSync('result.xlsb', bytes, { flag: 'wx', mode: 0o600 });
  write({ protocol: 1, sourceSha256: hash(source), outputSha256: hash(bytes), engineVersion: '0.20.3', size: bytes.length, counts });
} catch (error) {
  write({ protocol: 1, error: errorCode(error) });
  process.exitCode = 1;
}
`;

/** Essais sous Node : processus séparé dans un dossier privé, sous le modèle de permissions de Node. */
async function convertUnderNode(port: XlsbPort, input: XlsbPageInput, sourceSha256: string): Promise<{ value: Converted; leftover: string | undefined }> {
  // Dossier de travail retiré AVANT de rendre la main, jamais par un `finally` qui lève (recette Windows du 2026-10-15 :
  // l'échec du retrait remplaçait le résultat vérifié et laissait `running` armé). Retrait impossible : résultat rendu
  // avec un avertissement, ou refus d'origine suivi de l'avertissement (`runInWorkDirectory`).
  return runInWorkDirectory(mkdtempSync(join(port.tempRoot ?? tmpdir(), 'project-os-xlsb-')), async (created): Promise<Converted> => {
    try {
      // Chemin réel (noms longs sous Windows) : le modèle de permissions de Node compare les chemins tels quels.
      const directory = realpathSync.native(created);
      for (const [name, bytes] of [['xlsx.mjs', input.engine], ['worker.mjs', input.worker], ['host.mjs', Buffer.from(NODE_HOST)], ['source.xlsx', input.source]] as const) writeFileSync(join(directory, name), bytes, { mode: 0o400, flag: 'wx' });
      const env: NodeJS.ProcessEnv = { LANG: 'C.UTF-8', TZ: 'UTC' };
      if (process.platform === 'win32' && process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
      // Lecture et écriture limitées au dossier de travail ; ni processus enfant, ni thread, ni module natif.
      const execArgv = ['--permission', `--allow-fs-read=${directory}`, `--allow-fs-write=${directory}`, '--max-old-space-size=256', '--disable-proto=throw', '--no-addons'];
      const result = await port.run({ modulePath: join(directory, 'host.mjs'), args: [], execArgv, cwd: directory, env, serviceName: 'Export XLSB', timeoutMs: 30_000, maxStdoutBytes: 16_384, maxStderrBytes: 16_384 });
      if (result.timedOut || result.outputExceeded) return reject(result.timedOut ? 'délai de 30 secondes dépassé' : 'diagnostic trop volumineux');
      let report: z.infer<typeof resultSchema>;
      try {
        const value: unknown = JSON.parse(readBoundedFile(join(directory, 'result.json'), 16_384, 'Le résultat XLSB', { noFollow: true }).toString('utf8'));
        const failure = z.strictObject({ protocol: z.literal(1), error: z.string().max(80) }).safeParse(value);
        if (failure.success) return reject(failureOf(failure.data.error));
        report = resultSchema.parse(value);
      } catch (error) { if (PosError.is(error)) throw error; return reject('résultat absent ou protocole invalide'); }
      if (result.code !== 0 || report.sourceSha256 !== sourceSha256) return reject('conversion incomplète ou compteurs incohérents');
      const bytes = readBoundedFile(join(directory, 'result.xlsb'), XLSB_LIMITS.outputBytes, 'Le classeur exporté', { noFollow: true });
      if (bytes.length !== report.size || sha256(bytes) !== report.outputSha256) return reject('empreinte ou taille du résultat incohérente');
      return { bytes, counts: report.counts };
    } catch (error) { throw asRefusal(error); }
  }, leftoverNotice);
}

/** No final destination, session or authorization is accepted here. Caller rechecks them before publication. */
export async function exportXlsbValues(input: XlsbInput, port: XlsbPort = defaultPort()): Promise<XlsbExportResult> {
  if (running) return reject('un autre export XLSB est en cours');
  running = true;
  try {
    if (!Buffer.isBuffer(input.source) || input.source.length > XLSB_LIMITS.sourceBytes) return reject('source binaire de 5 Mio au plus requise');
    const source = Buffer.from(input.source), counts = inspectXlsbSource(source, basename(input.fileName)), sourceSha256 = sha256(source);
    let engine: Buffer, worker: Buffer;
    try {
      const manifest = componentSchema.parse(JSON.parse(readBoundedFile(join(port.componentDirectory, 'component.json'), 4096, 'Le manifeste XLSB', { noFollow: true }).toString('utf8')));
      engine = readBoundedFile(join(port.componentDirectory, 'xlsx.mjs'), 2 * 1024 * 1024, 'Le moteur XLSB', { noFollow: true });
      worker = readBoundedFile(join(port.componentDirectory, 'worker.mjs'), 64 * 1024, 'La passerelle XLSB', { noFollow: true });
      if (sha256(engine) !== manifest.engineSha256 || sha256(worker) !== manifest.workerSha256) return reject('composant XLSB altéré');
    } catch { return reject('composant SheetJS local absent, altéré ou incomplet ; réinstaller le composant'); }
    const { value: converted, leftover } = port.page
      ? { value: await convertInPage(port.page, { engine, worker, source }), leftover: undefined }
      : await convertUnderNode(port, { engine, worker, source }, sourceSha256);
    const bytes = checkedOutput(converted, counts);
    return { bytes, sourceSha256, engine: XLSB_ENGINE, fidelity: 2, warnings: leftover ? [...XLSB_WARNINGS, leftover] : [...XLSB_WARNINGS] };
  } catch (error) {
    throw asRefusal(error);
  } finally {
    running = false;
  }
}
