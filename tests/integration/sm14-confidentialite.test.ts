/**
 * SM-14 — confidentialité des points de validation (D-60 (14), D-114, SM-08) : les prérequis d'un point sont recomptés sur ce que le
 * compte lit ; un compte qui ne lit qu'une partie des éléments ne voit, dans `points[].checks`, ni titre, ni nombre d'un élément
 * qu'il ne lit pas — comme pour `checks` de la sortie. Modèle : `sm08-*` (équipe, compte à lecture limitée).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

const SECRET = 'Contrat confidentiel Orion';

function methode(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.sm14_fuite';
  d.version = '1.0.0';
  d.formatVersion = 2;
  const checks = [
    { kind: 'all_items', typeKeys: ['livrable'], scope: 'phase', condition: { op: 'in', field: 'category', values: ['done', 'cancelled'] }, message: 'Tous les livrables sont terminés.' },
    { kind: 'min_items', typeKeys: ['livrable'], scope: 'phase', min: 3, message: 'Au moins trois livrables.' },
  ];
  d.phases[0].points = [
    { id: 'pt_info', label: 'Information', level: 'info', checks },
    { id: 'pt_req', label: 'Obligatoire', level: 'required', derogable: true, checks },
  ];
  return d as MethodDefinition;
}

const WS = { kind: 'workspace' } as const;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
const PHRASE = 'Vérification incomplète : votre compte ne lit pas tous les éléments concernés.';

describe('SM-14 — un compte à lecture partielle ne lit rien d’un élément qu’il ne lit pas dans les prérequis d’un point', () => {
  it('textes recomptés, aucun titre ni nombre, phrase « Vérification incomplète… » ; le propriétaire voit tout', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    await app.call('methods.importDefinition', { definition: methode() });
    const projet = (await app.call('projects.create', { name: 'Projet', methodKey: 'user.sm14_fuite' })).id;
    await app.call('items.create', { projectId: projet, typeKey: 'livrable', title: SECRET });
    await app.call('items.create', { projectId: projet, typeKey: 'livrable', title: 'Livrable public' });
    const individuel = (await app.call('phases.overview', { projectId: projet })) as Json;
    expect(individuel.points[1].checks[1].detail).toMatch(/2 élément\(s\) pour 3 attendu\(s\)\./);

    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Le propriétaire voit tout : réponse inchangée.
    expect(((await app.call('phases.overview', { projectId: projet })) as Json).points).toEqual(individuel.points);
    // Un compte qui lit le projet et ses jalons, mais aucun livrable.
    const nina = await app.call('access.createAccount', { name: 'Nina' });
    const role = await app.call('access.createRole', { name: 'Pilotage seul', permissions: [group('projects'), group('milestones'), readType('reunion')] });
    await app.call('access.assign', { accountId: nina.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: nina.id });
    const partiel = (await app.call('phases.overview', { projectId: projet })) as Json;
    const texte = JSON.stringify(partiel);
    expect(texte).not.toContain(SECRET);
    expect(texte).not.toContain('Livrable public');
    expect(partiel.points).toHaveLength(2);
    for (const p of partiel.points) {
      for (const c of p.checks) {
        expect(c.failing, `${p.key} : objets en défaut retirés`).toEqual([]);
        expect(c.detail, `${p.key} : texte recompté, aucun nombre`).toBe(PHRASE);
        expect(c.ok, `${p.key} : l’état reste calculé sur tout`).toBe(false);
      }
    }
    expect(JSON.stringify(partiel.missingPoints)).not.toMatch(/\d/);
    void owner;
  }, 60_000);
});
