/**
 * D-288, tranche Doc-F (S14-b) — relevé de préservation partie par partie, règle pure et lecture bornée du paquet :
 * - familles des parties qu'écrivent Word, Excel et PowerPoint (texte, styles, en-têtes et pieds, commentaires, médias, propriétés,
 *   structure) ;
 * - paires de paquets « façon Word » : seule la partie changée est « modifiée », une partie ajoutée ou retirée est dite, le reste est
 *   « identique » ; comparaison en casse ASCII (OPC) ;
 * - paquet hostile : non-ZIP, trop de parties, contenu décompressé démesuré, nom en double, partie au CRC faux, sans
 *   `[Content_Types].xml` → refus nommé, jamais d'exception brute ; borne de temps : échéance dépassée → refus, et un paquet à la
 *   borne se relève en moins d'une seconde.
 */
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PackageDigestRefusal, packageDigests } from '../../src/backend/modules/documents/package';
import { ZipWriter } from '../../src/backend/util/zip';
import { PACKAGE_DIFF_LIMITS } from '../../src/core/contracts/api/documents';
import { categorySummary, packageDiff, packageFormatOf, partCategory } from '../../src/core/documents/package-diff';
import { writeWordLikeDocx } from '../fixtures/documents/docx-builder';

const dir = mkdtempSync(join(tmpdir(), 'doc-f-releve-'));
const digests = (path: string) => packageDigests(path, PACKAGE_DIFF_LIMITS, Date.now() + PACKAGE_DIFF_LIMITS.millis);
const byCategory = (path1: string, path2: string) => Object.fromEntries(packageDiff(digests(path1), digests(path2)).map((c) => [c.category, c]));
const statuses = (path1: string, path2: string) => Object.fromEntries(Object.entries(byCategory(path1, path2)).map(([k, c]) => [k, c.status]));

function zip(name: string, entries: Array<[string, Buffer | string]>): string {
  const path = join(dir, name);
  const w = new ZipWriter(path);
  for (const [n, d] of entries) w.add(n, typeof d === 'string' ? Buffer.from(d) : d);
  w.finish();
  return path;
}

describe('Familles des parties', () => {
  it('range les parties qu’écrivent Word, Excel et PowerPoint', () => {
    const cases: Array<[string, string]> = [
      ['word/document.xml', 'text'],
      ['word/footnotes.xml', 'text'],
      ['xl/worksheets/sheet1.xml', 'text'],
      ['xl/sharedStrings.xml', 'text'],
      ['ppt/slides/slide3.xml', 'text'],
      ['word/styles.xml', 'styles'],
      ['word/numbering.xml', 'styles'],
      ['word/theme/theme1.xml', 'styles'],
      ['xl/styles.xml', 'styles'],
      ['ppt/slideLayouts/slideLayout2.xml', 'styles'],
      ['word/header1.xml', 'headersFooters'],
      ['word/footer3.xml', 'headersFooters'],
      ['word/comments.xml', 'comments'],
      ['word/commentsExtended.xml', 'comments'],
      ['xl/comments1.xml', 'comments'],
      ['xl/threadedComments/threadedComment1.xml', 'comments'],
      ['ppt/comments/comment1.xml', 'comments'],
      ['word/media/image1.png', 'media'],
      ['xl/charts/chart1.xml', 'media'],
      ['ppt/embeddings/oleObject1.bin', 'media'],
      ['docProps/core.xml', 'properties'],
      ['docProps/app.xml', 'properties'],
      ['customXml/item1.xml', 'properties'],
      ['[Content_Types].xml', 'structure'],
      ['word/_rels/document.xml.rels', 'structure'],
      ['word/media/_rels/x.rels', 'structure'],
      ['word/settings.xml', 'structure'],
      ['WORD/DOCUMENT.XML', 'text'],
    ];
    for (const [name, cat] of cases) expect([name, partCategory(name)]).toEqual([name, cat]);
    expect(packageFormatOf('Note v2.DOCX')).toBe('docx');
    expect(packageFormatOf('note.doc')).toBeNull();
  });
});

