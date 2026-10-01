/**
 * Lecteurs en lecture seule du module Documents (mission 4 de L, part de L dans FMT-6) : formats importés **comme
 * pièce** d'un projet (document géré : fichier conservé à l'identique, versions) dont le texte est lu pour l'aperçu
 * (F1) et la recherche, sans modèle ni génération. Chacun réutilise les lectures existantes (XML borné `xml.ts`,
 * paquets `package.ts`, moteur ODF `odf.ts`) ; aucun fichier n'est modifié, aucun contenu n'est exécuté.
 *
 * - XML Word 2003 (`.xml`, racine `w:wordDocument`) ; un XML de projet (MSPDI) est lu comme planning (plus bas) ; tout
 *   autre `.xml` est refusé avec une explication ;
 * - message électronique `.eml` (MIME, `core/documents/mail.ts`) ou Outlook `.msg` (fichier composé OLE,
 *   `core/documents/{cfb,msg}.ts`) ;
 * - dessin ODF (`.odg`, modèle `.otg`, à plat `.fodg`) : texte de chaque page ;
 * - formule ODF (`.odf`) : texte de la formule (annotation StarMath, sinon texte MathML) ;
 * - diagramme Visio (`.vsdx`) : texte des formes de chaque page ; `.vsd` (binaire) : à faire ;
 * - planning MPX (`.mpx`) et XML de projet (MSPDI, en `.xml`) : lecture unique de l'import (`core/imports/{mpx,mspdi}.ts`,
 *   chantier R), réutilisée en lecture seule ; texte borné (`PLANNING_TEXT_LIMITS`, MC13-L-1 ; coupure en tête et en fin, MC14-L-3) ; `.mpp` binaire : à faire.
 */
