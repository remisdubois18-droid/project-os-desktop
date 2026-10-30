/**
 * TL1B, étape 1 (D-66, D-69 ; UC-08, UC-10, UC-11, UC-15, UC-20, UC-21, UC-29) — des cartes datées d'un Tableau libre,
 * rappelées à part dans « Cartes du tableau », ne changent AUCUN relevé du projet à étapes : cockpit, rappels du projet,
 * portefeuille, liste des projets, références de planning et dépendances sont identiques octet pour octet. Le calcul neuf
 * lit des cartes et n'écrit rien : l'essai le prouve sur l'API réelle (base temporaire).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { snapshotItems } from '../../src/core/domain/baselines';
import { dependencyEnd } from '../../src/core/portfolio/dependencies';
import { boardCardItems, computeBoardCardReminders } from '../../src/core/reminders/board-cards';
import { computeReminders } from '../../src/core/reminders/compute';
import { reminderText } from '../../src/main/desktop-reminders';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const TODAY = '2026-10-30';

async function readings(app: BackendApp, projectId: string) {
  const { project } = await app.call('projects.get', { id: projectId });
  const def = (await app.call('methods.get', { key: project.methodKey, version: project.methodVersion })).definition;
  const items = await app.call('items.list', { projectId });
  const reminders = computeReminders([{ id: project.id, name: 'P', definition: def, items }], TODAY);
  const row = (await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === projectId)!;
  const { lastActivity: _a, ...portfolio } = row as unknown as Record<string, unknown>;
  const listed = (await app.call('projects.list')).find((x) => x.id === projectId)!;
  const { rev: _r, updatedAt: _u, updatedBy: _ub, ...list } = listed as unknown as Record<string, unknown>;
  const cockpit = computeCockpit(def, items, TODAY);
  return JSON.parse(
    JSON.stringify({
      cockpit: { overdue: cockpit.overdue.length, blocked: cockpit.blocked, nextAction: cockpit.nextAction, rest: { ...cockpit, overdue: undefined } },
      reminders: { counts: reminders.counts, total: reminders.total, text: reminderText(reminders.counts) },
      portfolio,
      list,
      snapshot: snapshotItems(def, items),
      ends: items.map((i) => dependencyEnd(i, def, project)),
    }),
  );
}

describe('D-69 : les rappels des cartes ne touchent à rien du projet à étapes', () => {
  it('relevés identiques avant et après des cartes datées (en retard, du jour, proches, lointaines, cochée, supprimée puis restaurée, sans date)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const s = await app.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple' });
    for (const [title, echeance] of [['En retard', '2026-10-01'], ['Du jour', '2026-10-30'], ['Dans 2 jours', '2026-11-01'], ['Dans 30 jours', '2026-11-29']] as const) {
      await app.call('items.create', { projectId: s.id, typeKey: 'action', title, fields: { echeance } });
    }
    const before = await readings(app, s.id);
    expect(before.reminders.total).toBeGreaterThan(0); // contrôle positif : le projet à étapes compte ses échéances

    const t = await app.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board' });
    const dates: Record<string, string | null> = { passee: '2026-10-01', jour: '2026-10-30', proche: '2026-11-01', loin: '2026-11-29', cochee: '2026-09-15', supprimee: '2026-10-02', sans: null };
    const ids: Record<string, string> = {};
    for (const [k, d] of Object.entries(dates)) ids[k] = (await app.call('items.create', { projectId: t.id, typeKey: 'carte', title: `Carte ${k}`, fields: d ? { echeance: d } : {} })).id;
    await app.call('board.setDone', { itemId: ids.cochee!, done: true });
    const gone = await app.call('items.delete', { id: ids.supprimee!, rev: (await app.call('items.get', { id: ids.supprimee! }))!.rev });
    await app.call('items.restore', { id: gone.id, rev: gone.rev });

    const after = await readings(app, s.id);
    expect(after).toEqual(before);

    // Le Tableau libre : aucun calcul du projet ne compte ses cartes ; « Cartes du tableau » les compte à part.
    const tb = await readings(app, t.id);
    expect(tb.cockpit.overdue).toBe(0);
    expect(tb.reminders.total).toBe(0);
    expect(tb.reminders.text).toBeNull();
    const { project } = await app.call('projects.get', { id: t.id });
    const def = (await app.call('methods.get', { key: project.methodKey, version: project.methodVersion })).definition;
    const cards = await app.call('items.list', { projectId: t.id });
    const done = new Set((await app.call('board.getDone', { projectId: t.id })).done.map((r) => r.itemId));
    const mine = computeBoardCardReminders([{ id: t.id, name: 'Tableau', definition: def, items: cards, doneIds: done }], TODAY, 3);
    expect(mine.counts).toEqual({ overdue: 2, soon: 2 }); // passée et supprimée-restaurée ; du jour et proche ; ni loin, ni cochée, ni sans date
    expect(boardCardItems(def, cards).length).toBe(6); // toutes les cartes datées, cochée comprise (la marque est lue ensuite)

    // Les relevés ci-dessus sont refaits après le calcul : lire ne change rien.
    expect(await readings(app, s.id)).toEqual(before);
    expect(await readings(app, t.id)).toEqual(tb);
  }, 60_000);

  it('garde d’usage : trois lecteurs lisent déjà « date » d’un type sans étapes (effet de TL1, jamais de TL1B) et cela ne change pas', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const t = await app.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board' });
    await app.call('items.create', { projectId: t.id, typeKey: 'carte', title: 'Datée', fields: { echeance: '2026-10-01' } });
    const { project } = await app.call('projects.get', { id: t.id });
    const def = (await app.call('methods.get', { key: project.methodKey, version: project.methodVersion })).definition;
    const items = await app.call('items.list', { projectId: t.id });
    expect(snapshotItems(def, items)[0]!.due).toBe('2026-10-01');
    expect(dependencyEnd(items[0]!, def, project).due).toBe('2026-10-01');
    // Les calculs qui ne lisent pas « date » d'un type sans condition de trait : rien.
    expect(computeCockpit(def, items, TODAY).overdue.length).toBe(0);
    expect(computeReminders([{ id: t.id, name: 'T', definition: def, items }], TODAY).total).toBe(0);
  }, 60_000);
});