describe('Relevé sur des paires de paquets « façon Word »', () => {
  const v1 = writeWordLikeDocx(join(dir, 'v1.docx'));

  it('paquets identiques : tout est identique, rien n’est listé', () => {
    const same = writeWordLikeDocx(join(dir, 'same.docx'));
    const r = packageDiff(digests(v1), digests(same));
    expect(r.map((c) => c.status)).toEqual(['identical', 'identical', 'identical', 'identical', 'identical', 'identical', 'identical']);
    expect(r.every((c) => c.parts.length === 0 && c.counts.modified + c.counts.added + c.counts.removed === 0)).toBe(true);
    expect(r.find((c) => c.category === 'properties')!.counts.identical).toBe(4);
  });

  it('repères de session de Word (nouveaux à chaque conversion) : rien n’est « modifié » ; un vrai changement, ou les mêmes mots dans le texte, le restent', () => {
    const word = (name: string, o: { mark: string; ids: boolean; text: string; reply?: boolean }) =>
      zip(name, [
        ['[Content_Types].xml', '<Types/>'],
        ['word/document.xml', `<w:document><w:p w:rsidR="${o.mark}" w:rsidRDefault="${o.mark}"${o.ids ? ` w14:paraId="${o.mark}" w14:textId="77777777"` : ''}><w:r><w:pict${o.ids ? ` w14:anchorId="${o.mark}"` : ''}/><w:t>${o.text}</w:t></w:r></w:p></w:document>`],
        ['word/commentsExtended.xml', `<w15:commentsEx><w15:commentEx w15:paraId="${o.mark}" w15:done="0"/>${o.reply ? `<w15:commentEx w15:paraId="${o.mark}" w15:paraIdParent="${o.mark}" w15:done="0"/>` : ''}</w15:commentsEx>`],
        ['word/settings.xml', `<w:settings><w:zoom w:percent="100"/><w:rsids><w:rsidRoot w:val="${o.mark}"/><w:rsid w:val="${o.mark}"/></w:rsids>${o.ids ? `<w14:docId w14:val="${o.mark}"/>` : ''}<w15:docId w15:val="{${o.mark}-0000}"/></w:settings>`],
      ]);
    const first = word('mot1.docx', { mark: '00A1B2C3', ids: true, text: 'Réunion à préparer' });
    const again = word('mot2.docx', { mark: '00D4E5F6', ids: false, text: 'Réunion à préparer' });
    expect(statuses(first, again)).toMatchObject({ text: 'identical', comments: 'identical', structure: 'identical' });
    const replied = (name: string, mark: string) => word(name, { mark, ids: true, text: 'Réunion à préparer', reply: true });
    expect(statuses(replied('rep1.docx', '00A1B2C3'), replied('rep2.docx', '00D4E5F6'))).toMatchObject({ comments: 'identical' });
    expect(statuses(first, replied('rep3.docx', '00A1B2C3'))).toMatchObject({ comments: 'modified' });
    expect(statuses(first, word('mot3.docx', { mark: '00D4E5F6', ids: false, text: 'Réunion à reporter' }))).toMatchObject({ text: 'modified', structure: 'identical' });
    const quoted = (mark: string) => word(`cite-${mark}.docx`, { mark: '00A1B2C3', ids: true, text: `voir w:rsidR="${mark}"` });
    expect(statuses(quoted('01'), quoted('02'))).toMatchObject({ text: 'modified' });
  });

  it('table des polices : une police mieux décrite par le poste n’est pas un changement ; une police ajoutée en est un', () => {
    const fonts = (name: string, body: string) => zip(name, [['[Content_Types].xml', '<Types/>'], ['word/fontTable.xml', `<w:fonts>${body}</w:fonts>`]]);
    const unknown = fonts('pol1.docx', '<w:font w:name="Aptos"><w:panose1 w:val="00000000000000000000"/><w:notTrueType/><w:pitch w:val="default"/></w:font>');
    const known = '<w:font w:name="Aptos"><w:panose1 w:val="020B0004020202020204"/><w:charset w:val="00"/><w:pitch w:val="variable"/><w:sig w:usb0="20000287"/></w:font>';
    expect(statuses(unknown, fonts('pol2.docx', known))).toMatchObject({ styles: 'identical' });
    expect(statuses(unknown, fonts('pol3.docx', `${known}<w:font w:name="Arial"/>`))).toMatchObject({ styles: 'modified' });
  });

  it('en-tête seul changé : « En-têtes et pieds » modifiée (header1 modifiée, footer1 identique), le reste identique', () => {
    const v2 = writeWordLikeDocx(join(dir, 'header.docx'), { header: 'Portail agents — version relue' });
    const r = byCategory(v1, v2);
    expect(statuses(v1, v2)).toEqual({ text: 'identical', styles: 'identical', headersFooters: 'modified', comments: 'identical', media: 'identical', properties: 'identical', structure: 'identical' });
    expect(r['headersFooters']!.parts).toEqual([{ name: 'word/header1.xml', status: 'modified' }]);
    expect(r['headersFooters']!.counts).toEqual({ identical: 1, modified: 1, added: 0, removed: 0 });
    expect(categorySummary(r['headersFooters']!)).toBe('modifiée — 1 partie modifiée, 1 identique');
  });

  it('texte, styles, commentaire, image et propriétés changés chacun : chaque famille est dite', () => {
    const v2 = writeWordLikeDocx(join(dir, 'all.docx'), { paragraphs: ['Note de cadrage', 'Objectif : autre.'], styleColor: 'C00000', comment: 'Validé.', image: Buffer.concat([Buffer.from('89504e47', 'hex'), Buffer.alloc(10)]), title: 'Note relue' });
    expect(statuses(v1, v2)).toEqual({ text: 'modified', styles: 'modified', headersFooters: 'identical', comments: 'modified', media: 'modified', properties: 'modified', structure: 'identical' });
  });

  it('partie ajoutée et partie retirée ; famille entière ajoutée ou retirée ; famille absente des deux', () => {
    const v2 = writeWordLikeDocx(join(dir, 'added.docx'), { omit: ['word/comments.xml'], extra: { 'word/footer2.xml': '<w:ftr/>', 'xl/x.xml': '<x/>' } });
    const r = byCategory(v1, v2);
    expect(r['comments']!.status).toBe('removed');
    expect(r['comments']!.parts).toEqual([{ name: 'word/comments.xml', status: 'removed' }]);
    expect(r['headersFooters']!.status).toBe('modified');
    expect(r['headersFooters']!.parts).toEqual([{ name: 'word/footer2.xml', status: 'added' }]);
    const back = byCategory(v2, v1);
    expect(back['comments']!.status).toBe('added');
    const bare = zip('bare.docx', [['[Content_Types].xml', '<Types/>'], ['word/document.xml', '<w:document/>']]);
    expect(byCategory(bare, bare)['media']!.status).toBe('absent');
  });

  it('noms comparés en casse ASCII (OPC) ; un nom de partie montré est borné', () => {
    const a = zip('case-a.docx', [['[Content_Types].xml', '<Types/>'], ['word/document.xml', '<a/>']]);
    const b = zip('case-b.docx', [['[Content_Types].xml', '<Types/>'], ['Word/Document.xml', '<a/>']]);
    expect(byCategory(a, b)['text']!.status).toBe('identical');
    const long = `word/media/${'x'.repeat(400)}.png`;
    const c = zip('long.docx', [['[Content_Types].xml', '<Types/>'], [long, 'x']]);
    const shown = byCategory(a, c)['media']!.parts[0]!.name;
    expect(shown.length).toBe(PACKAGE_DIFF_LIMITS.name);
    expect(shown.endsWith('…')).toBe(true);
  });

  it('au-delà de PACKAGE_DIFF_LIMITS.names parties changées dans une famille, le reste est compté (omitted)', () => {
    const many = Array.from({ length: PACKAGE_DIFF_LIMITS.names + 7 }, (_, i): [string, string] => [`word/media/i${i}.png`, 'x']);
    const a = zip('few.docx', [['[Content_Types].xml', '<Types/>']]);
    const b = zip('many.docx', [['[Content_Types].xml', '<Types/>'], ...many]);
    const m = byCategory(a, b)['media']!;
    expect(m.status).toBe('added');
    expect(m.parts).toHaveLength(PACKAGE_DIFF_LIMITS.names);
    expect(m.omitted).toBe(7);
  });
});

