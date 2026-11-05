/**
 * CAL-d (D-132 (1), D-136 Q1, D-158) — `rule.claimFired` compte en jours de travail, et le **serveur** résout lui-même le calendrier : jamais celui de
 * l'écran. Horloge injectée, dates écrites en dur : lundi à vendredi, échéance le lundi 10 août 2026 (jeudi 6 → 3 jours de travail).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';
import { publishWithOwner, VIEW } from './t11-exec-montage';

const at = (day: string) => Date.parse(`${day}T12:00:00.000Z`);
const DUE = '2026-08-10';
const clock = { t: at('2026-08-05') };
const contexts = new Map<string, ModuleContext>();
let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m));
}

async function world(start = '2026-08-05', due = DUE, days = 3, owner?: string) {
  clock.t = at(start);
  env = testEnv();
  contexts.clear();
  const app: BackendApp = env.makeApp({ clock: () => new Date(clock.t), modules: withContexts() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishWithOwner(app, 'essai.libre');
  const project = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] });
  const item = (await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte', fields: { echeance: due, ...(owner ? { responsable: owner } : {}) } }))!;
  const st = await app.call('rule.create', { projectId: project.id, viewKey: VIEW, name: 'Bientôt', spec: { when: { kind: 'dueIn', days }, only: [], then: [{ kind: 'comment', text: 'À relancer' }] } as never, enabled: true });
  return { app, projectId: project.id, itemId: item.id, ruleId: st.rules[0]!.id };
}
type W = Awaited<ReturnType<typeof world>>;
const claim = (w: W, today: string, extra: Record<string, unknown> = {}, fireKey = `${DUE}:in3`) =>
  (w.app.call as (m: string, p: unknown) => Promise<unknown>)('rule.claimFired', { projectId: w.projectId, ruleId: w.ruleId, itemId: w.itemId, fireKey, today, ...extra });
const marks = (w: W) => w.app.requireSession().db.all<{ fire_key: string }>('SELECT fire_key FROM rule_fired');
const day = (iso: string) => {
  clock.t = at(iso);
};

describe('CAL-d : le serveur compte les jours de travail', () => {
  it('rule.claimFired le jeudi 6 pour le lundi 10, N = 3 : accepté ; le mercredi 5 : refusé, rien n’est marqué', async () => {
    const w = await world('2026-08-05');
    await expect(claim(w, '2026-08-05')).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(marks(w)).toEqual([]);
    day('2026-08-06');
    await expect(claim(w, '2026-08-06')).resolves.toMatchObject({ fireKey: `${DUE}:in3` });
    expect(marks(w)).toEqual([{ fire_key: `${DUE}:in3` }]);
  });

  it('l’équipe fermée du jeudi 6 au dimanche 9 est lue par le serveur : la règle agit le mardi 4 (compte 3), pas le lundi 3 (compte 4)', async () => {
    const w = await world('2026-08-03');
    await w.app.call('workcal.setTeam', { rhythm: null, closed: [{ from: '2026-08-06', to: '2026-08-09', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });
    await expect(claim(w, '2026-08-03')).rejects.toMatchObject({ code: 'IMMUTABLE' });
    day('2026-08-04');
    await expect(claim(w, '2026-08-04')).resolves.toMatchObject({ fireKey: `${DUE}:in3` });
  });

  it('application fermée du jeudi au dimanche, ouverte le lundi 10 (compte 1) : la règle agit', async () => {
    const w = await world('2026-08-10');
    await expect(claim(w, '2026-08-10')).resolves.toMatchObject({ fireKey: `${DUE}:in3` });
  });

  it('le calendrier de la personne nommée responsable sert, sinon celui de l’équipe', async () => {
    const w = await world('2026-08-04');
    const rev = (await w.app.call('items.get', { id: w.itemId })).rev;
    await w.app.call('items.update', { id: w.itemId, rev, fields: { responsable: 'Paul' } });
    await w.app.call('workcal.setPerson', { account: null, name: 'Paul', rhythms: [], off: [{ from: '2026-08-06', to: '2026-08-07', part: 'day' }], worked: [] });
    // Paul est absent le jeudi et le vendredi : le mardi 4 il lui reste mardi, mercredi et lundi (3) ; le lundi 3, 4.
    await expect(claim(w, '2026-08-04')).resolves.toMatchObject({ fireKey: `${DUE}:in3` });
  });

  it('un calendrier envoyé par l’écran est ignoré : le contrat le refuse en entier, rien n’est marqué', async () => {
    const w = await world('2026-08-05');
    const forged = { closed: [{ from: '2026-08-05', to: '2026-08-09', part: 'day' }], rhythm: null, weekdays: [1, 2, 3, 4, 5, 6, 7] };
    for (const extra of [{ calendar: forged }, { team: forged }, { workcal: forged }, { left: 1 }]) await expect(claim(w, '2026-08-05', extra), JSON.stringify(Object.keys(extra))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(marks(w)).toEqual([]);
    // Même chose, jugé par le serveur seul : le mercredi 5 reste à 4 jours de travail.
    await expect(claim(w, '2026-08-05')).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });

  it('après l’échéance (PD-2) : agit si la règle existait déjà avant l’échéance, jamais sur une règle créée après', async () => {
    const w = await world('2026-08-05');
    day('2026-08-12');
    await expect(claim(w, '2026-08-12')).resolves.toMatchObject({ fireKey: `${DUE}:in3` });
    const late = await w.app.call('rule.create', { projectId: w.projectId, viewKey: VIEW, name: 'Tard', spec: { when: { kind: 'dueIn', days: 2 }, only: [], then: [{ kind: 'comment', text: 'Tard' }] } as never, enabled: true });
    const lateId = [...late.rules].sort((a, b) => b.position - a.position)[0]!.id;
    await expect(claim(w, '2026-08-12', { ruleId: lateId }, `${DUE}:in2`)).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });

  it('au rejeu, la marque est prise telle quelle : le calendrier du poste qui rejoue ne la refuse pas', async () => {
    const w = await world('2026-08-06');
    await claim(w, '2026-08-06');
    const params = { projectId: w.projectId, ruleId: w.ruleId, itemId: w.itemId, fireKey: `${DUE}:in3`, today: '2026-08-06' };
    // Le poste qui rejoue compte 5 jours de travail (samedi et dimanche travaillés) : jugée, la marque serait refusée.
    await w.app.call('workcal.setTeam', { rhythm: null, closed: [], worked: [{ from: '2026-08-08', to: '2026-08-09', part: 'day' }], alsaceMoselle: false, holidaysOff: [] });
    w.app.requireSession().db.run('DELETE FROM rule_fired');
    const res = await contexts.get('sync')!.capture.replay({
      id: newId(),
      method: 'rule.claimFired',
      params,
      createdIds: [],
      accountId: null,
      accountName: '',
      at: new Date(clock.t).toISOString(),
      source: 'received',
      scopes: [{ kind: 'project', projectId: w.projectId }],
    } as never);
    expect(res).toMatchObject({ ok: true });
    expect(marks(w)).toEqual([{ fire_key: `${DUE}:in3` }]);
  });
});

describe('CAL-r : le serveur compte à travers un changement de rythme de la personne (Demande 21)', () => {
  // Paul : lundi à mercredi depuis le 2031-09-01, lundi à vendredi depuis le lundi 2032-01-05. Échéance le jeudi 2032-01-08, règle « dans 4 jours ».
  // Le mercredi 2031-12-31 : mercredi 31, (jeudi 1er férié, vendredi 2 non travaillé), puis lundi 5 à jeudi 8 = 5 jours de travail > 4 : la règle
  // n'agit pas (l'ancien calcul, au rythme lundi-mercredi du jour du tour, comptait 4 et agissait trop tôt). Le lundi 5 janvier : 4 jours → elle agit.
  const monTo = (n: number) => ({ weeks: [Array.from({ length: n }, (_, i) => ({ day: i + 1, part: 'day' as const }))], anchor: null });
  const DUE2 = '2032-01-08';
  async function paul(start: string) {
    const w = await world(start, DUE2, 4, 'Paul');
    await w.app.call('workcal.setPerson', { account: null, name: 'Paul', off: [], worked: [], rhythms: [{ from: '2031-09-01', rhythm: monTo(3) }, { from: '2032-01-05', rhythm: monTo(5) }] });
    return w;
  }
  it('le mercredi 2031-12-31 le serveur refuse (5 jours de travail), le lundi 2032-01-05 il accepte (4) ; rien n’est marqué avant', async () => {
    const w = await paul('2031-12-31');
    await expect(claim(w, '2031-12-31', {}, `${DUE2}:in4`)).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(marks(w)).toEqual([]);
    day('2032-01-05');
    await expect(claim(w, '2032-01-05', {}, `${DUE2}:in4`)).resolves.toMatchObject({ fireKey: `${DUE2}:in4` });
    expect(marks(w)).toEqual([{ fire_key: `${DUE2}:in4` }]);
  });
  it('avant la première période, le rythme de l’équipe (lundi à jeudi) : le vendredi 2031-08-08 n’est pas travaillé pour Paul non plus', async () => {
    const w = await world('2031-08-07', '2031-08-11', 2, 'Paul');
    await w.app.call('workcal.setTeam', { rhythm: monTo(4), closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
    await w.app.call('workcal.setPerson', { account: null, name: 'Paul', off: [], worked: [], rhythms: [{ from: '2031-09-01', rhythm: monTo(5) }] });
    // Jeudi 7 → lundi 11 : jeudi 7, (vendredi 8 non travaillé), lundi 11 = 2 jours ; en lundi-vendredi (dernière période) ce serait 3.
    await expect(claim(w, '2031-08-07', {}, '2031-08-11:in2')).resolves.toMatchObject({ fireKey: '2031-08-11:in2' });
  });
});

describe('CAL-d : le tour de l’écran (PD-4) — jours de travail illisibles', () => {
  it('« dans N jours » n’agit pas et le dit ; « aujourd’hui » agit quand même ; les jours lus par le crochet (compte décidé) servent au choix des cartes', async () => {
    const m = await import('./t12-echeances-montage');
    const w = await m.setup(2);
    try {
      const [soon, today] = w.items.map((i) => i.id) as [string, string];
      await m.setDue(w.app, soon, '2026-03-11');
      await m.setDue(w.app, today, m.TODAY);
      await m.addRule(w.app, w.projectId, 'Bientôt', m.dueRule({ kind: 'dueIn', days: 3 }, [{ kind: 'comment', text: 'Bientôt' }]));
      await m.addRule(w.app, w.projectId, 'Du jour', m.dueRule({ kind: 'dueToday' }, [{ kind: 'comment', text: 'Du jour' }]));
      const base = (w.app.call as (m: string, p: unknown) => Promise<unknown>).bind(w.app);
      const calls: string[] = [];
      const blind = async (method: string, params: unknown) => {
        calls.push(method);
        if (method === 'workcal.get') throw new Error('illisible depuis ce poste');
        return base(method, params);
      };
      const res = await m.tour(w, { call: blind });
      expect(res.lines).toContain('Les règles « dans N jours » n’ont pas agi : les jours de travail ne se lisent pas depuis ce poste.');
      expect((await w.app.call('comment.list', { itemId: soon })).comments).toEqual([]);
      expect((await w.app.call('comment.list', { itemId: today })).comments.map((c) => c.text)).toEqual(['Du jour']);
      // Droit de lecture refusé (le droit est lu avant) : même effet, sans appel.
      const w2calls: string[] = [];
      const res2 = await m.tour(w, { ok: (name) => name !== 'workcal.get', call: async (method, params) => (w2calls.push(method), base(method, params)) });
      expect(res2.lines).toContain('Les règles « dans N jours » n’ont pas agi : les jours de travail ne se lisent pas depuis ce poste.');
      expect(w2calls).not.toContain('workcal.get');
    } finally {
      w.env.cleanup();
    }
  }, 300_000);
});
