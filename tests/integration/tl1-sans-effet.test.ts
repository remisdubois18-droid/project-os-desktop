/**
 * TL1, étape 1 — le point qui justifie D-66 : l'échéance, le début et le responsable d'une carte du « Tableau libre » 1.2.0
 * ne changent aucun nombre, aucun retard, aucun bloqué, aucune prochaine action, aucune alerte du tableau de bord, aucun
 * rappel, aucun compte de la liste des projets ni du portefeuille. Seul l'encart « Cartes » montre les dates (affichage
 * seul : l'essai compare l'ensemble des cartes listées et leur total, pas l'ordre ni le texte). Garde d'usage au point :
 * si un lecteur lit un jour le rôle « date » d'un type sans flux, cet essai devient rouge et renvoie à la fiche TL1.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeCockpit, viewCardEntries } from '../../src/core/domain/cockpit';
import { computeReminders } from '../../src/core/reminders/compute';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const TODAY = '2026-10-30';
const DATES: Record<string, Record<string, string>> = {
  passee: { echeance: '2026-10-01', debut: '2026-09-20', responsable: 'Camille' },
  jour: { echeance: '2026-10-30' },
  proche: { echeance: '2026-11-01', responsable: 'Alex' },
  loin: { echeance: '2026-11-29', debut: '2026-11-10' },
  sans: {},
  cochee: { echeance: '2026-09-15', responsable: 'Camille' },
};

async function board(app: BackendApp, name: string, withDates: boolean) {
  const p = await app.call('projects.create', { name, methodKey: 'builtin.board' });
  const cards: Record<string, string> = {};
  for (const k of Object.keys(DATES)) cards[k] = (await app.call('items.create', { projectId: p.id, typeKey: 'carte', title: `Carte ${k}`, fields: withDates ? DATES[k] : {} })).id;
  await app.call('board.setDone', { itemId: cards.cochee!, done: true });
  return { p, cards };
}

/** Tout ce que le projet fait compter, sans noms ni identifiants ni heures. */
async function readings(app: BackendApp, projectId: string) {
  const { project } = await app.call('projects.get', { id: projectId });
  const def = (await app.call('methods.get', { key: project.methodKey, version: project.methodVersion })).definition;
  const items = await app.call('items.list', { projectId });
  const cockpit = computeCockpit(def, items, TODAY);
  const cards = viewCardEntries(def, ['carte'], items, { limit: 100 });
  const reminders = computeReminders([{ id: project.id, name: 'P', definition: def, items }], TODAY);
  const row = (await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === projectId)!;
  const listed = (await app.call('projects.list')).find((x) => x.id === projectId)!;
  const { lastActivity: _a, projectId: _i, name: _n, ...portfolio } = row as unknown as Record<string, unknown>;
  const { id: _id, name: _nm, rev: _r, createdAt: _c, updatedAt: _u, updatedBy: _ub, createdBy: _cb, ...list } = listed as unknown as Record<string, unknown>;
  // ERG-11 (audit du 21/12) : `nextActionOnTime` porte aussi le nom du responsable ; seul son choix (identifiant) est comparé.
  // D-513 : `openActions` et `upcoming` (« À venir ») : leur nombre est comparé, pas les dates affichées.
  const { overdue, upcoming, blocked, openActions, nextAction: next, nextActionOnTime: onTime, alerts, ...rest } = cockpit as unknown as Record<string, unknown>;
  // Constat TL1 : l'encart « Prochaine action » écrit le nom du responsable de la carte (affichage seul). Le choix de la
  // carte, sa date et son état sont comparés ; le nom du responsable est relevé à part.
  const { assignee: nextAssignee, ...nextAction } = (next ?? {}) as Record<string, unknown>;
  return {
    cockpit: JSON.parse(JSON.stringify({ overdue: (overdue as unknown[]).length, upcoming: (upcoming as unknown[]).length, open: (openActions as unknown[]).length, blocked, nextAction, onTimeId: (onTime as { id?: string } | null)?.id ?? null, alerts, rest }).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'ID')),
    nextAssignee,
    lateIds: computeCockpit(def, items, TODAY).overdue.length, // même règle que `overdueIds` du renderer (qui n'en retient que les identifiants) ; pas d'import d'un fichier .tsx dans le projet node
    cardsListed: { total: cards.total, count: cards.entries.length },
    reminders: { total: reminders.total, counts: reminders.counts },
    portfolio: JSON.parse(JSON.stringify(portfolio)),
    list: JSON.parse(JSON.stringify(list)),
  };
}

describe('D-66 : les dates des cartes du Tableau libre ne comptent pour rien', () => {
  it('avant la saisie, après la saisie, et sur le jumeau sans aucune date : mêmes valeurs', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const a = await board(app, 'Avec dates', false);
    const twin = await board(app, 'Jumeau', false);
    const before = await readings(app, a.p.id);
    for (const [k, fields] of Object.entries(DATES)) {
      if (Object.keys(fields).length === 0) continue;
      const it = (await app.call('items.get', { id: a.cards[k]! }))!;
      await app.call('items.update', { id: it.id, rev: it.rev, fields });
    }
    const after = await readings(app, a.p.id);
    const jumeau = await readings(app, twin.p.id);
    expect(after.cockpit.overdue).toBe(0);
    expect(after.lateIds).toBe(0);
    expect(after.reminders.total).toBe(0);
    expect(after.cardsListed.total).toBe(6); // la carte cochée « Terminé » n'est pas retirée de l'encart : repère du tableau seulement
    const { nextAssignee: shown, ...afterCounted } = after;
    const { nextAssignee: _b, ...beforeCounted } = before;
    const { nextAssignee: _t, ...twinCounted } = jumeau;
    expect(afterCounted).toEqual(beforeCounted);
    expect(afterCounted).toEqual(twinCounted);
    expect(shown).toBe('Camille'); // affichage seul, dit au guide et aux limites
  });

  it('un projet à étapes (Méthode simple) donne les mêmes relevés avant et après la création d’un tableau 1.2.0 daté', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const s = await app.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: s.id, typeKey: 'action', title: 'Action en retard', fields: { echeance: '2026-10-01' } });
    await app.call('items.create', { projectId: s.id, typeKey: 'action', title: 'Action proche', fields: { echeance: '2026-11-01' } });
    const before = await readings(app, s.id);
    expect(before.cockpit.overdue).toBeGreaterThan(0); // contrôle positif : la Méthode simple, elle, compte l'échéance
    await board(app, 'Tableau daté', true);
    const after = await readings(app, s.id);
    expect(after).toEqual(before);
  });
});