describe('Paquet hostile : refus nommé, jamais de gel', () => {
  const refusal = (path: string, deadline = Date.now() + PACKAGE_DIFF_LIMITS.millis, limits: { fileBytes: number; expandedBytes: number; parts: number } = PACKAGE_DIFF_LIMITS) => {
    try {
      packageDigests(path, limits, deadline);
    } catch (e) {
      expect(e).toBeInstanceOf(PackageDigestRefusal);
      return (e as Error).message;
    }
    throw new Error('aucun refus');
  };

  it('fichier qui n’est pas une archive', () => {
    const path = join(dir, 'texte.docx');
    writeFileSync(path, 'ceci n’est pas un paquet');
    expect(refusal(path)).toMatch(/^ce n’est pas un paquet Office lisible/);
  });

  it('sans [Content_Types].xml', () => {
    expect(refusal(zip('sans-types.docx', [['word/document.xml', '<a/>']]))).toMatch(/\[Content_Types\]\.xml manque/);
  });

  it('nom de partie en double (casse ASCII)', () => {
    expect(refusal(zip('double.docx', [['[Content_Types].xml', '<Types/>'], ['word/document.xml', '<a/>'], ['WORD/document.xml', '<b/>']]))).toMatch(/figure deux fois/);
  });

  it('trop de parties', () => {
    const path = zip('parties.docx', [['[Content_Types].xml', '<Types/>'], ...Array.from({ length: 30 }, (_, i): [string, string] => [`p${i}.xml`, 'x'])]);
    expect(refusal(path, undefined, { ...PACKAGE_DIFF_LIMITS, parts: 20 })).toMatch(/compte 31 parties, au-delà de 20/);
  });

  it('contenu décompressé démesuré (bombe) : refusé sur la taille déclarée, avant toute décompression', () => {
    const path = zip('bombe.docx', [['[Content_Types].xml', '<Types/>'], ['word/document.xml', Buffer.alloc(PACKAGE_DIFF_LIMITS.expandedBytes + 1)]]);
    const t0 = Date.now();
    expect(refusal(path)).toMatch(/décompressé dépasse 64 Mio/);
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it('fichier plus gros que la borne', () => {
    const path = zip('gros.docx', [['[Content_Types].xml', '<Types/>'], ['word/media/x.bin', randomBytes(4096)]]);
    expect(refusal(path, undefined, { ...PACKAGE_DIFF_LIMITS, fileBytes: 1024 })).toMatch(/borne du relevé/);
  });

  it('partie au CRC faux : illisible, nommée', () => {
    const path = zip('crc.docx', [['[Content_Types].xml', '<Types/>'], ['word/document.xml', 'abcdef']]);
    const bytes = readFileSync(path);
    const at = bytes.indexOf(Buffer.from('abcdef'));
    expect(at).toBeGreaterThan(0);
    bytes[at] = 0x7a;
    writeFileSync(path, bytes);
    expect(refusal(path)).toMatch(/word\/document\.xml est illisible \(somme de contrôle incorrecte/);
  });

  it('échéance dépassée : refus « durée allouée », sans lire au-delà', () => {
    const path = writeWordLikeDocx(join(dir, 'lent.docx'));
    let ticks = 0;
    const now = () => (ticks++ < 3 ? 0 : 10_000);
    try {
      packageDigests(path, PACKAGE_DIFF_LIMITS, 5_000, now);
      throw new Error('aucun refus');
    } catch (e) {
      expect(e).toBeInstanceOf(PackageDigestRefusal);
      expect((e as Error).message).toMatch(/durée allouée/);
    }
  });

  it('borne de temps : un paquet de 5 000 parties, près de 64 Mio décompressés, se relève en moins de cinq secondes', () => {
    const parts: Array<[string, Buffer | string]> = [['[Content_Types].xml', '<Types/>']];
    for (let i = 0; i < 4990; i++) parts.push([`word/media/p${i}.xml`, `<p n="${i}"/>`]);
    parts.push(['word/media/gros.bin', Buffer.alloc(60 * 1024 * 1024, 1)]);
    const path = zip('borne.docx', parts);
    const t0 = Date.now();
    const d = digests(path);
    expect(d).toHaveLength(4992);
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});
