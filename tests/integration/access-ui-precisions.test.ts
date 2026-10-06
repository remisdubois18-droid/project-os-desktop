/**
 * Précisions d'accès du module `ui` (R-48 L0 ; MC71-UC-15, MC73-UA-5) : six méthodes du compte courant ou du poste
 * toujours permises ; publier ou retirer un modèle d'équipe demande une permission d'administration du groupe
 * « Disposition de l'interface » (plus la règle par défaut).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { providedMenu } from '../../src/core/ui/templates';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const menu = (label: string) => ({ ...providedMenu('complet', { team: false }), groups: [{ key: 'g', label, entries: ['studio', 'shell:projects'] }] });

describe('précisions d’accès `ui.*`', () => {
  it('catalogue : six méthodes toujours permises, deux d’administration, groupe « interface »', () => {
    const ui = [...ACCESS_RULES.values()].filter((r) => r.method.startsWith('ui.'));
    expect(ui.map((r) => [r.method, r.status === 'always' ? 'always' : r.nature, r.group]).sort()).toEqual(
      [
        ['ui.adoptTemplate', 'always', 'interface'],
        ['ui.getPreferences', 'always', 'interface'],
        ['ui.listTemplates', 'always', 'interface'],
        ['ui.publishTeamTemplate', 'admin', 'interface'],
        ['ui.resetPreferences', 'always', 'interface'],
        ['ui.retireTeamTemplate', 'admin', 'interface'],
        ['ui.setPreferences', 'always', 'interface'],
        ['ui.setStationPreferences', 'always', 'interface'],
      ].sort(),
    );
  });

  it('équipe : un compte sans aucune permission garde sa disposition ; le modèle d’équipe demande l’administration', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const owner = await app.call('access.enableTeam', { confirm: true });
    const lecteur = await app.call('access.createRole', { name: 'Lecture projets', permissions: [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } }] });
    const bea = await app.call('access.createAccount', { name: 'Béa' });
    await app.call('access.assign', { accountId: bea.id, roleId: lecteur.id, scope: { kind: 'workspace' } });
    const pub = await app.call('ui.publishTeamTemplate', { name: 'Modèle du service', data: { menu: menu('Service') } });
    const pubId = pub.ref.replace(/^team:/, '');
    await app.call('access.selectAccount', { accountId: bea.id });
    await app.call('ui.setPreferences', { scope: 'menu', data: menu('Béa') });
    expect((await app.call('ui.getPreferences')).entries[0]!.data).toMatchObject({ groups: [{ label: 'Béa' }] });
    expect((await app.call('ui.listTemplates')).templates.map((t) => t.name)).toContain('Modèle du service');
    await expect(app.call('ui.publishTeamTemplate', { name: 'Autre', data: { menu: menu('X') } })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('ui.retireTeamTemplate', { id: pubId, rev: pub.rev! })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: owner.currentAccount!.id });
    await app.call('ui.retireTeamTemplate', { id: pubId, rev: pub.rev! });
  });
});
