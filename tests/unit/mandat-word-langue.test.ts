/**
 * D-288, tranche word-langue (correction issue du constat de Doc-F) — langue notée par Word (`w:lang`) dans l'éditeur natif :
 * - un paragraphe dont le texte porte une même langue (et, ou non, sa marque de paragraphe) reste modifiable : titre, intertitre,
 *   champ, paragraphe simple, paragraphe mis en forme, cellule de tableau, valeur reliée ;
 * - à l'enregistrement, la langue est réécrite sur chaque run (et sur la marque de paragraphe si elle y était) : rien n'est perdu ;
 *   un paragraphe réécrit sans changement de texte est identique à l'octet à celui que l'éditeur lit ;
 * - valeur reliée : la langue des propriétés du contrôle est gardée à part ; ligne vide : le texte saisi prend la langue de la marque ;
 * - run vide avec langue : ne compte pas ; même langue aux attributs dans un autre ordre : une seule langue ;
 * - les attributs de la langue (`w:val`, `w:eastAsia`, `w:bidi`) sont gardés tels quels ;
 * - paragraphe à plusieurs langues : verrouillé, motif dit, gardé à l'octet (une réécriture ne saurait pas où va chaque langue) ;
 * - `w:lang` qui porte un contenu inattendu, ou une autre propriété (police) : toujours verrouillé ;
 * - paragraphe ajouté dans Project OS : sans langue (celle du document par défaut).
 */
import { describe, expect, it } from 'vitest';
import type { NativeEditBlock } from '../../src/core/contracts/api/documents';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, readNativeBody } from '../../src/core/documents/wordml';
import { parseXml, serializeNode } from '../../src/core/documents/xml';
import { documentXml } from '../fixtures/documents/docx-builder';

