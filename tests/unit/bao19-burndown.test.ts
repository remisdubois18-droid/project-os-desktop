/**
 * BAO-19, étape 3 — burndown d'un sprint, calcul pur : jours de travail du début à la fin ; points restants à la fin de chaque jour
 * d'après le dernier changement d'état survenu ce jour-là ou avant (transition, migration, retour arrière, suppression,
 * restauration, état de création) ; ligne idéale du total à zéro ; date du jour en paramètre, jours futurs `null`.
 * Périmètre : éléments et points ACTUELS du sprint (question 1, proposition (a)).
 */
import { describe, expect, it } from 'vitest';
import { resolveAgileConfig } from '../../src/core/agile/config';
import { computeBurndown, type BurndownEvent } from '../../src/core/agile/burndown';
import { agileMethod, item } from '../fixtures/bao19/method';

const def = agileMethod();
const config = resolveAgileConfig(def).config!;
// Lundi 5 janvier 2026 → vendredi 16 janvier 2026.
const sprint = item('sprint', 'en_cours', { debut: '2026-01-05', fin: '2026-01-16' });
const story = (state: string, points: number | undefined, title?: string) =>
  item('histoire', state, { ...(points === undefined ? {} : { estimation: points }), sprint: sprint.id }, title);
const weekdays = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return d !== 0 && d !== 6;
};

let seq = 0;
/** Événement à midi, heure locale (jamais à cheval sur minuit). */
const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).toISOString();
const created = (id: string, day: string, state: string): BurndownEvent => ({ seq: ++seq, at: at(day), entityId: id, action: 'created', changes: [], data: { state } });
const moved = (id: string, day: string, before: string, after: string, action = 'transitioned', hour = 12): BurndownEvent => ({
  seq: ++seq, at: at(day, hour), entityId: id, action, changes: [{ field: 'state', before, after }], data: {},
});
const plain = (id: string, day: string, action: 'deleted' | 'restored'): BurndownEvent => ({ seq: ++seq, at: at(day), entityId: id, action, changes: [], data: {} });

const run = (items: ReturnType<typeof story>[], events: BurndownEvent[], today = '2026-01-16', isWorkday: ((iso: string) => boolean) | null = weekdays) =>
  computeBurndown({ def, config, sprint, items: [sprint, ...items], events, today, isWorkday });
const remaining = (r: ReturnType<typeof run>) => r.days.map((d) => d.remaining);