import { readFileSync, statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { PREVIEW_TRUNCATED_PREFIX } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { mailParagraphs, parseMail } from '../../../core/documents/mail';
import { parseMsg } from '../../../core/documents/msg';
import { FLAT_ROOT, odfSlides } from '../../../core/documents/odf';
import { attr, elements, innerText, rootElement, type XmlElement } from '../../../core/documents/xml';
import { PIECES_FORMATS } from '../../../core/formats/pieces';
import type { CsvTable } from '../../../core/imports/csv';
import { decodeBytes } from '../../../core/imports/encoding';
import { isMpx, parseMpx, PLANNING_LIMITS, type PlanningLimits } from '../../../core/imports/mpx';
import { isMspdi, mspdiResourceTable, mspdiTaskTable, parseMspdi, type MspdiProject } from '../../../core/imports/mspdi';
import { planningFromMpx } from '../../../core/formats/mspdi-writer';
import type { FormatDeclaration } from '../../../core/formats/types';
import { checkNodeBudget, invalidPackage, MAX_DOCUMENT_BYTES, parsePart, readEntries, type Entry } from './package';

export interface DocumentReader {
  /** Clé de l'inventaire. */
  format: string;
  label: string;
  extensions: string[];
  declarations: readonly FormatDeclaration[];
  /** Paragraphes de texte (aperçu F1, recherche). */
  paragraphs(file: string): string[];
}

function readBounded(file: string): Buffer {
  let size: number;
  try {
    const st = statSync(file);
    if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.', { path: file });
    size = st.size;
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: file });
  }
  if (size > MAX_DOCUMENT_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${MAX_DOCUMENT_BYTES / 1024 / 1024} Mo.`);
  return readFileSync(file);
}

/** Un seul fichier XML, lu avec le budget de nœuds des paquets. */
function singleXml(file: string, invalid: ReturnType<typeof invalidPackage>): XmlElement {
  const entry: Entry = { name: basename(file), data: readBounded(file) };
  checkNodeBudget([entry]);
  return rootElement(parsePart(entry, invalid));
}

const declarationsOf = (format: string) => PIECES_FORMATS.filter((d) => d.format === format);

/* ------------------------------------------------------------------ XML Word 2003 */

const WORDML_2003 = 'http://schemas.microsoft.com/office/word/2003/wordml';

function wordParagraph(p: XmlElement): string {
  let out = '';
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      if (c.name === 'w:t') out += innerText(c);
      else if (c.name === 'w:tab') out += '\t';
      else if (c.name === 'w:br' || c.name === 'w:cr') out += '\n';
      else if (c.name === 'w:p' || c.name === 'w:delText') continue;
      else visit(c);
    }
  };
  visit(p);
  return out;
}

export const wordXmlReader: DocumentReader = {
  format: 'wordxml',
  label: 'documents XML Word 2003',
  extensions: ['.xml'],
  declarations: declarationsOf('wordxml'),
  paragraphs(file) {
    // XML de projet (MSPDI) enregistré en `.xml` : aperçu par la lecture unique de l'import (chantier R, lecture seule).
    const head = readBounded(file);
    const decoded = decodeBytes(head).text;
    if (isMspdi(decoded)) return mspdiParagraphs(decoded);
    const invalid = invalidPackage('un document XML Word 2003 (.xml)');
    const root = singleXml(file, invalid);
    if (root.name !== 'w:wordDocument' || attr(root, 'xmlns:w') !== WORDML_2003) throw invalid(`racine « ${root.name.slice(0, 100)} » (w:wordDocument de l’espace de noms Word 2003 attendu)`);
    const out: string[] = [];
    const visit = (e: XmlElement) => {
      for (const c of elements(e)) {
        if (c.name === 'w:p') out.push(wordParagraph(c));
        else visit(c);
      }
    };
    for (const body of elements(root, 'w:body')) visit(body);
    return out;
  },
};

/* ------------------------------------------------------------------ Message électronique */

export const emlReader: DocumentReader = {
  format: 'msg',
  label: 'messages électroniques',
  extensions: ['.eml', '.msg'],
  declarations: declarationsOf('msg'),
  paragraphs(file) {
    const bytes = readBounded(file);
    return mailParagraphs(extname(file).toLowerCase() === '.msg' ? parseMsg(bytes) : parseMail(bytes));
  },
};

/* ------------------------------------------------------------------ Dessin et formule ODF */

const ODG = 'application/vnd.oasis.opendocument.graphics';
const OTG = 'application/vnd.oasis.opendocument.graphics-template';
const ODF_FORMULA = 'application/vnd.oasis.opendocument.formula';

/** Paquet ODF (mimetype attendu) ou document à plat : parties `content.xml` (et `styles.xml`) analysées. */
function odfParts(file: string, types: string[], what: string): XmlElement[] {
  const invalid = invalidPackage(what);
  if (extname(file).toLowerCase().startsWith('.fod')) {
    const root = singleXml(file, invalid);
    const type = (attr(root, 'office:mimetype') ?? '').trim();
    if (root.name !== FLAT_ROOT || !types.includes(type)) throw invalid(`document à plat de type « ${type.slice(0, 100)} »`);
    return [root];
  }
  const entries = readEntries(file, invalid, ['mimetype', 'content.xml']);
  const type = entries.find((e) => e.name === 'mimetype')!.data.toString('utf8').trim();
  if (!types.includes(type)) throw invalid(`type de paquet « ${type.slice(0, 100)} »`);
  return entries.filter((e) => e.name === 'content.xml').map((e) => rootElement(parsePart(e, invalid)));
}

export const odgReader: DocumentReader = {
  format: 'odg',
  label: 'dessins ODF',
  extensions: ['.odg', '.otg', '.fodg'],
  declarations: declarationsOf('odg'),
  paragraphs(file) {
    const roots = odfParts(file, [ODG, OTG], 'un dessin ODF (.odg, .otg, .fodg)');
    return roots.flatMap((root) => odfSlides({ nodes: [root] }).flatMap((page) => [`Page « ${page.name} »`, ...page.paragraphs]));
  },
};

/** Texte d'une formule : annotation StarMath si présente, sinon texte des éléments MathML. */
function formulaText(root: XmlElement): string {
  let annotation: string | null = null;
  const tokens: string[] = [];
  const visit = (e: XmlElement) => {
    for (const c of elements(e)) {
      const local = c.name.replace(/^.*:/, '');
      if (local === 'annotation' && annotation === null) annotation = innerText(c);
      else if (['mi', 'mn', 'mo', 'mtext', 'ms'].includes(local)) tokens.push(innerText(c));
      else visit(c);
    }
  };
  visit(root);
  return (annotation ?? tokens.join(' ')).trim();
}

export const formulaReader: DocumentReader = {
  format: 'odf',
  label: 'formules ODF',
  extensions: ['.odf'],
  declarations: declarationsOf('odf'),
  paragraphs(file) {
    const roots = odfParts(file, [ODF_FORMULA], 'une formule ODF (.odf)');
    return roots.map(formulaText);
  },
};

/* ------------------------------------------------------------------ Diagramme Visio */

const VSDX_PAGE = /^visio\/pages\/page(\d+)\.xml$/;

export const vsdxReader: DocumentReader = {
  format: 'vsdx',
  label: 'diagrammes Visio',
  extensions: ['.vsdx'],
  declarations: declarationsOf('vsdx'),
  paragraphs(file) {
    const invalid = invalidPackage('un diagramme Visio (.vsdx)');
    const entries = readEntries(file, invalid, ['[Content_Types].xml']);
    const pages = entries
      .map((e) => ({ e, m: VSDX_PAGE.exec(e.name) }))
      .filter((x) => x.m)
      .sort((a, b) => Number(a.m![1]) - Number(b.m![1]));
    if (pages.length === 0) throw invalid('aucune page (visio/pages/pageN.xml)');
    const out: string[] = [];
    for (const { e, m } of pages) {
      out.push(`Page ${m![1]}`);
      const visit = (x: XmlElement) => {
        for (const c of elements(x)) {
          const local = c.name.replace(/^.*:/, '');
          if (local === 'Text') out.push(innerText(c).replace(/\r\n?/g, '\n').trim());
          else visit(c);
        }
      };
      visit(rootElement(parsePart(e, invalid)));
    }
    return out.filter((t) => t !== '');
  },
};

/* ------------------------------------------------------------------ Planification de projet (MPX, XML de projet) */

/**
 * Bornes du texte d'un planning (MC13-L-1) : les libellés de colonne d'un MPX viennent du fichier et sont répétés sur
 * chaque ligne ; sans borne, quelques centaines de Ko produisent des centaines de millions de caractères dès l'import.
 * Libellé coupé, nombre de lignes par table et longueur totale bornés ; la coupure est écrite en dernier paragraphe
 * (montrée à l'aperçu, rangée avec le texte de recherche). Valeurs : choix réversible, à revoir.
 */
export interface PlanningTextLimits {
  labelChars: number;
  rowsPerTable: number;
  totalChars: number;
}

export const PLANNING_TEXT_LIMITS: Readonly<PlanningTextLimits> = { labelChars: 200, rowsPerTable: 20_000, totalChars: 5_000_000 };

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Budget partagé par les tables d'un même planning ; coupures notées dans l'ordre. */
class PlanningBudget {
  private used = 0;
  /** Vrai une fois la longueur totale atteinte : plus rien n'est écrit. */
  full = false;
  readonly cuts: string[] = [];
  constructor(private readonly limits: Readonly<PlanningTextLimits>) {}
  get remaining(): number {
    return this.limits.totalChars - this.used;
  }
  /**
   * Paragraphe admis dans la longueur totale, coupé (« … ») s'il la dépasse, ce qui arrête la suite (MC14-L-3 : une
   * ligne trop longue est coupée, pas rejetée) ; `null` une fois le budget épuisé.
   */
  take(paragraph: string, what: string): string | null {
    if (this.full) return null;
    if (paragraph.length <= this.remaining) {
      this.used += paragraph.length;
      return paragraph;
    }
    const kept = this.remaining > 0 ? `${paragraph.slice(0, this.remaining)}…` : null;
    this.used = this.limits.totalChars;
    this.full = true;
    this.cuts.push(`${what} : texte arrêté à ${this.limits.totalChars.toLocaleString('fr-FR')} caractères`);
    return kept;
  }
}

/**
 * Ligne « colonne : valeur ; … » des cellules non vides, construite au plus jusqu'à `max` + 1 caractères (une ligne
 * de millions de colonnes n'est jamais assemblée entière).
 */
function rowLine(headers: readonly string[], cells: readonly string[], max: number): string {
  let line = '';
  for (let k = 0; k < cells.length && line.length <= max; k++) {
    const v = cells[k]!.trim();
    if (v === '') continue;
    line += `${line === '' ? '' : ' ; '}${headers[k] ?? ''} : ${v}`;
  }
  return line.length > max + 1 ? line.slice(0, max + 1) : line;
}

/** Paragraphes d'une table de tâches ou de ressources : une ligne par élément, « colonne : valeur » non vides. */
function tableParagraphs(label: string, table: CsvTable, budget: PlanningBudget, limits: Readonly<PlanningTextLimits>, read = false): string[] {
  const out: string[] = [];
  if (table.headers.length === 0) return out;
  const title = budget.take(`${label} (${table.rows.length}${read ? ` lue${table.rows.length > 1 ? 's' : ''}` : ''})`, label);
  if (title === null) return out;
  out.push(title);
  const headers = table.headers.map((h) => clip(h, limits.labelChars));
  const rows = table.rows.slice(0, limits.rowsPerTable);
  for (const r of rows) {
    if (budget.full) return out;
    const line = rowLine(headers, r.cells, budget.remaining);
    if (line === '') continue;
    const kept = budget.take(line, label);
    if (kept !== null) out.push(kept);
  }
  if (!budget.full && rows.length < table.rows.length) {
    budget.cuts.push(`${label} : ${limits.rowsPerTable.toLocaleString('fr-FR')} premières lignes sur ${table.rows.length.toLocaleString('fr-FR')}`);
  }
  return out;
}

/**
 * Paragraphes d'un planning, bornés ; une coupure est signalée en tête (avant tout le reste, MC14-L-3) et en dernier
 * paragraphe.
 */
export function planningParagraphs(
  title: string,
  tasks: CsvTable,
  resources: CsvTable,
  limits: Readonly<PlanningTextLimits> = PLANNING_TEXT_LIMITS,
  sourceCuts: readonly string[] = [],
): string[] {
  const budget = new PlanningBudget(limits);
  const head = budget.take(`Projet : ${clip(title, limits.labelChars)}`, 'Projet');
  // Table déjà coupée par la lecture : le compte est celui des lignes lues, pas celui du fichier (MC15-L-1).
  const read = sourceCuts.length > 0;
  const out = [
    ...(head === null ? [] : [head]),
    ...tableParagraphs('Tâches', tasks, budget, limits, read),
    ...tableParagraphs('Ressources', resources, budget, limits, read),
  ];
  const cuts = [...sourceCutsNotice(sourceCuts, limits), ...budget.cuts];
  if (cuts.length === 0) return out;
  const notice = `${PREVIEW_TRUNCATED_PREFIX} (${cuts.join(' ; ')}).`;
  return [notice, ...out, notice];
}

/** Coupures montrées au plus dans l'annonce ; les suivantes sont comptées. */
export const MAX_SOURCE_CUTS_SHOWN = 5;

/**
 * Coupures signalées par la lecture partagée de R (`cut` de `parseMpx`, `parseMspdi`, `mspdiTaskTable` ; MC15-L-1,
 * MC16-R-1) : toutes annoncées, les premières en clair (sans le point final), les autres comptées.
 */
/**
 * Coupures de R qui ne touchent qu'une valeur (valeur coupée, liste coupée) ou qui n'ôtent rien (ligne vide ignorée) ;
 * toutes les autres (lignes, plafond de valeurs, budget de la table, champs, redéfinition, et toute coupure inconnue)
 * arrêtent une table ou des colonnes et sont montrées en premier (MC17-L-4).
 */
const VALUE_CUT = /valeur de \d+ caractères|liste des .* coupée|vide ignorée/u;

function sourceCutsNotice(allCuts: readonly string[], limits: Readonly<PlanningTextLimits>): string[] {
  if (allCuts.length === 0) return [];
  const sourceCuts = [...allCuts.filter((c) => !VALUE_CUT.test(c)), ...allCuts.filter((c) => VALUE_CUT.test(c))];
  const shown = sourceCuts.slice(0, MAX_SOURCE_CUTS_SHOWN).map((c) => `lecture : ${clip(c.replace(/\.$/, ''), limits.labelChars)}`);
  const more = sourceCuts.length - shown.length;
  return more > 0 ? [...shown, `et ${more} autre${more > 1 ? 's' : ''} coupure${more > 1 ? 's' : ''} de la lecture`] : shown;
}

/** Texte d'un XML de projet ; `readLimits` : bornes de la lecture de R (injectées par les tests). */
export function mspdiParagraphs(text: string, readLimits: Readonly<PlanningLimits> = PLANNING_LIMITS): string[] {
  const p = parseMspdi(text, readLimits);
  const fatal = p.issues.find((i) => i.line === 0);
  if (fatal) throw new PosError('VALIDATION', `Ce fichier n’est pas un XML de projet exploitable : ${fatal.message}`, { detail: fatal.message });
  // `mspdiTaskTable` verse ses propres coupures dans `p.cut` : lu après elle.
  const tasks = mspdiTaskTable(p, readLimits);
  const resources = mspdiResourceTable(p);
  return planningParagraphs(p.title || p.name || '(sans titre)', tasks, resources, PLANNING_TEXT_LIMITS, p.cut);
}

/** Texte d'un planning MPX ; `readLimits` : bornes de la lecture de R (injectées par les tests). */
export function mpxParagraphs(text: string, readLimits: Readonly<PlanningLimits> = PLANNING_LIMITS): string[] {
  if (!isMpx(text)) throw new PosError('VALIDATION', 'Ce fichier n’est pas un planning MPX exploitable : il ne commence pas par un en-tête MPX.', { detail: 'en-tête MPX absent' });
  const p = parseMpx(text, readLimits);
  if (p.tasks.table.headers.length === 0) throw new PosError('VALIDATION', `Ce fichier n’est pas un planning MPX exploitable : ${p.issues[0]?.message ?? 'aucune table de tâches lisible'}.`, { detail: p.issues[0]?.message ?? '' });
  return planningParagraphs(p.title || '(sans titre)', p.tasks.table, p.resources.table, PLANNING_TEXT_LIMITS, p.cut);
}

export const mpxReader: DocumentReader = {
  format: 'mpp',
  label: 'plannings MPX',
  extensions: ['.mpx'],
  declarations: declarationsOf('mpp'),
  paragraphs(file) {
    return mpxParagraphs(decodeBytes(readBounded(file)).text);
  },
};

/**
 * Modèle d'un planning importé comme pièce (`.mpx`, ou XML de projet en `.xml`), lu par la lecture unique de R, pour
 * l'export en XML de projet : refus expliqué si ce n'est pas un planning lisible ou s'il a perdu des données à la
 * lecture (un export partiel passerait pour complet : choix réversible, à revoir). Une coupure **sans perte** (ligne
 * vide ignorée) ne refuse pas l'export (MC17-L-5) : R ne la verse que dans `cut`, alors qu'une perte est aussi dans
 * `issues` (signal de structure, indépendant de la formulation).
 */
/** Coupures qui ont fait perdre des données : celles que R a aussi versées dans `issues`. */
function lossy(cut: readonly string[], issues: readonly { message: string }[]): string[] {
  const lost = new Set(issues.map((i) => i.message));
  return cut.filter((c) => lost.has(c));
}

export function planningOf(file: string, fileName: string, what: string): Pick<MspdiProject, 'name' | 'title' | 'tasks' | 'resources'> {
  const text = decodeBytes(readBounded(file)).text;
  const notPlanning = () => new PosError('UNSUPPORTED', `${what} : « ${fileName} » n’est pas un planning (MPX ou XML de projet).`, { fileName });
  let model: Pick<MspdiProject, 'name' | 'title' | 'tasks' | 'resources'>;
  let cut: string[];
  if (fileName.toLowerCase().endsWith('.mpx')) {
    if (!isMpx(text)) throw notPlanning();
    const p = parseMpx(text);
    if (p.tasks.table.headers.length === 0) throw new PosError('VALIDATION', `${what} : ce planning MPX n’a aucune table de tâches lisible.`, { fileName });
    [model, cut] = [planningFromMpx(p), lossy(p.cut, p.issues)];
  } else if (fileName.toLowerCase().endsWith('.xml') && isMspdi(text)) {
    const p = parseMspdi(text);
    const fatal = p.issues.find((i) => i.line === 0);
    if (fatal) throw new PosError('VALIDATION', `${what} : ${fatal.message}`, { fileName });
    [model, cut] = [p, lossy(p.cut, p.issues)];
  } else throw notPlanning();
  if (cut.length > 0) throw new PosError('VALIDATION', `${what} : le planning n’a pas été lu en entier (${cut.slice(0, MAX_SOURCE_CUTS_SHOWN).join(' ; ')}) ; rien n’a été écrit.`, { fileName, cut });
  return model;
}

export const READERS: readonly DocumentReader[] = [wordXmlReader, emlReader, odgReader, formulaReader, vsdxReader, mpxReader];

export function readerFor(fileName: string): DocumentReader | undefined {
  const lower = fileName.toLowerCase();
  return READERS.find((r) => r.extensions.some((ext) => lower.endsWith(ext)));
}
