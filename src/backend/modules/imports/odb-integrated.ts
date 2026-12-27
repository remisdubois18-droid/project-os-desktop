/**
 * Bases LibreOffice (.odb) lues par Project OS lui-même (D-751, D-752), sous Windows et partout où LibreOffice n'est pas le
 * lecteur qualifié. Le fichier reçu n'est pas sûr : cette partie n'ouvre que le conteneur et y prend les seules données ; leur
 * lecture se fait dans une page en bac à sable (`src/renderer/sealed/odb-page.ts`), sans fichier ni réseau, avec délai et plafond
 * de mémoire. Ce qui en revient est revérifié en entier. Formulaires, requêtes, rapports, macros et réglages ne sont jamais lus.
 */
import type { ImportSettings, OdbIntegratedIdentity, OdbReaderStatus, OdbStatusCode } from '../../../core/contracts/api/imports';
import { IMPORT_MAX_BYTES } from '../../../core/contracts/api/imports';
import { PosError } from '../../../core/contracts/errors';
import { checkOdbPageResult, checkSealedOutcome } from '../../../core/documents/sealed-readers';
import { attr, parseXml, rawDepthExceeds, rawNodeCount, type XmlElement } from '../../../core/documents/xml';
import { parseOdbResult, type OdbResult } from '../../../core/imports/odb';
import { ODB_READ_ERRORS, type OdbReadErrorKey } from '../../../core/imports/odb-reader/errors';
import { readOdbBytes, type OdbReadInput } from '../../../core/imports/odb-reader/index';
import { appIsPackaged } from '../../app/packaged';
import { ZipReader } from '../../util/zip';

/** À augmenter quand une règle de lecture change le résultat : un aperçu ancien est alors à refaire. */
const IDENTITY: OdbIntegratedIdentity = { protocol: 1, isolationProfile: 'sealed-page-v1', readerVersion: '1' };
const MAX_ENTRIES = 5000;
const MAX_XML_BYTES = 8 * 1024 * 1024;
const MAX_DATABASE_BYTES = 32 * 1024 * 1024;
const MIME_TYPES = ['application/vnd.oasis.opendocument.base', 'application/vnd.sun.xml.base'];

/** Page isolée du processus principal, installée au démarrage de l'application ; elle reçoit des octets, son issue n'est pas sûre. */
export type OdbPageReader = (input: OdbReadInput) => Promise<unknown>;
let pageReader: OdbPageReader | null = null;
/** Installé une fois par la partie locale (`backend/process/service.ts`) ; `null` le retire. */
export function registerOdbPageReader(reader: OdbPageReader | null): void {
  pageReader = reader;
}

const reject = (code: OdbStatusCode, message: string): never => {
  throw new PosError('VALIDATION', message, { reason: code });
};
const refuse = (key: OdbReadErrorKey): never => reject(ODB_READ_ERRORS[key].code, ODB_READ_ERRORS[key].message);

/** Éléments d'un document, sans leur préfixe d'espace de noms : LibreOffice et ses prédécesseurs n'ont pas les mêmes. */
function* elements(bytes: Uint8Array): Generator<XmlElement> {
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (rawDepthExceeds(xml, 64) || rawNodeCount(bytes, 300_000) > 300_000) return refuse('limits');
  const waiting: XmlElement[] = parseXml(xml).nodes.filter((n) => n.type === 'element');
  while (waiting.length) {
    const element = waiting.pop()!;
    yield element;
    for (const child of element.children) if (child.type === 'element') waiting.push(child);
  }
}
const local = (name: string): string => name.slice(name.indexOf(':') + 1);
const attribute = (e: XmlElement, name: string): string | undefined => {
  const found = e.attrs.find((a) => local(a.name) === name);
  return found && attr(e, found.name);
};

