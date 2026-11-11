/**
 * SM-23 critère (3) — l'essai par scénarios n'écrit rien : `total_changes()` de la base, opérations répliquées, événements du
 * Journal, projets et éléments sont identiques avant et après plusieurs scénarios joués, sur la définition lue dans un vrai espace.
 * (L'essai est un calcul pur ; ce test lit une vraie méthode publiée, joue les deux scénarios de la maquette, change plusieurs
 * réponses, puis compare.) L'absence d'appel pendant l'essai à l'écran : e2e `sm23-essai-scenarios`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { compareScenarios, evaluateScenario, newScenario, setScenarioAnswer } from '../../src/core/studio/trial';
import { testEnv, type TestEnv } from '../helpers/backend';
import { atelier } from '../helpers/sm22-atelier';

let env: TestEnv;
afterEach(() => env?.cleanup());

const num = (app: BackendApp, sql: string) => app.requireSession().db.get<{ n: number }>(sql)!.n;
const stamp = (app: BackendApp) => ({
  changes: num(app, 'SELECT total_changes() AS n'),
  ops: num(app, 'SELECT COUNT(*) AS n FROM sync_ops'),
  events: num(app, 'SELECT COUNT(*) AS n FROM events'),
  projects: num(app, 'SELECT COUNT(*) AS n FROM projects'),
  items: num(app, 'SELECT COUNT(*) AS n FROM items'),
});

describe('SM-23 (3) — jouer des scénarios n’écrit rien', () => {
  it('total_changes, opérations, événements, projets et éléments identiques avant et après', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const def = atelier('user.atelier_sm23');
    await app.call('methods.importDefinition', { definition: def });
    const record = await app.call('methods.get', { key: def.key, version: def.version });
    const before = stamp(app);

    let s1 = newScenario(record.definition, 's1', 'Scénario 1');
    let s2 = newScenario(record.definition, 's2', 'Scénario 2', s1);
    s1 = setScenarioAnswer(setScenarioAnswer(setScenarioAnswer(s1, 'criticite', 'standard'), 'donnees_perso', 'oui'), 'fournisseur', 'non');
    s2 = setScenarioAnswer(setScenarioAnswer(setScenarioAnswer(s2, 'criticite', 'critique'), 'donnees_perso', 'non'), 'fournisseur', 'oui');
    const a = evaluateScenario(record.definition, s1.answers);
    const b = evaluateScenario(record.definition, s2.answers);
    const diff = compareScenarios(a, b);
    for (const c of ['standard', 'elevee', 'critique']) evaluateScenario(record.definition, { ...s1.answers, criticite: c });

    expect(diff.length).toBe(3); // le calcul a bien eu lieu (3 écarts de la maquette)
    expect(stamp(app)).toEqual(before);
  });
});
