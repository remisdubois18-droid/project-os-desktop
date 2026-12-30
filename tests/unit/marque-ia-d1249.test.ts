/** D-1249 : marque « contient du texte écrit par une IA » dans les fichiers produits, règles pures. */
import { describe, expect, it } from 'vitest';
import { AI_MARK_PROPERTIES, AI_SOURCE_TYPE, odfMark, ooxmlMark, passageFinder, plainOf } from '../../src/core/documents/ai-mark';
import { anonymizePart, findIdentifyingMetadata } from '../../src/core/documents/library';
import { markedPdf } from '../../src/backend/util/ai-mark';
import { plainPdf } from '../helpers/plain-pdf';

const PASSAGE = 'Le fournisseur livrera **les postes** en deux fois, après la recette.';
const has = (texts: string[], markup: string) => passageFinder(texts)?.(plainOf(markup)) ?? false;

describe('reconnaître un passage', () => {
  it('malgré la mise en forme, le découpage en morceaux et les entités', () => {
    expect(has([PASSAGE], '<w:t>Le fournisseur livrera </w:t><w:t>les postes</w:t><w:t xml:space="preserve"> en deux fois, apr&#232;s la recette.</w:t>')).toBe(true);
    expect(has([PASSAGE], '<style>p{}</style><p>Le fournisseur livrera&nbsp;<b>les postes</b> en deux fois, après la recette.</p>')).toBe(true);
  });
  it('une phrase gardée suffit ; un texte récrit, trop court ou d’un seul mot ne compte pas', () => {
    const two = 'Le budget est tenu à ce jour. Le fournisseur livrera les postes en deux fois.';
    expect(has([two], '<p>À revoir. Le fournisseur livrera les postes en deux fois. Vu en comité.</p>')).toBe(true);
    expect(has([two], '<p>Les postes arrivent en deux livraisons.</p>')).toBe(false);
    expect(passageFinder(['Vu en comité', 'https://exemple.invalid/une-adresse-tres-longue', ''])).toBeNull();
  });
  it('une phrase courte et courante ne marque pas un texte écrit par la personne ; avec celle qui la suit, elle se reconnaît', () => {
    expect(passageFinder(['Merci de votre retour rapide.'])).toBeNull();
    const list = 'Valider le budget.\nPrévenir les équipes.';
    expect(has([list], '<w:p>Valider le budget.</w:p><w:p>Prévenir les équipes.</w:p>')).toBe(true);
    expect(has([list], '<w:p>Valider le budget.</w:p><w:p>Fermer la salle.</w:p>')).toBe(false);
    expect(has(['Vu.\nValider le budget et prévenir les équipes.'], '<p>Valider le budget et prévenir les équipes.</p>')).toBe(true);
  });
  it('le début d’une longue phrase suffit (cellule coupée)', () => {
    const long = `Le comité demande ${'un point précis sur chaque lot '.repeat(6)}avant la fin du mois.`;
    expect(has([long], `<t>${long.slice(0, 120)}…</t>`)).toBe(true);
  });
});

const TYPES = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>';
const RELS = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="word/document.xml"/></Relationships>';
const reader = (parts: Record<string, string>) => (name: string) => parts[name] ?? null;

