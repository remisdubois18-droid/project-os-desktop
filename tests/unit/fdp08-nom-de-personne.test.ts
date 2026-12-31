/** FDP-08 (D-469) : recherche d'une personne par son nom et ses autres écritures ; page lisible de l'export. */
import { describe, expect, it } from 'vitest';
import { groupTraces, isPersonTracesHtml, nameMatcher, personTracesHtml, privateNote, type PersonTrace } from '../../src/core/people/everything';

const trace = (o: Partial<PersonTrace>): PersonTrace => ({ group: 'elements', label: 'Élément', projectId: null, projectName: null, itemId: null, ref: null, title: null, field: null, text: '', at: null, trashed: false, privateToStation: false, ...o });

describe('nameMatcher', () => {
  const m = nameMatcher(['Jean-Noël Œuvrard', 'J. Œuvrard']);
  it('ne regarde ni la casse, ni les accents, ni la ponctuation, ni l’ordre des deux parties', () => {
    for (const t of ['jean-noel œuvrard', 'JEAN NOËL ŒUVRARD', 'Œuvrard, Jean-Noël', 'vu avec J. Œuvrard hier', 'jean.noel.œuvrard@exemple.fr', 'Jean-Noe\u0308l Œuvrard']) expect(m.test(t), t).toBe(true);
  });
  it('trouve « NOM Prénom » pour un nom en plusieurs mots, et une lettre liée écrite en deux', () => {
    const cases: [string, string][] = [
      ['Marie Le Goff', 'LE GOFF Marie'],
      ['LE GOFF Marie', 'Marie Le Goff'],
      ['Jean de la Tour', 'de la Tour, Jean'],
      ['Jean Martin Dupont', 'MARTIN DUPONT Jean'],
      ['Jean-Noël Œuvrard', 'OEUVRARD Jean-Noel'],
      ['Laetitia Oeuvrard', 'Lætitia Œuvrard'],
    ];
    for (const [name, text] of cases) expect(nameMatcher([name]).test(`Voir ${text}.`), `${name} / ${text}`).toBe(true);
    expect(nameMatcher(['Laetitia Oeuvrard']).passages('avec Lætitia Œuvrard ici', 3)).toEqual(['…ec Lætitia Œuvrard ic…']);
  });
  it('ne trouve pas un prénom seul, un nom plus long ni une faute (limites dites à l’écran)', () => {
    for (const t of ['Jean-Noël', 'Jean-Noël Œuvrardin', 'Jean-Noël Euvrard', 'Marjean-Noël Œuvrard']) expect(m.test(t), t).toBe(false);
  });
  it('rend le passage du texte d’origine, accents compris, et réunit les citations voisines', () => {
    const text = `${'é'.repeat(300)} Jean-Noël Œuvrard puis J. Œuvrard ${'à'.repeat(300)}`;
    const [p, ...rest] = m.passages(text, 10);
    expect(rest).toEqual([]);
    expect(p).toBe(`…${'é'.repeat(9)} Jean-Noël Œuvrard puis J. Œuvrard ${'à'.repeat(9)}…`);
  });
  it('un nom sans lettre ne cherche rien', () => expect(nameMatcher(['—', '']).test('n’importe quoi')).toBe(false));
  it('un nom à signes spéciaux est pris à la lettre', () => {
    expect(nameMatcher(['A+B (x)']).test('voir a+b (x) ici')).toBe(true);
    expect(nameMatcher(['C.*']).test('cour')).toBe(false);
  });
});

it('les totaux restent entiers quand une famille est coupée', () => {
  const g = groupTraces([trace({}), trace({}), trace({ group: 'journal' })], 1);
  expect(g.map((x) => [x.key, x.total, x.entries.length])).toEqual([['elements', 2, 1], ['journal', 1, 1]]);
});

it('la page lisible échappe le texte et dit ses limites', () => {
  const traces = [trace({ text: '<script>x</script> & suite', at: '2026-12-01' })];
  const html = personTracesHtml({ name: 'Léa <b>', names: ['Léa <b>'], contacts: ['lea<b>@exemple.test'], at: '2026-12-22T10:00:00.000Z', total: 1, groups: groupTraces(traces, 10), privateCount: 2, missing: ['1 pièce jointe <n’a> pas pu être lue'] }, 'WS');
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('Léa <b>');
  expect(html).toContain('01/12/2026');
  expect(html).toContain('1 pièce jointe &lt;n’a&gt; pas pu être lue');
  expect(html).toContain('2 passages trouvés dans des notes privées');
  expect(isPersonTracesHtml(html)).toBe(true);
  expect(isPersonTracesHtml('{"format":"project-os/export"}')).toBe(false);
  expect(privateNote(0)).toBeNull();
});
