/** D-1487 (UC-41) : dans une question, un prénom ou un nom seul reçoit l'étiquette de la seule personne qu'il désigne ; sinon, c'est dit. */
import { describe, expect, it } from 'vitest';
import { maskText, unmaskText, type KnownData } from '../../src/core/providers/anonymize';
import { unclearNotices } from '../../src/core/providers/anonymize-question';

const DATA = ['[A-1] Relancer | responsable : Léopoldine Vauquelin | en retard', '[A-2] Écrire | responsable : Oscar Lemaitre'].join('\n');
const PEOPLE = [['Léopoldine Vauquelin'], ['Oscar Lemaitre']];
/** Texte envoyé pour cette question, et ce qui est dit à la personne. */
function ask(question: string, known: Partial<KnownData> = {}, data = DATA) {
  const head = `${data}\nQuestion : `;
  const mask = maskText(head + question, { people: PEOPLE, amounts: [], ...known }, { question: head.length });
  return { mask, asked: mask.text.slice(mask.text.lastIndexOf('Question : ') + 11), data: mask.text.slice(0, mask.text.lastIndexOf('\nQuestion : ')), said: mask.unclear };
}

describe('nom seul dans une question (D-1487)', () => {
  it('prénom ou nom : l’étiquette de la personne, et son nom entier au retour', () => {
    expect(ask('Combien Léopoldine a-t-elle d’actions en retard ?').asked).toBe('Combien Personne 1 a-t-elle d’actions en retard ?');
    expect(ask('Que fait LEMAITRE, et Vauquelin ?').asked).toBe('Que fait Personne 2, et Personne 1 ?');
    const { mask, said } = ask('Et Léopoldine ? Et Léopoldine Vauquelin ?');
    expect(mask.text.endsWith('Et Personne 1 ? Et Personne 1 ?')).toBe(true);
    expect(said).toEqual([]);
    expect(unmaskText('Personne 1 a une action en retard.', mask).text).toBe('Léopoldine Vauquelin a une action en retard.');
  });

  it('nom composé, particule et civilité', () => {
    const people = [['Marie-Claire de La Tour'], ['Jean Dupont']];
    const data = '[A-1] Relire | responsable : Marie-Claire de La Tour\n[A-2] Voir M. Dupont | responsable : Jean Dupont';
    expect(ask('Où en est Claire ?', { people }, data).asked).toBe('Où en est Personne 1 ?');
    expect(ask('Où en est Mme de La Tour ?', { people }, data).asked).toBe('Où en est Mme Personne 1 ?');
    // « M. Dupont » a sa propre étiquette dans les données : l'IA apprend que c'est la même personne, une seule fois.
    expect(ask('Où en est Dupont ? Et Dupont ?', { people }, data)).toMatchObject({ asked: 'Où en est Personne 3 (écrit aussi Personne 2) ? Et Personne 3 ?', said: [] });
  });

  it('le mot seul des données garde son étiquette, dite avec celle de la personne', () => {
    const data = `${DATA}\n[A-3] Appeler Léopoldine`;
    const r = ask('Où en est l’appel à Léopoldine ?', {}, data);
    expect(r.data).toContain('[A-3] Appeler Personne 3');
    expect(r.asked).toBe('Où en est l’appel à Personne 1 (écrit aussi Personne 3) ?');
    // Les données ne la nomment que par ce mot : rien à relier.
    expect(ask('Et Léopoldine ?', {}, '[A-3] Appeler Léopoldine').asked).toBe('Et Personne 1 ?');
  });

  it('plusieurs personnes possibles : rien n’est relié, et c’est dit', () => {
    const several = [{ written: 'Léopoldine', why: 'several' }];
    expect(ask('Et Léopoldine ?', { people: [...PEOPLE, ['Léopoldine Marchand']] })).toMatchObject({ asked: 'Et Personne 3 ?', said: several });
    // Une participante de réunion, ou un champ qui ne porte que le prénom : peut-être quelqu'un d'autre.
    expect(ask('Et Léopoldine ?', { wholeNames: ['Léopoldine Marchand'] }).said).toEqual(several);
    expect(ask('Et Léopoldine ?', { people: [...PEOPLE, ['Léopoldine']] }).said).toEqual(several);
    expect(unclearNotices(ask('Et Léopoldine ?', { wholeNames: ['Léopoldine Marchand'] }).said)).toEqual(['L’IA ne peut pas savoir qui est « Léopoldine » : plusieurs noms connus correspondent. Écrivez le prénom et le nom.']);
    // Le nom entier lève le doute.
    expect(ask('Et Léopoldine Vauquelin ?', { people: [...PEOPLE, ['Léopoldine Marchand']] }).said).toEqual([]);
  });

  it('le même nom écrit autrement n’est pas une autre personne', () => {
    for (const other of [{ wholeNames: ['Léopoldine Vauquelin'] }, { people: [...PEOPLE, ['VAUQUELIN Léopoldine']] }]) {
      expect(ask('Et Léopoldine ?', other)).toMatchObject({ asked: 'Et Personne 1 ?', said: [] });
    }
    // Les deux écritures partent, sous deux étiquettes : le compte de l'une serait faux.
    expect(ask('Et Léopoldine ?', { people: [...PEOPLE, ['VAUQUELIN Léopoldine']] }, `${DATA}\n[A-3] Voir | responsable : VAUQUELIN Léopoldine`).said).toHaveLength(1);
    // Surnom écrit dans la liste des personnes.
    expect(ask('Et Léo ? Et Vauquelin ?', { people: [['Léopoldine Vauquelin', 'Léo', 'Vauquelin'], ['Oscar Lemaitre']] })).toMatchObject({ asked: 'Et Personne 1 ? Et Personne 1 ?', said: [] });
  });

  it.each([
    ['un autre prénom', 'Combien Paul Vauquelin a-t-il d’actions ?', 'Paul Vauquelin', 'Combien Paul Personne 3 a-t-il'],
    ['un autre nom', 'Que fait Léopoldine Durand ?', 'Léopoldine Durand', 'Que fait Personne 3 Durand ?'],
    ['une autre initiale', 'Que fait P. Vauquelin ?', 'P. Vauquelin', 'Que fait P. Personne 3 ?'],
    ['un nom composé', 'Que fait Vauquelin-Durand ?', 'Vauquelin Durand', 'Que fait Personne 3-Durand ?'],
    ['un nom en capitales', 'Que fait DURAND Léopoldine ?', 'DURAND Léopoldine', 'Que fait DURAND Personne 3 ?'],
    ['un prénom après le nom', 'Et Mme Vauquelin (Sophie) ?', 'Vauquelin Sophie', 'Et Mme Personne 3 (Sophie) ?'],
  ])('%s : ce n’est pas la personne connue, et c’est dit', (_, question, written, asked) => {
    const r = ask(question);
    expect(r.asked).toContain(asked);
    expect(r.said).toEqual([{ written, why: 'other' }]);
    expect(unclearNotices(r.said)[0]).toContain(`« ${written} » ne correspond à aucune personne connue`);
  });

  it.each(['Combien Vauquelin a-t-elle d’actions ?', 'Appeler Léopoldine ?', 'Que fait L. Vauquelin ?', 'Et Mme Vauquelin ?', 'Relance Vauquelin lundi.', 'Que fait Vauquelin Lundi ?', 'Est-ce qu’Oscar suit Vauquelin ?'])('« %s » : la personne connue', (question) => {
    const r = ask(question);
    expect(r.asked).toMatch(/Personne [12]/);
    expect(r.asked).not.toContain('Personne 3');
    expect(r.said).toEqual([]);
  });

  it('un homonyme dans les données n’est jamais dit être la même personne', () => {
    const r = ask('Que fait Vauquelin ?', {}, `${DATA}\n[A-3] Voir avec Paul Vauquelin`);
    expect(r.asked).toBe('Que fait Personne 1 ?');
    expect(r.said).toEqual([{ written: 'Vauquelin', why: 'data' }]);
  });

  it('dans les échanges rappelés : la même étiquette, sans rien redire', () => {
    const head = `${DATA}\n`;
    const past = 'Combien Léopoldine a-t-elle d’actions ? Et léopoldine ? Et Paul Vauquelin ?';
    const text = `${head}${past}\nQuestion : Lesquelles ?`;
    const mask = maskText(text, { people: PEOPLE, amounts: [] }, { question: text.length - 'Lesquelles ?'.length, recalled: [head.length, head.length + past.length] });
    expect(mask.text).toContain('Combien Personne 1 a-t-elle d’actions ? Et Personne 3 ? Et Paul Personne 4 ?');
    expect(mask.unclear).toEqual([]);
  });

  it('sans majuscule, ou trop court : rien n’est relié, et c’est dit ; un mot ordinaire ne dit rien', () => {
    expect(ask('combien léopoldine a d’actions ?')).toMatchObject({ asked: 'combien Personne 3 a d’actions ?', said: [{ written: 'léopoldine', why: 'lower' }] });
    const people = [...PEOPLE, ['Léa Roy']];
    expect(ask('Combien Léa a-t-elle d’actions ?', { people })).toMatchObject({ asked: 'Combien Léa a-t-elle d’actions ?', said: [{ written: 'Léa', why: 'short' }] });
    expect(ask('Combien Léa Roy a-t-elle d’actions ?', { people }).said).toEqual([]);
    expect(ask('Le roi est-il prêt ? Qui décide ?', { people }).said).toEqual([]);
  });

  it('hors de la question, et sans question, rien ne change', () => {
    const data = `${DATA}\n[A-3] Appeler Léopoldine, puis oscar`;
    expect(ask('Que faire ?', {}, data)).toMatchObject({ data: expect.stringContaining('[A-3] Appeler Personne 3, puis Personne 4'), said: [] });
    const plain = maskText(`${data}\nEt Léopoldine ?`, { people: PEOPLE, amounts: [] });
    expect(plain.text.endsWith('Et Personne 3 ?')).toBe(true);
    expect(plain.unclear).toEqual([]);
  });
});