describe('burndown d’un sprint', () => {
  it('jours de travail du début à la fin ; ligne idéale du total à zéro', () => {
    const a = story('en_cours', 6);
    const r = run([a], []);
    expect(r.status).toBe('ok');
    expect(r.days.map((d) => d.date)).toEqual(['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-12', '2026-01-13', '2026-01-14', '2026-01-15', '2026-01-16']);
    expect(r.total).toBe(6);
    expect(r.days[0]!.ideal).toBe(6);
    expect(r.days[9]!.ideal).toBe(0);
    expect(r.days[3]!.ideal).toBeCloseTo(4, 5);
    expect(r.calendar).toBe('workdays');
  });

  it('élément fait pendant le sprint, puis rouvert puis refait', () => {
    const a = story('terminee', 5);
    const b = story('en_cours', 3);
    const events = [
      created(a.id, '2026-01-02', 'a_affiner'), created(b.id, '2026-01-02', 'a_affiner'),
      moved(a.id, '2026-01-07', 'en_cours', 'terminee'),
      moved(a.id, '2026-01-09', 'terminee', 'a_affiner'),
      moved(a.id, '2026-01-13', 'a_affiner', 'terminee'),
    ];
    expect(remaining(run([a, b], events))).toEqual([8, 8, 3, 3, 8, 8, 3, 3, 3, 3]);
  });

  it('élément fait avant le début du sprint : jamais restant', () => {
    const a = story('terminee', 5);
    const b = story('prete', 2);
    const r = run([a, b], [created(a.id, '2025-12-20', 'a_affiner'), moved(a.id, '2025-12-30', 'en_cours', 'terminee')]);
    expect(remaining(r)).toEqual(Array(10).fill(2));
    expect(r.total).toBe(7);
  });

  it('jour non travaillé : un changement du samedi compte le lundi suivant', () => {
    const a = story('terminee', 4);
    const r = run([a], [moved(a.id, '2026-01-10', 'en_cours', 'terminee')]);
    expect(r.days.map((d) => d.date)).not.toContain('2026-01-10');
    expect(remaining(r)).toEqual([4, 4, 4, 4, 4, 0, 0, 0, 0, 0]);
  });

  it('calendrier non lu : jours calendaires', () => {
    const r = run([story('prete', 1)], [], '2026-01-16', null);
    expect(r.calendar).toBe('calendar');
    expect(r.days).toHaveLength(12);
  });

  it('date du jour en paramètre : les jours futurs valent null (jamais 0)', () => {
    const a = story('terminee', 5);
    const r = run([a], [moved(a.id, '2026-01-06', 'en_cours', 'terminee')], '2026-01-07');
    expect(remaining(r)).toEqual([5, 0, 0, null, null, null, null, null, null, null]);
    expect(r.days[9]!.ideal).toBe(0);
  });

  it('migration de méthode et retour arrière : l’état qu’ils écrivent compte', () => {
    const a = story('en_cours', 5);
    const events = [moved(a.id, '2026-01-08', 'ancien_fait', 'en_cours', 'migrated'), moved(a.id, '2026-01-12', 'en_cours', 'terminee', 'migrated'), moved(a.id, '2026-01-14', 'terminee', 'en_cours', 'migration_reverted')];
    // Avant la migration du 8, l'état était « ancien_fait », clé que la définition actuelle ne connaît plus : comptée restante, dite inconnue.
    const r = run([a], events);
    expect(remaining(r)).toEqual([5, 5, 5, 5, 5, 0, 0, 5, 5, 5]);
    expect(r.unknownStates).toEqual(['ancien_fait']);
  });

  it('suppression puis restauration : hors du restant pendant la suppression', () => {
    const a = story('prete', 3);
    const b = story('prete', 2);
    const r = run([a, b], [plain(a.id, '2026-01-06', 'deleted'), plain(a.id, '2026-01-08', 'restored')]);
    expect(remaining(r)).toEqual([5, 2, 2, 5, 5, 5, 5, 5, 5, 5]);
  });

  it('heure UTC convertie en jour local (jamais par découpe du texte)', () => {
    const a = story('terminee', 4);
    // 23 h 30 locale le mardi 6 : le jour local est le 6, quel que soit le fuseau du poste.
    const r = run([a], [moved(a.id, '2026-01-06', 'en_cours', 'terminee', 'transitioned', 23)]);
    expect(remaining(r).slice(0, 3)).toEqual([4, 0, 0]);
  });

  it('ordre des événements par seq, pas par ordre reçu', () => {
    const a = story('terminee', 4);
    const e0 = moved(a.id, '2026-01-06', 'prete', 'en_cours');
    const e1 = moved(a.id, '2026-01-06', 'en_cours', 'terminee');
    // Reçus du plus récent au plus ancien (ordre de `history.list`) : e1, de seq plus grand, est le dernier du jour.
    const r = run([a], [e1, e0]);
    expect(remaining(r).slice(0, 2)).toEqual([4, 0]);
  });

  // Relance 1 : une opération reçue d'un autre poste garde son heure d'origine sous un `seq` local plus grand.
  it('événement reçu tard : ordre des dates, puis seq (le poste B, hors ligne, termine le jour 3 et se synchronise le jour 5)', () => {
    const a = story('terminee', 5);
    const b = story('prete', 2);
    const c0 = created(a.id, '2026-01-02', 'en_cours');
    const fromA = moved(a.id, '2026-01-08', 'en_cours', 'terminee'); // A, jour 4 (jeudi 8), seq plus petit
    const fromB = moved(a.id, '2026-01-07', 'en_cours', 'terminee'); // B, jour 3 (mercredi 7), reçu le 9 : seq plus grand
    expect(fromB.seq).toBeGreaterThan(fromA.seq);
    expect(remaining(run([a, b], [fromB, fromA, c0]))).toEqual([7, 7, 2, 2, 2, 2, 2, 2, 2, 2]);
  });

  it('suppression reçue tard : l’ordre des dates compte, pas le seq', () => {
    const a = story('prete', 3);
    const b = story('prete', 2);
    const restored = plain(a.id, '2026-01-08', 'restored'); // seq plus petit
    const deleted = plain(a.id, '2026-01-06', 'deleted'); // reçu tard, seq plus grand
    expect(remaining(run([a, b], [restored, deleted]))).toEqual([5, 2, 2, 5, 5, 5, 5, 5, 5, 5]);
  });

  it('élément annulé aujourd’hui, éléments sans points et autres sprints hors périmètre', () => {
    const a = story('abandonnee', 8);
    const b = story('prete', undefined);
    const other = item('histoire', 'prete', { estimation: 13, sprint: 'autre' });
    const r = run([a, b, other], []);
    expect(r.total).toBe(0);
    expect(r.withoutPoints).toBe(1);
    expect(r.counted).toBe(0);
  });

  it('sprint sans dates, ou fin avant début : aucun jour, statut dit', () => {
    const noDates = item('sprint', 'en_cours', {});
    expect(computeBurndown({ def, config, sprint: noDates, items: [], events: [], today: '2026-01-16', isWorkday: null }).status).toBe('no-dates');
    const inverted = item('sprint', 'en_cours', { debut: '2026-01-16', fin: '2026-01-05' });
    expect(computeBurndown({ def, config, sprint: inverted, items: [], events: [], today: '2026-01-16', isWorkday: null })).toMatchObject({ status: 'invalid-dates', days: [] });
  });
});
