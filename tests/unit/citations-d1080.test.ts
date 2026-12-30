/** D-1080 — une fiche citée s'écrit dans Word par un renvoi interne, se relit telle quelle, et devient du texte hors du projet. */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { anchoredId, citeAddress, citeAnchor, citedId, citedInWord, citeText, findCites, pageAddress, uncited } from '../../src/core/documents/citations';
import { pageHtml, pageMarkdown, pageText } from '../../src/core/documents/open-formats';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, NativeParts, readNativeBody } from '../../src/core/documents/wordml';
import { W_NS } from '../../src/core/documents/wordml-build';
import { parseXml } from '../../src/core/documents/xml';
import { pageTemplateFrom } from '../../src/core/work-templates';

const ID = '01a2c2fa-2f9b-72ed-8619-90645bfe2dca';
const xmlOf = (body: string) => `<w:document xmlns:w="${W_NS}"><w:body>${body}<w:sectPr/></w:body></w:document>`;
const read = (xml: string) => {
  const doc = parseXml(xml);
  return { doc, body: readNativeBody(doc, new NativeParts(() => null)) };
};
const save = (xml: string, edits: NativeEditBlock[]) => {
  const { doc, body } = read(xml);
  return { xml: nativeDocumentXml(doc, body, applyNativeEdits(body, edits)), changes: body.parts.changes() };
};
const spans = [{ kind: 'text' as const, text: 'Voir ' }, { kind: 'link' as const, text: 'T-12 Commander', href: citeAddress(ID) }, { kind: 'text' as const, text: ' avant mardi' }];

describe('adresse d’une fiche citée', () => {
  it('va et revient, en 40 signes au plus dans Word ; rien d’autre ne passe pour une fiche', () => {
    expect(citedId(citeAddress(ID))).toBe(ID);
    expect(anchoredId(citeAnchor(ID))).toBe(ID);
    expect(citeAnchor(ID).length).toBeLessThanOrEqual(40);
    for (const bad of ['fiche:', 'fiche:x', `fiche:${ID}/..`, ` fiche:${ID}`, 'javascript:alert(1)', `FICHE:${ID}`]) expect(citedId(bad)).toBeNull();
    expect(pageAddress('javascript:alert(1)')).toBeNull();
    expect(pageAddress('https://exemple.fr')).toBe('https://exemple.fr/');
  });
});

describe('dans le fichier Word', () => {
  it('s’écrit sans relation, se relit, se garde à l’octet, et se trouve sans analyser le fichier', () => {
    const made = save(xmlOf(''), [{ kind: 'text', text: '', spans }]);
    expect(made.xml).toContain(`<w:hyperlink w:anchor="${citeAnchor(ID)}" w:history="1">`);
    expect(made.changes.some((c) => c.name.endsWith('.rels'))).toBe(false);
    const { body } = read(made.xml);
    expect(nativeApiBlocks(body)).toMatchObject([{ kind: 'text', spans }]);
    expect(nativeApiBlocks(body)[0]).not.toHaveProperty('styled');
    expect(save(made.xml, [{ kind: 'keep', from: 0 }]).xml).toBe(made.xml);
    expect([...citedInWord(made.xml)]).toEqual([ID]);
  });

  it('un renvoi d’un autre logiciel reste un passage gardé tel quel', () => {
    for (const attrs of ['w:anchor="_Toc123"', `w:anchor="${citeAnchor(ID)}" w:tooltip="x"`]) expect(nativeApiBlocks(read(xmlOf(`<w:p><w:hyperlink ${attrs}><w:r><w:t>a</w:t></w:r></w:hyperlink></w:p>`)).body)[0]!.kind).toBe('locked');
  });

  it('une adresse interdite reste refusée', () => {
    expect(() => save(xmlOf(''), [{ kind: 'text', text: '', spans: [{ kind: 'link', text: 'x', href: 'fiche:../x' }] }])).toThrow(/adresse permise/);
  });
});

describe('hors du projet', () => {
  const blocks: NativeBlock[] = [{ kind: 'text', text: 'Voir T-12 Commander avant mardi', links: [], spans }];
  it('un export et un modèle n’en gardent que le texte', () => {
    for (const out of [pageHtml('P', blocks), pageMarkdown('P', blocks), pageText('P', blocks)]) {
      expect(out).toContain('Commander avant mardi');
      expect(out).not.toContain('fiche:');
    }
    expect(uncited(blocks)[0]).toMatchObject({ spans: [{ kind: 'text' }, { kind: 'text', text: 'T-12 Commander' }, { kind: 'text' }] });
    expect(JSON.stringify(pageTemplateFrom(blocks).content)).not.toContain(ID);
  });
});

describe('fiches proposées', () => {
  const list = [
    { id: 'a', ref: 'T-1', title: 'Préparer la salle', type: 'Tâche' },
    { id: 'b', ref: 'T-12', title: 'Commander', type: 'Tâche' },
    { id: 'c', ref: 'R-3', title: 'Retard de commande', type: 'Risque' },
  ];
  it('la référence d’abord, puis les mots du titre, sans accents ni majuscules', () => {
    const ids = (q: string) => findCites(list, q).map((c) => c.id);
    expect(ids('t-1')).toEqual(['a', 'b']);
    expect(ids('PREP')).toEqual(['a']);
    expect(ids('comm')).toEqual(['b', 'c']);
    expect(ids('risque')).toEqual(['c']);
    expect(ids('camille')).toEqual([]);
    expect(ids('')).toEqual(['a', 'b', 'c']);
    expect(citeText({ ref: 'T-1', title: 'a]b\nc' })).toBe('T-1 a b c');
  });
});
