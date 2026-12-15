/**
 * Fabrique une transcription Teams fictive au format Word (`.docx`, US-041, D-355) : un paragraphe par ligne donnée ;
 * un `\n` dans une ligne devient un saut de ligne Word (`w:br`), un `\t` une tabulation (`w:tab`). Données fictives.
 */
import { ZipWriter } from '../../src/backend/util/zip';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function run(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      line
        .split('\t')
        .map((chunk) => (chunk ? `<w:t xml:space="preserve">${esc(chunk)}</w:t>` : ''))
        .join('<w:tab/>'),
    )
    .join('<w:br/>');
}

export function documentXml(paragraphs: string[]): string {
  const body = paragraphs.map((p) => `<w:p><w:r>${run(p)}</w:r></w:p>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
}

export function teamsDocx(paragraphs: string[], parts: Record<string, string> = {}): Buffer {
  const zip = ZipWriter.inMemory();
  zip.add('[Content_Types].xml', Buffer.from('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'));
  const all = { 'word/document.xml': documentXml(paragraphs), ...parts };
  for (const [name, xml] of Object.entries(all)) if (xml) zip.add(name, Buffer.from(xml, 'utf8'));
  zip.finish();
  return zip.bytes();
}

/** Transcription Teams récente : titre, date, durée, puis « Nom   m:ss » et le texte dit. */
export const TEAMS_RECENT = [
  'COPIL du partenaire-20261208_090000-Enregistrement de la réunion',
  '8 décembre 2026, 9:00',
  '12 min 30 s',
  'Marie Martin a démarré la transcription',
  'Marie Martin   0:03',
  'Bonjour à tous, nous ouvrons le COPIL du partenaire.',
  'Paul Durand\t0:41',
  'Le budget révisé est prêt.\nJe l’enverrai avant vendredi.',
  'Marie Martin   1:02:15',
  'Merci, on se revoit demain à 10:30',
];

/** Transcription Teams ancienne : horodatage « h:m:s.fff --> h:m:s.fff », nom, texte. */
export const TEAMS_OLD = ['0:0:0.0 --> 0:0:4.500\nMarie Martin\nBonjour à tous.', '0:0:5.0 --> 0:0:9.250', 'Paul Durand', 'Le budget révisé est prêt.'];
