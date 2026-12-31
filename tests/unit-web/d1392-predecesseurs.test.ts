/**
 * D-1392 (UC-16) : prédécesseurs tapés dans le tableau du planning. Lecture de la saisie, puis la case de la vraie `GanttView` (faux diagramme, faux pont) :
 * ce qui part, ce qui est dit, un seul « Annuler ». Lundi 1er février 2027, équipe du lundi au vendredi.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { afterRevert, type PlanHistory } from '../../src/renderer/features/projects/views/plan-undo-stack';
import { loopingByParent, loopingPred, parsePreds, predNotation, predsChange, predsErrors, relatedPred, type PredItem, type PredsChange, type WrittenPred } from '../../src/renderer/features/projects/views/plan-preds';
import { ganttItem, ganttLink, ganttScreen } from './vue-gantt';

vi.mock('@svar-ui/react-gantt', () => ({ registerScaleUnit: () => undefined, Gantt: () => null }));
const question = vi.hoisted(() => ({ asked: [] as string[], answer: true, meanwhile: null as (() => Promise<void>) | null }));
vi.mock('../../src/renderer/components/confirm-dialog', async (original) => ({
  ...(await original<object>()),
  askConfirm: async ({ title }: { title: string }) => {
    question.asked.push(title);
    await question.meanwhile?.();
    return question.answer;
  },
}));
vi.mock('../../src/renderer/features/projects/views/use-plan-columns', () => ({ usePlanColumns: () => [['preds'], () => undefined] }));

const known = (...refs: string[]): PredItem[] => refs.map((ref) => ({ id: ref, ref, planned: !ref.startsWith('R-') }));
const row = { id: 'A-1', ref: 'A-1' };
const read = (text: string, items = known('A-1', 'A-12', 'A-14', 'A-15', 'A-18')) => {
  const r = parsePreds(text, row, items);
  return r.ok ? r.links.map((l) => `${l.pred} ${l.type} ${l.lag}`) : r.why;
};

describe('lire la saisie', () => {
  it('les formes de Microsoft Project, en français ou en anglais, avec ou sans espaces', () => {
    expect(read('14FD+3')).toEqual(['A-14 fs 3']);
    expect(read('12;15DD')).toEqual(['A-12 fs 0', 'A-15 ss 0']);
    expect(read('14FD+3;18FF-1')).toEqual(['A-14 fs 3', 'A-18 ff -1']);
    expect(read(' a-14 ss - 2 j ; A-15sf;;12 + 4 jours ;')).toEqual(['A-14 ss -2', 'A-15 sf 0', 'A-12 fs 4']);
    expect(read('12FS;14DF−1')).toEqual(['A-12 fs 0', 'A-14 sf -1']);
    expect(read('')).toEqual([]);
  });
  it('le nombre vise la même sorte que la ligne, sinon la seule tâche qui le porte ; la référence passe toujours', () => {
    expect(read('14', known('A-1', 'A-14', 'J-14'))).toEqual(['A-14 fs 0']);
    expect(read('7FF', known('A-1', 'J-7'))).toEqual(['J-7 ff 0']);
    // Un risque n'est pas dans le planning : seule sa référence entière le désigne.
    expect(read('7', known('A-1', 'J-7', 'R-7'))).toEqual(['J-7 fs 0']);
    expect(read('R-7', known('A-1', 'R-7'))).toEqual(['R-7 fs 0']);
    expect(read('7', known('A-1', 'J-7', 'E-7'))).toBe(predsErrors.several('7', ['J-7', 'E-7']));
    // Une référence dont les lettres ressemblent à un type.
    expect(read('SF-3;FD-2DD+1', known('A-1', 'SF-3', 'FD-2'))).toEqual(['SF-3 fs 0', 'FD-2 ss 1']);
  });
  it('une faute dit laquelle, et rien n’est retenu ; toutes les fautes sont dites', () => {
    expect(read('99')).toBe(predsErrors.unknown('99', '99'));
    expect(read('12;b-3FD')).toBe(predsErrors.unknown('b-3FD', 'B-3'));
    expect(read('12XX')).toBe(predsErrors.format('12XX'));
    expect(read('12,14')).toBe(predsErrors.comma('12,14'));
    expect(read('12FD+400')).toBe(predsErrors.lag('12FD+400'));
    // La virgule est dans le décalage : c'est lui qui ne va pas (PN-10).
    for (const t of ['12FD+1,5', '12FD+0,5 j', '12-1,5']) expect(read(t)).toBe(predsErrors.commaLag(t));
    expect(predsErrors.commaLag('9FD+0,5')).toBe('« 9FD+0,5 » : le décalage est un nombre entier de jours de travail, de −365 à 365. Pour deux tâches, séparez-les par un point-virgule.');
    for (const t of ['12FD+1,14FD', 'A-12,14']) expect(read(t)).toBe(predsErrors.comma(t));
    expect(read('1')).toBe(predsErrors.self('1'));
    expect(read('12;A-12DD')).toBe(predsErrors.twice('A-12DD', 'A-12'));
    expect(read('99;12XX')).toBe(`${predsErrors.unknown('99', '99')} ${predsErrors.format('12XX')}`);
  });
  it('un lien se relit comme il se tape', () => {
    const items = known('A-1', 'A-14');
    for (const type of ['fs', 'ss', 'ff', 'sf'] as const) for (const lag of [0, 3, -1]) expect(read(predNotation('A-14', { type, lag }), items)).toEqual([`A-14 ${type} ${lag}`]);
    expect([predNotation('A-14', {}), predNotation('A-14', { lag: 3 }), predNotation('A-14', { type: 'ss' })]).toEqual(['A-14', 'A-14FD+3', 'A-14DD']);
  });
});

describe('ce qui change', () => {
  const was = (pred: string, more: Partial<WrittenPred> = {}): WrittenPred => ({ id: `l-${pred}`, pred, type: 'fs', lag: 0, ...more });
  it('retire, change, ajoute ; un lien caché reste, et tapé il n’est pas ajouté deux fois', () => {
    const mine = [was('b'), was('c')];
    const c = predsChange([{ pred: 'c', type: 'ss', lag: 0 }, { pred: 'd', type: 'fs', lag: 2 }, { pred: 'h', type: 'fs', lag: 0 }], mine, [...mine, was('h'), was('z')]);
    expect(c).toEqual({ remove: [mine[0]], change: [{ link: mine[1], after: { type: 'ss', lag: 0 } }], add: [{ pred: 'd', type: 'fs', lag: 2 }] });
  });
  it('une boucle se voit de proche en proche ; un lien retiré par la même saisie n’y compte plus', () => {
    // c attend b, qui attend a : a ne peut pas attendre c.
    const links = [{ id: '1', pred: 'a', succ: 'b' }, { id: '2', pred: 'b', succ: 'c' }];
    const add = [{ pred: 'c', type: 'fs' as const, lag: 0 }];
    expect(loopingPred('a', { remove: [], change: [], add }, links)).toBe('c');
    expect(loopingPred('c', { remove: [], change: [], add: [{ ...add[0]!, pred: 'a' }] }, links)).toBeNull();
    expect(loopingPred('b', { remove: [was('a', { id: '1' })], change: [], add: [{ ...add[0]!, pred: 'x' }] }, links)).toBeNull();
  });
  const added = (...preds: string[]): PredsChange => ({ remove: [], change: [], add: preds.map((pred) => ({ pred, type: 'fs', lag: 0 })) });
  it('un parent ou un sous-élément de la ligne, à toute profondeur, ne s’attend pas ; un lien déjà là se garde', () => {
    // g contient p, qui contient e.
    const parentOf = new Map([['g', null], ['p', 'g'], ['e', 'p'], ['x', null]]);
    expect([relatedPred('e', added('x', 'p'), parentOf), relatedPred('e', added('g'), parentOf)]).toEqual([{ pred: 'p', is: 'parent' }, { pred: 'g', is: 'parent' }]);
    expect(relatedPred('g', added('e'), parentOf)).toEqual({ pred: 'e', is: 'child' });
    expect([relatedPred('e', added('x'), parentOf), relatedPred('e', { ...added(), remove: [was('p')] }, parentOf)]).toEqual([null, null]);
    expect(relatedPred('e', { ...added(), change: [{ link: was('p'), after: { type: 'ss', lag: 0 } }] }, parentOf)).toEqual({ pred: 'p', is: 'parent' });
    // Des parents en boucle, venus d'un échange, n'arrêtent pas la lecture.
    expect(relatedPred('a', added('x'), new Map([['a', 'b'], ['b', 'a']]))).toBeNull();
  });
  it('une boucle par un parent se lit sur les liens seuls ; une tâche annulée ne compte pas, un lien déjà en boucle non plus', () => {
    // c est dans p ; p attend a : a ne peut pas attendre c.
    const parentOf = new Map([['a', null], ['p', null], ['c', 'p']]);
    const links = [{ id: '1', pred: 'a', succ: 'p' }];
    const all = new Set(['a', 'p', 'c']);
    expect(loopingByParent('a', added('c'), links, parentOf, all)).toBe('c');
    expect(loopingByParent('a', added('c'), links, parentOf, new Set(['a', 'p']))).toBeNull();
    expect(loopingByParent('a', added('c'), [], parentOf, all)).toBeNull();
    // b attend p, donc c : c ne peut pas attendre b. Retiré par la même saisie, le lien ne compte plus.
    const waits = [{ id: '2', pred: 'p', succ: 'b' }];
    expect(loopingByParent('c', added('b'), waits, parentOf, new Set([...all, 'b']))).toBe('b');
    expect(loopingByParent('b', { ...added('c'), remove: [was('p', { id: '2' })] }, waits, parentOf, new Set([...all, 'b']))).toBeNull();
    // a → p « fin → fin » ne vaut que pour p ; en « fin → début », il vaut pour c, que a attend.
    const kept = [{ id: '3', pred: 'a', succ: 'p', type: 'ff' as const }, { id: '4', pred: 'c', succ: 'a' }];
    const change = (type: 'fs' | 'ss') => ({ ...added(), change: [{ link: was('a', { id: '3', type: 'ff' }), after: { type, lag: 0 } }] });
    expect(loopingByParent('p', change('fs'), kept, parentOf, all)).toBe('a');
    const already = [{ ...kept[0]!, type: 'fs' as const }, kept[1]!];
    expect(loopingByParent('p', { ...added(), change: [{ link: was('a', { id: '3' }), after: { type: 'ss', lag: 0 } }] }, already, parentOf, all)).toBeNull();
  });
  it('plusieurs liens remis d’un coup : les gestes plus anciens suivent leurs nouveaux identifiants', () => {
    const older = { kind: 'shift' as const, steps: [], links: ['l1', 'l2'].map((linkId) => ({ kind: 'link-created' as const, linkId, pair: { projectId: 'p', pred: 'a', succ: linkId } })) };
    const h: PlanHistory = { past: [{ undo: older, text: 'avant' }, { undo: { kind: 'shift', steps: [] }, text: 'retirés' }], future: [] };
    const after = afterRevert(h, 'undo', { ok: true, report: null, inverse: null, relinked: { from: 'l1', to: 'n1' }, relinks: [{ from: 'l2', to: 'n2' }] });
    expect((after.past[0]!.undo as typeof older).links.map((l) => l.linkId)).toEqual(['n1', 'n2']);
  });
});

const screen = await ganttScreen();
const { person, part } = screen;
Object.assign(globalThis, { addEventListener: () => undefined, removeEventListener: () => undefined });
const line = (n: number) => screen.doc.body.querySelector(`tr[data-plan-row="i${n}"]`)!;
const value = (n: number) => line(n).querySelectorAll('button').find((b) => (b.getAttribute('aria-label') ?? '').startsWith('Prédécesseurs'))!;
const field = () => screen.doc.body.querySelectorAll('input').find((i) => (i.getAttribute('aria-label') ?? '').startsWith('Prédécesseurs'));
const finishAll = async () => {
  await screen.calm();
  for (let i = 0; i < 20 && screen.waiting.length > 0; i += 1) await screen.finish();
};
const write = async (n: number, text: string) => {
  value(n).focus();
  await person.key('Enter');
  await screen.calm();
  await person.type(text);
  await person.key('Enter');
  await finishAll();
};
const undo = async () => {
  part('gantt-undo')!.focus();
  await person.key('Enter');
  await finishAll();
};
const linksOf = (n: number) =>
  screen.links.filter((l) => l.fromId === `i${n}`).map((l) => `${l.toId} ${l.dependencyType ?? 'fs'} ${l.lagDays ?? 0}`).sort();
const dates = (n: number) => {
  const f = screen.items.find((i) => i.id === `i${n}`)!.fields;
  return `${String(f.debut).slice(5)} ${String(f.echeance).slice(5)}`;
};
const sent = () => screen.written.map((w) => w.method);

describe('la case du tableau', () => {
  beforeEach(async () => {
    await screen.open(
      [
        ganttItem(1, 'Poncer', '2027-02-01', '2027-02-02'),
        ganttItem(2, 'Peindre', '2027-02-03', '2027-02-04'),
        ganttItem(3, 'Vernir', '2027-02-05', '2027-02-05'),
        ganttItem(4, 'Livrer', '2027-02-08', '2027-02-08'),
        ganttItem(5, 'Sans date', '', ''),
      ],
      [ganttLink(3, 1), ganttLink(3, 2, { dependencyType: 'ss', lagDays: 2 }), ganttLink(3, 5)],
    );
  });
  afterEach(() => screen.leave());

  it('lit les liens dans la forme tapée ; celui d’une tâche sans ligne se lit aussi', () => {
    expect(value(3).textContent).toBe('A-1;A-2DD+2 ; A-5 (sans dates)');
    expect(value(1).getAttribute('aria-label')).toContain('aucun');
  });

  it('retire, change et ajoute en un seul geste, repousse la suite, puis tout revient d’un seul « Annuler »', async () => {
    await write(3, '2FF+1;4FD+1');
    expect(sent().slice(0, 3)).toEqual(['links.delete', 'links.update', 'links.create']);
    expect(linksOf(3)).toEqual(['i2 ff 1', 'i4 fs 1', 'i5 fs 0']);
    // A-4 finit le 8, un jour d'attente : le 10.
    expect(dates(3)).toBe('02-10 02-10');
    expect(screen.said()).toContain('A-3 attend A-2FF+1 ; A-4FD+1.');
    expect(value(3).textContent).toBe('A-2FF+1;A-4FD+1 ; A-5 (sans dates)');
    await undo();
    expect([linksOf(3), dates(3), part('gantt-undo')]).toEqual([['i1 fs 0', 'i2 ss 2', 'i5 fs 0'], '02-05 02-05', null]);
    // Et se rétablit d'un coup.
    part('gantt-redo')!.focus();
    await person.key('Enter');
    await finishAll();
    expect([linksOf(3), dates(3)]).toEqual([['i2 ff 1', 'i4 fs 1', 'i5 fs 0'], '02-10 02-10']);
  });

  it('vider la case retire les liens montrés et garde l’autre ; un lien seul garde la phrase des gestes', async () => {
    await write(3, '');
    expect(linksOf(3)).toEqual(['i5 fs 0']);
    expect(screen.said()).toContain('A-3 n’attend plus aucune tâche montrée ici. Reste aussi, sans être montré ici : A-5 (sans dates).');
    await undo();
    expect(linksOf(3)).toEqual(['i1 fs 0', 'i2 ss 2', 'i5 fs 0']);
    await write(2, '1');
    expect(screen.said()).toContain('Lien ajouté');
    expect(linksOf(2)).toEqual(['i1 fs 0']);
  });

  it('une faute ou une boucle garde la saisie, dit pourquoi et n’écrit rien ; Échap rend la case', async () => {
    await write(1, '4;99');
    expect([screen.written, screen.said()]).toEqual([[], expect.stringContaining(predsErrors.unknown('99', '99'))]);
    expect([field()!.getAttribute('aria-invalid'), (field() as unknown as { value: string }).value]).toEqual(['true', '4;99']);
    await person.type('4;3');
    await person.key('Enter');
    await finishAll();
    expect([screen.written, screen.said()]).toEqual([[], expect.stringContaining(predsErrors.loop('3', 'A-3', 'A-1'))]);
    await person.key('Escape');
    await screen.calm();
    expect([field(), linksOf(1)]).toEqual([undefined, []]);
  });

  it('une boucle qui passe par un parent est refusée aussi', async () => {
    // A-4, sous A-6, suit A-6, qui attend A-2 : A-2 ne peut pas attendre A-4.
    await screen.open(
      [ganttItem(2, 'Peindre', '2027-02-03', '2027-02-04'), ganttItem(6, 'Fin de lot', '2027-02-08', '2027-02-08'), ganttItem(4, 'Livrer', '2027-02-08', '2027-02-08', { parentId: 'i6' })],
      [ganttLink(6, 2)],
    );
    await write(2, '4');
    expect([screen.written, screen.said()]).toEqual([[], expect.stringContaining(predsErrors.loopByParent('4', 'A-4', 'A-2'))]);
    expect(field()!.getAttribute('aria-invalid')).toBe('true');
  });

  it('la même boucle est refusée quand la tâche attendue et son parent n’ont pas de dates', async () => {
    await screen.open([ganttItem(2, 'Peindre', '2027-02-03', '2027-02-04'), ganttItem(6, 'Fin de lot', '', ''), ganttItem(4, 'Livrer', '', '', { parentId: 'i6' })], [ganttLink(6, 2)]);
    await write(2, '4');
    expect([screen.written, screen.said()]).toEqual([[], expect.stringContaining(predsErrors.loopByParent('4', 'A-4', 'A-2'))]);
  });

  it('une tâche n’attend ni son parent, ni un de ses sous-éléments ; un tel lien d’avant se garde et se retire', async () => {
    const items = [ganttItem(2, 'Peindre', '2027-02-03', '2027-02-04'), ganttItem(6, 'Fin de lot', '2027-02-08', '2027-02-08'), ganttItem(4, 'Livrer', '2027-02-08', '2027-02-08', { parentId: 'i6' })];
    await screen.open(items);
    await write(4, '6');
    expect([screen.written, screen.said(), linksOf(4)]).toEqual([[], expect.stringContaining('« 6 » : A-4 est dans A-6. Une tâche ne peut pas attendre celle qui la contient.'), []]);
    await person.key('Escape');
    await write(6, '2;4');
    expect([screen.written, screen.said()]).toEqual([[], expect.stringContaining('« 4 » : A-4 est dans A-6. Une tâche ne peut pas attendre ce qu’elle contient.')]);
    // Un ancien projet peut porter ce lien : il n'empêche pas d'en ajouter un autre, et s'en va si on l'efface.
    await screen.open(items, [ganttLink(4, 6)]);
    expect(value(4).textContent).toBe('A-6');
    await write(4, '6;2');
    expect(linksOf(4)).toEqual(['i2 fs 0', 'i6 fs 0']);
    await write(4, '2');
    expect(linksOf(4)).toEqual(['i2 fs 0']);
  });

  it('Entrée relance une saisie refusée : la raison a pu disparaître ; la sortie du champ ne la redit pas', async () => {
    await write(1, '3');
    expect(screen.said()).toContain(predsErrors.loop('3', 'A-3', 'A-1'));
    // Le lien de A-3 vers A-1 est retiré ailleurs.
    screen.links = screen.links.filter((l) => l.id !== 'l3-1');
    await screen.draw();
    expect(field()!.getAttribute('aria-invalid')).toBe('true');
    await person.key('Enter');
    await finishAll();
    expect([linksOf(1), field()]).toEqual([['i3 fs 0'], undefined]);
  });

  it('un lien refusé par le service en cours de route : la ligne le dit', async () => {
    value(3).focus();
    await person.key('Enter');
    await screen.calm();
    await person.type('1;2DD+2;4');
    await person.key('Enter');
    await screen.calm();
    // Pendant l'écriture, le champ se lit seulement.
    expect([field()!.getAttribute('aria-busy'), (field() as unknown as { value: string }).value]).toEqual(['true', '1;2DD+2;4']);
    await screen.finish('Dépendance circulaire.');
    await finishAll();
    expect([linksOf(3), sent()]).toEqual([['i1 fs 0', 'i2 ss 2', 'i5 fs 0'], ['links.create']]);
    expect(screen.said()).toContain('Dépendance circulaire.');
    expect(part('gantt-undo')).toBeNull();
    // La saisie est encore là, avec la raison ; Entrée la renvoie.
    expect([field()!.getAttribute('aria-invalid'), field()!.getAttribute('aria-busy'), (field() as unknown as { value: string }).value]).toEqual(['true', null, '1;2DD+2;4']);
    expect(field()!.getAttribute('title')).toContain('Dépendance circulaire.');
    await person.key('Enter');
    await finishAll();
    expect([linksOf(3), field(), screen.here()]).toEqual([['i1 fs 0', 'i2 ss 2', 'i4 fs 0', 'i5 fs 0'], undefined, expect.stringContaining('Prédécesseurs')]);
  });

  it('la tâche attendue finit à midi (D-1368) : la suivante commence l’après-midi, et « Annuler » rend ses jours entiers', async () => {
    await screen.leave();
    await screen.open([ganttItem(1, 'Poncer', '2027-02-01', '2027-02-02', { endHalf: true }), ganttItem(2, 'Peindre', '2027-02-01', '2027-02-02')]);
    await write(2, '1');
    const marks = () => screen.items.filter((i) => i.id === 'i2').map((i) => [i.startHalf, i.endHalf]);
    expect([dates(2), marks()]).toEqual(['02-02 02-04', [[true, true]]]);
    await undo();
    expect([dates(2), marks(), linksOf(2)]).toEqual(['02-01 02-02', [[undefined, undefined]], []]);
  });

  it('plus de 200 tâches repoussées (D-1366) : la saisie se confirme d’abord ; refusée, elle reste dans la case', async () => {
    await screen.leave();
    const many = Array.from({ length: 202 }, (_, i) => ganttItem(i + 1, `Tâche ${i + 1}`, '2027-02-01', '2027-02-01'));
    await screen.open(many, many.slice(2).map((_, i) => ganttLink(i + 3, 2)));
    question.answer = false;
    await write(2, '1');
    expect([question.asked, screen.written, field()!.getAttribute('title')]).toEqual([['Déplacer 201 tâches ?'], [], expect.stringContaining('Rien n’a changé.')]);
    question.answer = true;
    await person.key('Enter');
    await screen.calm();
    expect([question.asked.length, sent()]).toEqual([2, ['links.create']]);
  });

  it('un collègue ajoute un lien pendant la question : la saisie d’avant ne le retire pas', async () => {
    await screen.leave();
    const many = Array.from({ length: 202 }, (_, i) => ganttItem(i + 1, `Tâche ${i + 1}`, '2027-02-01', '2027-02-01'));
    await screen.open(many, many.slice(2).map((_, i) => ganttLink(i + 3, 2)));
    question.meanwhile = async () => {
      screen.links = [...screen.links, ganttLink(2, 1, { dependencyType: 'ss' })];
      await screen.draw();
    };
    await write(2, '1');
    question.meanwhile = null;
    expect([screen.written, linksOf(2), screen.said()]).toEqual([[], ['i1 ss 0'], expect.stringContaining('les prédécesseurs ont été changés depuis')]);
    await person.key('Enter');
    await screen.calm();
    expect([field(), screen.written]).toEqual([undefined, []]);
  });

  it('Échap pendant l’écriture ferme le champ : un refus qui arrive ensuite ne le rouvre pas', async () => {
    value(3).focus();
    await person.key('Enter');
    await screen.calm();
    await person.type('1;2DD+2;4');
    await person.key('Enter');
    await screen.calm();
    await person.key('Escape');
    await screen.calm();
    expect(field()).toBeUndefined();
    await screen.finish('Dépendance circulaire.');
    await finishAll();
    expect([field(), screen.said()]).toEqual([undefined, expect.stringContaining('Dépendance circulaire.')]);
  });
});
