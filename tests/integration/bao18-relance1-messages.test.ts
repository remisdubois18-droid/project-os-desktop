/**
 * BAO-18, relance 1 — les refus de `automation.beginRun` (`sourceKind: 'due'`) montrés pour une **action à statuts** disent « action », pas « carte »
 * (une carte sans statuts garde les phrases de T11b, prouvées par les essais T11). Le refus d'un type absent ne parle plus de « carte à statuts ». Dates fixes.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const projectId = (await app.call('projects.create', { name: 'Actions', methodKey: 'builtin.blank' })).id;
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relevé mensuel', fields: { echeance: '2026-03-10' } });
  const series = (await app.call('automation.setDueRepeat', { projectId, itemId: action.id, rule: RULE })).dueRepeats[0]!.series;
  const it0 = await app.call('items.get', { id: action.id });
  await app.call('items.transition', { id: action.id, rev: it0.rev, to: 'fait' });
  return { app, projectId, actionId: action.id, series };
}
const begin = (app: BackendApp, projectId: string, series: string, cardId: string, occurrenceOn = '2026-03-10') =>
  app.call('automation.beginRun', { projectId, sourceKind: 'due', sourceId: series, cardId, occurrenceOn, today: '2026-03-10', station: 'poste-A' });

describe('BAO-18 relance 1 : les refus disent « action » pour une action à statuts', () => {
  it('échéance changée', async () => {
    const { app, projectId, actionId, series } = await setup();
    await expect(begin(app, projectId, series, actionId, '2026-03-11')).rejects.toMatchObject({ code: 'CONFLICT', message: 'L’échéance de l’action a changé : rien n’a avancé.' });
  });

  it('action qui ne porte plus la répétition', async () => {
    const { app, projectId, actionId, series } = await setup();
    const other = await app.call('items.create', { projectId, typeKey: 'action', title: 'Autre', fields: { echeance: '2026-03-10' } });
    await expect(begin(app, projectId, series, other.id)).rejects.toMatchObject({ code: 'CONFLICT', message: 'Cette action ne porte plus la répétition : rien n’a avancé.' });
    expect(actionId).not.toBe(other.id);
  });

  it('action supprimée', async () => {
    const { app, projectId, actionId, series } = await setup();
    const it1 = await app.call('items.get', { id: actionId });
    await app.call('items.delete', { id: actionId, rev: it1.rev });
    await expect(begin(app, projectId, series, actionId)).rejects.toMatchObject({ code: 'IMMUTABLE', message: 'Cette action est supprimée : restaurez-la avant de la passer à un statut terminé.' });
  });

  it('type absent de la méthode : le refus ne parle plus de « carte à statuts »', () => {
    // Un élément d'un type absent de la méthode ne se fabrique pas par l'interface de programmation : lecture du service (passage borné, l. 399).
    const src = readFileSync(join(__dirname, '../../src/backend/modules/automations/service.ts'), 'utf8');
    expect(src).not.toContain('Une carte à statuts ne se répète pas');
    expect(src).toContain('UNKNOWN_TYPE');
  });
});