/** Prend dans le conteneur les seules données de la base, après avoir vérifié qu'elles y sont vraiment. */
export function odbContents(content: Uint8Array): Omit<Extract<OdbReadInput, { engine: 'hsqldb' }>, 'table' | 'excluded'> | Omit<Extract<OdbReadInput, { engine: 'firebird' }>, 'table' | 'excluded'> {
  if (content.byteLength > IMPORT_MAX_BYTES) return refuse('limits');
  let zip: ZipReader;
  try {
    zip = ZipReader.fromBytes(content);
  } catch {
    return refuse('corrupt');
  }
  try {
    if (zip.entries.length > MAX_ENTRIES) return refuse('limits');
    if (new Set(zip.entries.map((e) => e.name)).size !== zip.entries.length) return refuse('corrupt');
    let left = MAX_DATABASE_BYTES;
    const part = (name: string, max: number): Uint8Array | undefined => {
      const entry = zip.find(name);
      if (!entry) return undefined;
      if (entry.size > max) return refuse('limits');
      return Uint8Array.from(zip.read(entry, { maxBytes: max }));
    };
    const data = (name: string): Uint8Array | undefined => {
      const bytes = part(`database/${name}`, left);
      left -= bytes?.byteLength ?? 0;
      return bytes;
    };

    const mime = part('mimetype', 200);
    if (!mime || !MIME_TYPES.includes(new TextDecoder().decode(mime).trim())) return reject('CORRUPT_SOURCE', 'Ce fichier n’est pas une base LibreOffice.');
    const manifest = part('META-INF/manifest.xml', MAX_XML_BYTES);
    if (manifest) for (const e of elements(manifest)) if (/^(?:encryption-data|algorithm|key-derivation|encrypted-key)$/.test(local(e.name))) return refuse('encrypted');
    const description = part('content.xml', MAX_XML_BYTES) ?? refuse('corrupt');
    const connections: string[] = [];
    for (const e of elements(description)) {
      const name = local(e.name);
      if (['file-based-database', 'server-database'].includes(name)) connections.push('');
      if (name === 'connection-resource' || (name === 'data-source' && attribute(e, 'href') !== undefined)) connections.push(attribute(e, 'href') ?? '');
      if (name === 'login' && attribute(e, 'is-password-required') === 'true') return reject('ENCRYPTED_UNSUPPORTED', 'Cette base LibreOffice est protégée par un mot de passe. Ôtez-le dans LibreOffice Base, enregistrez, puis recommencez.');
    }
    const [address] = connections;
    if (connections.length !== 1 || (address !== 'sdbc:embedded:hsqldb' && address !== 'sdbc:embedded:firebird')) return reject('EXTERNAL_CONNECTION', 'Les tables de cette base LibreOffice sont rangées ailleurs : dans un autre fichier ou sur un serveur. Importez plutôt ce fichier d’origine.');
    // Base créée et jamais remplie : LibreOffice n'y range encore aucune donnée.
    if (!zip.entries.some((e) => e.name.startsWith('database/') && !e.name.endsWith('/'))) return refuse('table');
    if (address === 'sdbc:embedded:firebird') {
      const backup = data('firebird.fbk');
      if (!backup) return refuse(zip.find('database/firebird.fdb') ? 'version' : 'corrupt');
      return { engine: 'firebird', backup };
    }
    return { engine: 'hsqldb', files: { properties: data('properties'), script: data('script'), data: data('data'), backup: data('backup'), log: data('log') } };
  } catch (error) {
    if (error instanceof PosError && error.details && typeof error.details === 'object' && 'reason' in error.details) throw error;
    return refuse('corrupt');
  } finally {
    zip.close();
  }
}

async function inPlace(input: OdbReadInput): Promise<unknown> {
  const outcome = await readOdbBytes(input);
  return outcome.ok ? outcome.result : refuse(outcome.error);
}
async function inPage(page: OdbPageReader, input: OdbReadInput): Promise<unknown> {
  const outcome = checkSealedOutcome(await page(input));
  if (!outcome.ok) return refuse(outcome.reason === 'stopped' ? 'corrupt' : 'limits');
  const value = checkOdbPageResult(outcome.value);
  if (!value) return refuse('corrupt');
  if (!value.ok) return refuse(Object.hasOwn(ODB_READ_ERRORS, value.error) ? (value.error as OdbReadErrorKey) : 'corrupt');
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(value.json));
  } catch {
    return refuse('corrupt');
  }
}

export async function readOdbIntegrated(content: Uint8Array, settings: ImportSettings, page: OdbPageReader | null = pageReader): Promise<{ result: OdbResult; identity: OdbIntegratedIdentity }> {
  const excluded = settings.mapping?.flatMap((target, i) => (target === '' ? [i] : [])) ?? [];
  const input: OdbReadInput = { ...odbContents(content), table: settings.sheet ?? null, excluded };
  // Application installée sans page : refus, jamais de lecture hors du bac à sable (SAP-06). Sous Node (essais) : lecture sur place.
  if (!page && appIsPackaged()) throw new PosError('UNSUPPORTED', 'La lecture isolée des bases LibreOffice n’est pas disponible. Rien n’est importé.', { reason: 'SANDBOX_UNAVAILABLE' satisfies OdbStatusCode });
  const result = parseOdbResult(await (page ? inPage(page, input) : inPlace(input)), 'export-table', excluded);
  if (result.engine !== `project-os-${input.engine}` || (input.table !== null && result.table !== input.table)) return refuse('corrupt');
  return { result, identity: IDENTITY };
}
export const integratedOdbStatus = (): OdbReaderStatus => ({ state: 'available', code: 'AVAILABLE', message: 'Les bases LibreOffice (.odb) sont lues par Project OS, sans rien installer.', component: IDENTITY });