describe('paquets Office et OpenDocument', () => {
  it('Office : propriétés, type et lien ajoutés ; une seconde fois, rien', () => {
    const base = { '[Content_Types].xml': TYPES, '_rels/.rels': RELS };
    const out = ooxmlMark(reader(base))!;
    expect(Object.keys(out).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'docProps/custom.xml']);
    for (const p of AI_MARK_PROPERTIES) expect(out['docProps/custom.xml']).toContain(p.value);
    expect(out['[Content_Types].xml']).toContain('PartName="/docProps/custom.xml"');
    expect(out['_rels/.rels']).toContain('Target="docProps/custom.xml"');
    expect(ooxmlMark(reader({ ...base, ...out }))).toBeNull();
  });
  it('Office : les propriétés déjà là restent, avec des numéros différents', () => {
    const rels = RELS.replace('</Relationships>', '<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/></Relationships>');
    const custom = '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="4" name="Service"><vt:lpwstr>Achats</vt:lpwstr></property></Properties>';
    const types = TYPES.replace('</Types>', '<Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/></Types>');
    const out = ooxmlMark(reader({ '[Content_Types].xml': types, '_rels/.rels': rels, 'docProps/custom.xml': custom }))!;
    expect(Object.keys(out)).toEqual(['docProps/custom.xml']);
    expect(out['docProps/custom.xml']).toContain('Achats');
    expect([...out['docProps/custom.xml']!.matchAll(/pid="(\d+)"/g)].map((m) => m[1])).toEqual(['4', '5', '6']);
  });
  it('OpenDocument : dans `meta.xml`, créé et inscrit au manifeste s’il manque', () => {
    const manifest = '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>';
    const out = odfMark(reader({ 'META-INF/manifest.xml': manifest }))!;
    expect(out['meta.xml']).toContain(AI_SOURCE_TYPE);
    expect(out['META-INF/manifest.xml']).toContain('manifest:full-path="meta.xml"');
    expect(odfMark(reader({ ...out }))).toBeNull();
  });
  it('la marque n’identifie personne : ni signalée, ni retirée par l’anonymisation d’un modèle', () => {
    const custom = ooxmlMark(reader({ '[Content_Types].xml': TYPES, '_rels/.rels': RELS }))!['docProps/custom.xml']!;
    expect(findIdentifyingMetadata('docProps/custom.xml', custom)).toEqual([]);
    expect(anonymizePart('docProps/custom.xml', custom)).toBeNull();
    const other = custom.replace(AI_MARK_PROPERTIES[1]!.value, 'Claude Martin');
    expect(findIdentifyingMetadata('docProps/custom.xml', other)).toHaveLength(1);
    expect(anonymizePart('docProps/custom.xml', other)).not.toContain('Claude Martin');
    const meta = odfMark(reader({ 'META-INF/manifest.xml': '<manifest:manifest xmlns:manifest="m"/>' }))!['meta.xml']!;
    expect(findIdentifyingMetadata('meta.xml', meta)).toEqual([]);
  });
});

describe('PDF', () => {
  it('ajout à la fin : les octets d’avant restent, propriétés et métadonnées portent la marque et le titre', () => {
    const pdf = plainPdf({ title: '/Title <FEFF00C900740061007400200026002000730075006900740065>' });
    const out = markedPdf(pdf)!;
    expect(out.subarray(0, pdf.length)).toEqual(pdf);
    const added = out.subarray(pdf.length).toString('utf8');
    expect(added).toContain(`/DigitalSourceType (${AI_SOURCE_TYPE})`);
    expect(added).toContain('<rdf:li xml:lang="x-default">État &amp; suite</rdf:li>');
    expect(added).toMatch(/\/Pages 3 0 R\n\/Metadata 5 0 R>>/);
    expect(added).toMatch(/\/Root 4 0 R\n\/Size 6\n\/Info 1 0 R\n\/Prev \d+>>/);
    // Chaque objet est bien là où la nouvelle table le dit.
    const raw = out.toString('latin1');
    const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(raw)![1]);
    const rows = [...raw.slice(start).matchAll(/(\d+) 1\n(\d{10}) 00000 n \n/g)];
    expect(rows.map((r) => r[1])).toEqual(['1', '4', '5']);
    for (const [, id, at] of rows) expect(raw.slice(Number(at)).startsWith(`${id} 0 obj\n`)).toBe(true);
    expect(markedPdf(out)).toBeNull();
  });
  it('métadonnées déjà là : gardées ; fichier chiffré ou d’une autre forme : laissé tel quel', () => {
    expect(markedPdf(plainPdf({ catalog: '\n/Metadata 9 0 R' }))!.toString('latin1')).not.toContain('xpacket');
    expect(markedPdf(plainPdf({ trailer: '\n/Encrypt 8 0 R' }))).toBeNull();
    expect(markedPdf(Buffer.from('%PDF-1.7\n%%EOF\n'))).toBeNull();
  });
});
