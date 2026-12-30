/** Marque « texte écrit par une IA » posée dans les octets d'un fichier déjà composé (D-1249) : paquets Office et OpenDocument, PDF. */
import { AI_MARK_PROPERTIES, aiXmp, isAiReadPart, odfMark, ooxmlMark, plainOf, type PartReader } from '../../core/documents/ai-mark';
import { ZipReader, ZipWriter } from './zip';

/** Date fixe des entrées réécrites : deux fichiers égaux restent égaux une fois marqués (dossier du projet, D-485). */
const FIXED_DATE = new Date(1980, 0, 1, 0, 0, 0);

export const isZip = (bytes: Uint8Array): boolean => bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

const partsOf = (zip: ZipReader): PartReader => (name) => {
  const entry = zip.find(name);
  return entry ? zip.read(entry).toString('utf8') : null;
};

/** Vrai si `has` reconnaît une des parties du texte de ce paquet. */
export function packageHas(bytes: Uint8Array, has: (plain: string) => boolean): boolean {
  const zip = ZipReader.fromBytes(bytes);
  return zip.entries.some((e) => isAiReadPart(e.name) && has(plainOf(zip.read(e).toString('utf8'))));
}

/** Le même paquet, marqué ; `null` : il l'est déjà, ou il a une forme que l'on ne complète pas. */
export function markedPackage(bytes: Uint8Array): Buffer | null {
  const zip = ZipReader.fromBytes(bytes);
  const read = partsOf(zip);
  const parts = zip.find('[Content_Types].xml') ? ooxmlMark(read) : zip.find('mimetype') && zip.find('content.xml') ? odfMark(read) : null;
  if (parts === null) return null;
  const out = ZipWriter.inMemory();
  const left = new Map(Object.entries(parts));
  for (const e of zip.entries) {
    const text = left.get(e.name);
    left.delete(e.name);
    out.add(e.name, text === undefined ? zip.read(e) : Buffer.from(text, 'utf8'), FIXED_DATE, { store: e.method === 0 });
  }
  for (const [name, text] of left) out.add(name, Buffer.from(text, 'utf8'), FIXED_DATE);
  out.finish();
  return out.bytes();
}

/* ------------------------------------------------------------------ PDF : ajout à la fin du fichier, rien d'autre n'est touché */

interface PdfEnd {
  /** Position de chaque objet, tirée des tables classiques, de la dernière à la première. */
  offsets: Map<number, number>;
  /** Contenu du dernier `trailer`, sans ses crochets. */
  trailer: string;
  startxref: number;
}

function pdfEnd(pdf: Buffer): PdfEnd | null {
  const tail = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(pdf.subarray(Math.max(0, pdf.length - 1024)).toString('latin1'));
  if (!tail) return null;
  const startxref = Number(tail[1]);
  const offsets = new Map<number, number>();
  let trailer: string | null = null;
  const seen = new Set<number>();
  for (let at: number | null = startxref; at !== null; ) {
    if (seen.has(at) || at >= pdf.length) return null;
    seen.add(at);
    const start: number = at;
    const end = pdf.indexOf('startxref', start, 'latin1');
    if (end < 0) return null;
    const table: string = pdf.subarray(start, end).toString('latin1');
    // Table compressée (PDF 1.5) : le fichier reste comme il est.
    if (!/^xref\s/.test(table)) return null;
    const cut = table.indexOf('trailer');
    if (cut < 0) return null;
    const lines = table.slice(4, cut).trim().split(/\s*[\r\n]+\s*/);
    for (let i = 0; i < lines.length; ) {
      const head = /^(\d+)\s+(\d+)$/.exec(lines[i++]!);
      if (!head) return null;
      for (let n = 0; n < Number(head[2]); n++) {
        const entry = /^(\d{10}) \d{5} ([nf])$/.exec(lines[i++] ?? '');
        if (!entry) return null;
        const id = Number(head[1]) + n;
        if (!offsets.has(id) && entry[2] === 'n') offsets.set(id, Number(entry[1]));
      }
    }
    const dict: RegExpExecArray | null = /<<([\s\S]*)>>/.exec(table.slice(cut));
    if (!dict) return null;
    trailer ??= dict[1]!;
    const prev: RegExpExecArray | null = /\/Prev\s+(\d+)/.exec(dict[1]!);
    at = prev ? Number(prev[1]) : null;
  }
  return trailer === null ? null : { offsets, trailer, startxref };
}