const EN = '<w:lang w:val="en-US"/>';
const FR = '<w:lang w:val="fr-FR"/>';
const run = (text: string, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const mark = (lang: string) => `<w:pPr><w:rPr>${lang}</w:rPr></w:pPr>`;

function read(body: string) {
  const doc = parseXml(documentXml(body));
  return { doc, body: readNativeBody(doc) };
}

/** Corps réécrit (sans en-tête XML ni racine) après les modifications. */
function save(body: string, edits: NativeEditBlock[]): string {
  const { doc, body: b } = read(body);
  const xml = nativeDocumentXml(doc, b, applyNativeEdits(b, edits));
  return xml.slice(xml.indexOf('<w:body>') + '<w:body>'.length, xml.indexOf('</w:body>'));
}

const kinds = (body: string) => nativeApiBlocks(read(body).body).map((b) => (b.kind === 'locked' ? `locked: ${b.reason}` : b.kind));

describe('Langue notée par Word : le paragraphe reste modifiable', () => {
  it('paragraphe simple en anglais (texte et marque) : modifiable ; réécrit sans changement, identique à l’octet', () => {
    const para = `<w:p>${mark(EN)}${run('Project scope', EN)}</w:p>`;
    expect(kinds(para)).toEqual(['text']);
    expect(nativeApiBlocks(read(para).body)[0]).toMatchObject({ kind: 'text', text: 'Project scope' });
    expect(save(para, [{ kind: 'text', text: 'Project scope', from: 0 }])).toBe(para);
  });

  it('texte modifié : la langue est réécrite sur le run et sur la marque de paragraphe', () => {
    const para = `<w:p>${mark(EN)}${run('Project ', EN)}<w:proofErr w:type="spellStart"/>${run('scope', EN)}<w:proofErr w:type="spellEnd"/></w:p>`;
    const out = save(para, [{ kind: 'text', text: 'Project scope and budget', from: 0 }]);
    expect(out).toBe(`<w:p>${mark(EN)}${run('Project scope and budget', EN)}</w:p>`);
    const again = read(out).body.blocks[0]!.parsed;
    expect(again).toMatchObject({ kind: 'text' });
  });

  it('langue du texte seule (marque sans langue) et langue de la marque seule : chacune gardée à sa place', () => {
    const textOnly = `<w:p>${run('Scope', EN)}</w:p>`;
    // Même langue par l'éditeur de page, qui envoie les passages (D-590).
    const deux = `<w:p>${mark(EN)}${run('Scope', EN)}</w:p>`;
    expect(save(deux, [{ kind: 'text', text: 'Scope v2', spans: [{ kind: 'text', text: 'Scope v2' }], from: 0 }])).toBe(`<w:p>${mark(EN)}${run('Scope v2', EN)}</w:p>`);
    expect(save(textOnly, [{ kind: 'text', text: 'Scope v2', from: 0 }])).toBe(`<w:p>${run('Scope v2', EN)}</w:p>`);
    const markOnly = `<w:p>${mark(EN)}${run('Périmètre')}</w:p>`;
    expect(kinds(markOnly)).toEqual(['text']);
    expect(save(markOnly, [{ kind: 'text', text: 'Périmètre v2', from: 0 }])).toBe(`<w:p>${mark(EN)}${run('Périmètre v2')}</w:p>`);
    // Marque et texte de langues différentes : chacun la sienne.
    const both = `<w:p>${mark(FR)}${run('Scope', EN)}</w:p>`;
    expect(save(both, [{ kind: 'text', text: 'Scope v2', from: 0 }])).toBe(`<w:p>${mark(FR)}${run('Scope v2', EN)}</w:p>`);
  });

  it('paragraphe vide qui ne porte que la langue de sa marque (ligne vide de Word) : modifiable ; le texte saisi prend cette langue, comme dans Word', () => {
    const empty = `<w:p>${mark(EN)}</w:p>`;
    expect(kinds(empty)).toEqual(['text']);
    expect(save(empty, [{ kind: 'text', text: '', from: 0 }])).toBe(empty);
    expect(save(empty, [{ kind: 'text', text: 'New line', from: 0 }])).toBe(`<w:p>${mark(EN)}${run('New line', EN)}</w:p>`);
  });

  it('attributs de la langue gardés tels quels (w:eastAsia, w:bidi)', () => {
    const lang = '<w:lang w:val="de-DE" w:eastAsia="ja-JP" w:bidi="ar-SA"/>';
    const para = `<w:p>${run('Umfang', lang)}</w:p>`;
    expect(save(para, [{ kind: 'text', text: 'Umfang neu', from: 0 }])).toBe(`<w:p>${run('Umfang neu', lang)}</w:p>`);
  });

  it('titre, intertitre et champ : langue réécrite après la mise en forme (ordre du schéma)', () => {
    const title = `<w:p><w:pPr><w:spacing w:after="240"/><w:rPr>${EN}</w:rPr></w:pPr>${run('Kick-off', `<w:b/><w:sz w:val="32"/>${EN}`)}</w:p>`;
    expect(kinds(title)).toEqual(['title']);
    // D-1515 : la réécriture pose le niveau de plan du titre, entre l'espacement et la marque de paragraphe ; ensuite rien ne bouge plus.
    const real = (xml: string, level: number) => xml.replace(/(<w:spacing[^>]*\/>)/, `$1<w:outlineLvl w:val="${level}"/>`);
    expect(save(title, [{ kind: 'title', text: 'Kick-off', from: 0 }])).toBe(real(title, 0));
    expect(kinds(real(title, 0))).toEqual(['title']);
    expect(save(real(title, 0), [{ kind: 'title', text: 'Kick-off', from: 0 }])).toBe(real(title, 0));
    expect(save(title, [{ kind: 'title', text: 'Kick-off meeting', from: 0 }])).toBe(real(title, 0).replace('Kick-off', 'Kick-off meeting'));
    const heading = `<w:p><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr>${run('Risks', `<w:b/><w:sz w:val="26"/>${EN}`)}</w:p>`;
    expect(kinds(heading)).toEqual(['heading']);
    expect(save(heading, [{ kind: 'heading', text: 'Main risks', from: 0 }])).toBe(real(heading, 1).replace('Risks', 'Main risks'));
    const field = `<w:p>${run('Owner : ', `<w:b/>${EN}`)}${run('Claire', EN)}</w:p>`;
    expect(nativeApiBlocks(read(field).body)[0]).toMatchObject({ kind: 'field', label: 'Owner', text: 'Claire' });
    expect(save(field, [{ kind: 'field', label: 'Owner', text: 'Marie Martin', from: 0 }])).toBe(field.replace('Claire', 'Marie Martin'));
  });

  it('paragraphe mis en forme (gras, italique) modifié par l’éditeur riche : chaque run et chaque paragraphe produit gardent la langue', () => {
    const para = `<w:p>${mark(EN)}${run('Budget ', EN)}${run('approved', `<w:b/>${EN}`)}</w:p>`;
    const block = nativeApiBlocks(read(para).body)[0]!;
    expect(block).toMatchObject({ kind: 'text', spans: [{ kind: 'text', text: 'Budget ' }, { kind: 'strong', text: 'approved' }] });
    const out = save(para, [{ kind: 'text', text: 'Budget **approved** and *signed*\n\nSecond paragraph', marks: true, from: 0 }]);
    const paragraphs = out.match(/<w:p>.*?<\/w:p>/g)!;
    expect(paragraphs).toHaveLength(2);
    for (const p of paragraphs) {
      expect(p.startsWith(`<w:p>${mark(EN)}`)).toBe(true);
      const runs = p.match(/<w:r>.*?<\/w:r>/g)!;
      for (const r of runs) expect(r).toContain(EN);
    }
    expect(out).toContain(run('approved', `<w:b/>${EN}`));
    expect(out).toContain(run('signed', `<w:i/>${EN}`));
  });

  it('valeur reliée (contrôle pos:) sans langue dans ses propriétés, texte en anglais (PV généré puis passé en anglais dans Word) : modifiable, chacun garde la sienne', () => {
    const sdt = (text: string, ctl: string) => `<w:sdt><w:sdtPr>${ctl ? `<w:rPr>${ctl}</w:rPr>` : ''}<w:tag w:val="pos:decision"/></w:sdtPr><w:sdtContent>${run(text, EN)}</w:sdtContent></w:sdt>`;
    const para = `<w:p>${run('Decision : ', `<w:b/>${EN}`)}${sdt('ok', '')}</w:p>`;
    expect(kinds(para)).toEqual(['field']);
    expect(save(para, [{ kind: 'field', label: 'Decision', text: 'ok', from: 0 }])).toBe(para);
    expect(save(para, [{ kind: 'field', label: 'Decision', text: 'approved', from: 0 }])).toBe(para.replace('>ok<', '>approved<'));
    // Langue dans les propriétés du contrôle seulement (libellé et valeur sans langue) : gardée dans le contrôle, le texte reste sans.
    const ctlOnly = `<w:p>${run('Décision : ', '<w:b/>')}<w:sdt><w:sdtPr><w:rPr>${EN}</w:rPr><w:tag w:val="pos:decision"/></w:sdtPr><w:sdtContent>${run('ok')}</w:sdtContent></w:sdt></w:p>`;
    expect(kinds(ctlOnly)).toEqual(['field']);
    expect(save(ctlOnly, [{ kind: 'field', label: 'Décision', text: 'validée', from: 0 }])).toBe(ctlOnly.replace('>ok<', '>validée<'));
  });

  it('valeur reliée (contrôle pos:) en anglais : modifiable ; langue gardée dans le contrôle ; marqueur surligné avant la langue', () => {
    const sdt = (text: string, rPr: string) =>
      `<w:sdt><w:sdtPr><w:rPr>${EN}</w:rPr><w:alias w:val="Décision"/><w:tag w:val="pos:decision"/><w:id w:val="7"/></w:sdtPr><w:sdtContent>${run(text, rPr)}</w:sdtContent></w:sdt>`;
    const para = `<w:p>${run('Decision : ', `<w:b/>${EN}`)}${sdt('[Valeur absente : Décision]', `<w:highlight w:val="yellow"/>${EN}`)}</w:p>`;
    const block = nativeApiBlocks(read(para).body)[0]!;
    expect(block).toMatchObject({ kind: 'field', label: 'Decision', links: [{ key: 'decision', missing: true }] });
    expect(save(para, [{ kind: 'field', label: 'Decision', text: '[Valeur absente : Décision]', from: 0 }])).toBe(para);
    expect(save(para, [{ kind: 'field', label: 'Decision', text: 'approved', from: 0 }])).toBe(`<w:p>${run('Decision : ', `<w:b/>${EN}`)}${sdt('approved', EN)}</w:p>`);
  });

  it('tableau dont les cellules portent la langue : modifiable ; cellule modifiée et ligne ajoutée gardent la langue', () => {
    const cell = (text: string, rPr: string) => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr><w:p>${run(text, rPr)}</w:p></w:tc>`;
    const table = `<w:tbl><w:tblPr><w:tblW w:w="4000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/><w:gridCol w:w="2000"/></w:tblGrid><w:tr>${cell('Task', `<w:b/>${EN}`)}${cell('Owner', `<w:b/>${EN}`)}</w:tr><w:tr>${cell('Design', EN)}${cell('Claire', FR)}</w:tr></w:tbl>`;
    expect(kinds(table)).toEqual(['table']);
    expect(save(table, [{ kind: 'table', columns: ['Task', 'Owner'], rows: [{ cells: ['Design', 'Claire'], from: 0 }], from: 0 }])).toBe(table);
    const out = save(table, [{ kind: 'table', columns: ['Task', 'Owner'], rows: [{ cells: ['Design review', 'Claire'], from: 0 }, { cells: ['Build', 'Marie Martin'] }], from: 0 }]);
    expect(out).toContain(cell('Task', `<w:b/>${EN}`));
    expect(out).toContain(cell('Design review', EN));
    // Ligne nouvelle : forme (et langues) de la dernière ligne.
    expect(out).toContain(`<w:tr>${cell('Build', EN)}${cell('Marie Martin', FR)}</w:tr>`);
  });

  it('run vide qui porte une langue (marque de Word sans texte) : ne compte pas, le paragraphe reste modifiable avec la langue du texte', () => {
    const para = `<w:p>${run('Le périmètre', FR)}<w:r><w:rPr>${EN}</w:rPr></w:r>${run(' est validé.', FR)}</w:p>`;
    expect(kinds(para)).toEqual(['text']);
    expect(save(para, [{ kind: 'text', text: 'Le périmètre est validé.', from: 0 }])).toBe(`<w:p>${run('Le périmètre est validé.', FR)}</w:p>`);
    // Seul run vide en anglais, texte sans langue : modifiable, sans langue.
    const lone = `<w:p>${run('Scope')}<w:r><w:rPr>${EN}</w:rPr><w:t></w:t></w:r></w:p>`;
    expect(kinds(lone)).toEqual(['text']);
    expect(save(lone, [{ kind: 'text', text: 'Scope v2', from: 0 }])).toBe(`<w:p>${run('Scope v2')}</w:p>`);
  });

  it('même langue écrite avec ses attributs dans un autre ordre : une seule langue, celle du premier run réécrite', () => {
    const a = '<w:lang w:val="en-US" w:eastAsia="zh-CN"/>';
    const b = '<w:lang w:eastAsia="zh-CN" w:val="en-US"/>';
    const para = `<w:p>${run('Project ', a)}${run('scope', b)}</w:p>`;
    expect(kinds(para)).toEqual(['text']);
    expect(save(para, [{ kind: 'text', text: 'Project scope v2', from: 0 }])).toBe(`<w:p>${run('Project scope v2', a)}</w:p>`);
    // Une valeur différente reste une autre langue.
    expect(kinds(`<w:p>${run('Project ', a)}${run('scope', '<w:lang w:eastAsia="ja-JP" w:val="en-US"/>')}</w:p>`)).toEqual(['locked: plusieurs langues dans le paragraphe']);
  });

  it('paragraphe ajouté dans Project OS : sans langue (celle du document)', () => {
    const para = `<w:p>${run('Scope', EN)}</w:p>`;
    expect(save(para, [{ kind: 'keep', from: 0 }, { kind: 'text', text: 'Nouveau paragraphe' }])).toBe(`${para}<w:p>${run('Nouveau paragraphe')}</w:p>`);
  });
});

describe('Ce qui reste verrouillé (rien n’est perdu ni deviné)', () => {
  it('paragraphe à plusieurs langues (deux langues, ou un passage sans langue) : verrouillé, motif dit, gardé à l’octet', () => {
    const two = `<w:p>${run('Le livrable ', FR)}${run('kick-off', EN)}</w:p>`;
    const partial = `<w:p>${run('Le livrable ')}${run('kick-off', EN)}</w:p>`;
    expect(kinds(two)).toEqual(['locked: plusieurs langues dans le paragraphe']);
    expect(kinds(partial)).toEqual(['locked: plusieurs langues dans le paragraphe']);
    expect(save(two, [{ kind: 'keep', from: 0 }])).toBe(two);
    expect(() => save(two, [{ kind: 'text', text: 'Le livrable kick-off', from: 0 }])).toThrow(/verrouillé/);
    // Valeur reliée dont le texte n'a pas la langue du libellé : plusieurs langues aussi.
    const sdt = `<w:p>${run('Decision : ', `<w:b/>${EN}`)}<w:sdt><w:sdtPr><w:tag w:val="pos:decision"/></w:sdtPr><w:sdtContent>${run('ok', FR)}</w:sdtContent></w:sdt></w:p>`;
    expect(kinds(sdt)).toEqual(['locked: plusieurs langues dans le paragraphe']);
  });

  it('langue avec un contenu inattendu : toujours verrouillée ; police et marque de paragraphe : gardées à la réécriture (D-590)', () => {
    expect(kinds(`<w:p>${run('Scope', '<w:lang w:val="en-US"><w:x/></w:lang>')}</w:p>`)).toEqual(['locked: langue notée de façon particulière']);
    expect(kinds(`<w:p>${run('Scope', `${EN}${FR}`)}</w:p>`)).toEqual(['locked: langue notée de façon particulière']);
    for (const [before, after] of [
      [`<w:p>${run('Scope', `<w:rFonts w:ascii="Arial"/>${EN}`)}</w:p>`, `<w:p>${run('Budget', `<w:rFonts w:ascii="Arial"/>${EN}`)}</w:p>`],
      [`<w:p><w:pPr><w:rPr><w:b/>${EN}</w:rPr></w:pPr>${run('Scope', EN)}</w:p>`, `<w:p><w:pPr><w:rPr><w:b/>${EN}</w:rPr></w:pPr>${run('Budget', EN)}</w:p>`],
    ] as const) {
      expect(kinds(before)).toEqual(['text']);
      expect(save(before, [{ kind: 'text', text: 'Budget', from: 0 }])).toBe(after);
    }
  });

  it('cellule d’en-tête et cellule de données : la règle de langue est la même que pour un paragraphe', () => {
    const cell = (inner: string) => `<w:tc><w:p>${inner}</w:p></w:tc>`;
    const table = `<w:tbl><w:tr>${cell(run('Task', `<w:b/>${EN}`))}</w:tr><w:tr>${cell(run('Le ', FR) + run('kick-off', EN))}</w:tr></w:tbl>`;
    expect(kinds(table)).toEqual(['locked: Tableau : plusieurs langues dans le paragraphe']);
  });

  it('la langue lue est la sérialisation de l’élément d’origine (aucun attribut inventé)', () => {
    const lang = parseXml('<w:lang w:val="en-GB" w:bidi="he-IL"/>').nodes[0]!;
    const para = `<w:p>${run('Colour', serializeNode(lang))}</w:p>`;
    expect(save(para, [{ kind: 'text', text: 'Colours', from: 0 }])).toContain('<w:lang w:val="en-GB" w:bidi="he-IL"/>');
  });
});
