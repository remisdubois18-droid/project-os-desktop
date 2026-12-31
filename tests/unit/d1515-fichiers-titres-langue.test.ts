/**
 * D-1515 (UC-32, UC-37, accessibilité) : les fichiers Word produits portent de vrais titres (niveau de plan) et leur langue ; l'éditeur
 * relit les titres d'avant et ceux d'après. Le PDF est prouvé par le harnais d'impression (`tests/e2e/print-port.spec.ts`).
 */
import { describe, expect, it } from 'vitest';
import { minutesDocxParts } from '../../src/core/meetings/minutes-docx';
import { nativeApiBlocks, readNativeBody } from '../../src/core/documents/wordml';
import { documentXmlOf, MAIN_PART_NAME, minimalPackageParts, nativeBlockXml, W_NS } from '../../src/core/documents/wordml-build';
import { blankPageParts } from '../../src/core/documents/page-docx';
import { parseXml } from '../../src/core/documents/xml';
import { registerDocxParts } from '../../src/core/retention/register-docx';
import { packageBytes } from '../../src/backend/modules/documents/package';
import { samePackage } from '../../src/backend/modules/documents/same-package';

type Part = { name: string; text: string };
const part = (parts: Part[], name: string) => parts.find((p) => p.name === name)?.text ?? '';
/** Niveau de plan et texte de chaque titre du document, dans l'ordre. */
const headings = (parts: Part[]) =>
  (part(parts, MAIN_PART_NAME).match(/<w:p>.*?<\/w:p>/g) ?? []).flatMap((p) => {
    const level = /<w:outlineLvl w:val="(\d)"\/>/.exec(p)?.[1];
    return level === undefined ? [] : [`${level} ${(p.match(/<w:t [^>]*>[^<]*/g) ?? []).map((t) => t.replace(/^<[^>]*>/, '')).join('')}`];
  });

const minutes = minutesDocxParts(
  { title: 'Revue', project: 'Refonte', date: '2026-10-17', hours: '14 h' },
  { version: 1, publishedAt: '2026-10-25T09:30:00.000Z', publishedBy: 'Alex', reason: null } as never,
  [{ key: 'a', kind: 'free', title: 'Notes', body: 'Texte' }, { key: 'b', kind: 'items', title: 'Actions', body: '- A' }] as never,
);
const register = registerDocxParts([{ kind: 'title', text: 'Fiche' }, { kind: 'heading', text: 'Données' }, { kind: 'text', text: 'Texte' }]);
const generated = minimalPackageParts(documentXmlOf([{ kind: 'title', text: 'Procès-verbal' }, { kind: 'heading', text: 'Recette' }, { kind: 'text', text: 'Texte' }]));

describe('fichiers Word produits', () => {
  it('le titre et chaque partie sont de vrais titres, l’un au-dessus des autres ; le texte n’en est pas', () => {
    expect(headings(minutes)).toEqual(['0 Compte rendu — Revue', '1 Notes', '1 Actions']);
    expect(headings(register)).toEqual(['0 Fiche', '1 Données']);
    expect(headings(generated)).toEqual(['0 Procès-verbal', '1 Recette']);
  });

  it.each([['compte rendu', minutes], ['fiche du registre', register], ['document produit', generated], ['page', blankPageParts()]] as const)('%s : en français, styles déclarés une seule fois et reliés', (_, parts) => {
    // Sans police ni taille, des styles réduits à la langue feraient passer le texte de Calibri 11 à Times New Roman 10.
    expect(part([...parts], 'word/styles.xml')).toMatch(/<w:rFonts w:ascii="Calibri"[^>]*\/><w:sz w:val="22"\/><w:szCs w:val="22"\/><w:lang w:val="fr-FR"\/>/);
    expect(parts.map((p) => p.name).filter((n) => n === 'word/styles.xml')).toHaveLength(1);
    for (const p of parts) expect(() => parseXml(p.text)).not.toThrow();
    expect(part([...parts], '[Content_Types].xml').match(/PartName="\/word\/styles\.xml"/g)).toHaveLength(1);
    const rels = part([...parts], 'word/_rels/document.xml.rels');
    expect(rels.match(/Target="styles\.xml"/g)).toHaveLength(1);
    const ids = [...rels.matchAll(/ Id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('éditeur de document', () => {
  const kinds = (inner: string) =>
    nativeApiBlocks(readNativeBody(parseXml(`<w:document xmlns:w="${W_NS}"><w:body>${inner}</w:body></w:document>`))).map((b) => (b.kind === 'heading' ? `heading ${b.level ?? '-'}` : b.kind));
  const written = [nativeBlockXml({ kind: 'title', segments: [{ text: 'Fiche', tag: null, alias: null, marker: false }] }), nativeBlockXml({ kind: 'heading', segments: [{ text: 'Données', tag: null, alias: null, marker: false }] })].join('');

  it('relit pareil un titre écrit avant et un titre écrit après', () => {
    expect(written.match(/w:outlineLvl/g)).toHaveLength(2);
    expect(kinds(written)).toEqual(['title', 'heading -']);
    expect(kinds(written.replace(/<w:outlineLvl [^>]*>/g, ''))).toEqual(['title', 'heading -']);
  });

  it('un paragraphe ordinaire qu’une personne a rangé parmi les titres reste lu comme un titre, à son niveau', () => {
    expect(kinds('<w:p><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:r><w:t>Partie</w:t></w:r></w:p>')).toEqual(['heading 2']);
  });
});

it('un modèle à la charte écrit avant ces niveaux de plan est reconnu comme le portant déjà (D-1085) ; un autre texte, non', () => {
  const entries = (change: (text: string) => string) => blankPageParts().map((p) => ({ name: p.name, data: Buffer.from(p.name === MAIN_PART_NAME ? change(p.text.replace('<w:body>', `<w:body>${nativeBlockXml({ kind: 'title', segments: [{ text: 'Fiche', tag: null, alias: null, marker: false }] })}`)) : p.text, 'utf8') }));
  const made = packageBytes(entries((x) => x), ['[Content_Types].xml']);
  expect(samePackage(made, entries((x) => x.replace(/<w:outlineLvl [^>]*>/, '')))).toBe(true);
  expect(samePackage(made, entries((x) => x.replace('Fiche', 'Note')))).toBe(false);
});