/** Dictionnaire d'un objet, sans ses crochets ; `null` : introuvable, ou d'une autre forme. */
function dictOf(pdf: Buffer, end: PdfEnd, id: number): string | null {
  const at = end.offsets.get(id);
  if (at === undefined) return null;
  const stop = pdf.indexOf('endobj', at, 'latin1');
  const found = stop < 0 ? null : /^\s*(\d+)\s+0\s+obj\s*<<([\s\S]*)>>\s*$/.exec(pdf.subarray(at, stop).toString('latin1'));
  return found && Number(found[1]) === id ? found[2]! : null;
}
const refOf = (dict: string, key: string): number | null => {
  const found = new RegExp(`/${key}\\s+(\\d+)\\s+0\\s+R`).exec(dict);
  return found ? Number(found[1]) : null;
};
const utf16 = (text: string): string => `<${Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(text, 'utf16le').swap16()]).toString('hex').toUpperCase()}>`;

/** Titre du document ; `undefined` : il en a un, écrit d'une façon que l'on ne lit pas. */
function titleOf(info: string): string | null | undefined {
  if (!/\/Title\b/.test(info)) return null;
  const hex = /\/Title\s*<((?:[0-9A-Fa-f]{4})+)>/.exec(info);
  if (hex && /^feff/i.test(hex[1]!)) return Buffer.from(hex[1]!.slice(4), 'hex').swap16().toString('utf16le');
  return /\/Title\s*\(([\x20-\x27\x2a-\x5b\x5d-\x7e]*)\)/.exec(info)?.[1];
}

/**
 * Le même PDF, marqué dans ses propriétés et ses métadonnées par une mise à jour ajoutée à la fin (ISO 32000, § 7.5.6) ; `null` : il l'est
 * déjà, ou il a une forme que l'on ne complète pas (chiffré, table compressée).
 */
export function markedPdf(bytes: Uint8Array): Buffer | null {
  const pdf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = pdfEnd(pdf);
  if (!end || /\/Encrypt\b/.test(end.trailer)) return null;
  const size = Number(/\/Size\s+(\d+)/.exec(end.trailer)?.[1]);
  const root = refOf(end.trailer, 'Root');
  if (!size || root === null) return null;
  const catalog = dictOf(pdf, end, root);
  const infoId = refOf(end.trailer, 'Info');
  const info = infoId === null ? '' : dictOf(pdf, end, infoId);
  if (catalog === null || info === null || info.includes('/DigitalSourceType')) return null;

  let next = size;
  const objects = new Map<number, string>();
  const [source, plain] = AI_MARK_PROPERTIES;
  const infoAt = infoId ?? next++;
  objects.set(infoAt, `<<${info}\n/${source!.name} (${source!.value})\n/ContenuIA ${utf16(plain!.value)}>>`);
  const title = titleOf(info);
  if (!/\/Metadata\b/.test(catalog) && title !== undefined) {
    const xmp = Buffer.from(aiXmp(title), 'utf8');
    const metadata = next++;
    objects.set(metadata, `<</Type /Metadata\n/Subtype /XML\n/Length ${xmp.length}>>\nstream\n${xmp.toString('latin1')}\nendstream`);
    objects.set(root, `<<${catalog}\n/Metadata ${metadata} 0 R>>`);
  }

  const chunks: Buffer[] = [pdf];
  let at = pdf.length;
  const push = (text: string) => {
    const chunk = Buffer.from(text, 'latin1');
    chunks.push(chunk);
    at += chunk.length;
  };
  if (pdf[pdf.length - 1] !== 0x0a) push('\n');
  const rows = [...objects].sort(([a], [b]) => a - b).map(([id, body]) => {
    const row = `${id} 1\n${String(at).padStart(10, '0')} 00000 n \n`;
    push(`${id} 0 obj\n${body}\nendobj\n`);
    return row;
  });
  const kept = end.trailer.replace(/\/(Size|Prev|XRefStm)\s+\d+/g, '').replace(/\/Info\s+\d+\s+0\s+R/, '').trim();
  const table = at;
  push(`xref\n0 1\n0000000000 65535 f \n${rows.join('')}trailer\n<<${kept}\n/Size ${next}\n/Info ${infoAt} 0 R\n/Prev ${end.startxref}>>\nstartxref\n${table}\n%%EOF\n`);
  return Buffer.concat(chunks);
}
