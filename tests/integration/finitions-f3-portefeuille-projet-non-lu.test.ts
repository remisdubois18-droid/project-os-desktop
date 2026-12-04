/**
 * FINITIONS-D280 F3, point 5 (DEM-BAO17-1 et 3 ; UC-21) — complément du balayage des fuites : `portfolio.roadmap` et `portfolio.priorities` ne rendent
 * rien d'un projet que le compte ne lit pas. Essai non vide d'abord : le compte qui lit tout reçoit le projet « SECRET » (identifiant, nom, date) ;
 * le lecteur d'un seul projet (« Lire » sur Alpha, groupe « portefeuille » sur l'espace) n'en reçoit aucun jeton. Le balayage par type
 * (`acces-fuites-balayage-complet.test.ts`) ne voit que des objets : les priorités n'en portent aucun, d'où cet essai par projet.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const WS = { kind: 'workspace' } as const;

describe('F3 point 5 : feuille de route et priorités, projet non lu', () => {
  it('lecteur de tout : Beta « SECRET » présent ; lecteur d’Alpha seul : aucun jeton de Beta, Alpha présent', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.phases' });
    const beta = await app.call('projects.create', { name: 'Beta SECRET-PROJ', code: 'SECRETCODE', methodKey: 'builtin.phases' });
    const act = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action SECRET-ACT', fields: { debut: '2031-03-01', echeance: '2031-03-09' } } as never);
    const c = await app.call('portfolio.saveCriterion', { name: 'Valeur', weight: 3, direction: 'higher_better', position: 0 });
    await app.call('portfolio.setScore', { projectId: beta.id, criterionId: c.id, score: 4 });
    await app.call('portfolio.setScore', { projectId: alpha.id, criterionId: c.id, score: 2 });
    const read = async () => ({ roadmap: await app.call('portfolio.roadmap', { today: '2031-02-01' }), priorities: await app.call('portfolio.priorities', {}) });
    const tokens = [beta.id, 'SECRET', act.id, '2031-03-09'];
    const hits = (v: unknown) => tokens.filter((t) => JSON.stringify(v).includes(t));
    const full = await read();
    // Essai non vide : en mode individuel (tout est lu), Beta est dans les deux réponses.
    expect(hits(full.roadmap)).toEqual([beta.id, 'SECRET', '2031-03-09']);
    expect(hits(full.priorities)).toEqual([beta.id, 'SECRET']);
    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const r1 = await app.call('access.createRole', { name: 'Lire', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }] });
    await app.call('access.assign', { accountId: lou.id, roleId: r1.id, scope: { kind: 'project', projectId: alpha.id } });
    const r2 = await app.call('access.createRole', { name: 'Portefeuille', permissions: [{ grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS }] });
    await app.call('access.assign', { accountId: lou.id, roleId: r2.id, scope: WS });
    await app.call('access.selectAccount', { accountId: lou.id });
    const seen = await read();
    expect(seen.roadmap.rows.map((r) => r.projectId)).toEqual([alpha.id]);
    expect(seen.priorities.rows.map((r) => r.projectId)).toEqual([alpha.id]);
    expect([hits(seen.roadmap), hits(seen.priorities)]).toEqual([[], []]);
  });
});
