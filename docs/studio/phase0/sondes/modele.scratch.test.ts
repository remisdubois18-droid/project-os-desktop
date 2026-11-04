/* Mesures de la Phase 0 (modèle des méthodes) : aucune écriture dans le dépôt ; espace temporaire. */
import { join } from 'node:path';
import { testEnv, type TestEnv } from '/home/user/project-os-desktop/tests/helpers/backend';
import type { BackendApp } from '/home/user/project-os-desktop/src/backend/app/backend-app';
import type { MethodDefinition } from '/home/user/project-os-desktop/src/core/contracts/method';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('mesures phase 0', () => {
  it('M1 date prévue de jalon après migration puis retour arrière', async () => {
    const p = await app.call('projects.create', { name: 'P', methodKey: 'builtin.phases', methodVersion: '1.0.0' });
    await app.call('phases.plan', { projectId: p.id, phaseKey: 'realisation', plannedEnd: '2027-03-01' });
    const before = await app.call('phases.overview', { projectId: p.id });
    const cur = await app.call('projects.get', { id: p.id });
    const { project, migration } = await app.call('projects.migrate', { id: p.id, rev: cur.project.rev, toVersion: '1.3.0' });
    const afterMig = await app.call('phases.overview', { projectId: p.id });
    await app.call('projects.revertMigration', { id: p.id, rev: project.rev, migrationId: migration.id });
    const afterRevert = await app.call('phases.overview', { projectId: p.id });
    const pick = (o: any) => JSON.stringify((o.phases ?? []).map((x: any) => [x.key, x.plannedEnd]));
    console.log('M1 avant=', pick(before), ' apres migration=', pick(afterMig), ' apres retour=', pick(afterRevert));
  });

  it('M2 publication v2 ne touche pas le projet ; v3 depuis une ancienne version', async () => {
    const d1 = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, name: 'Ma méthode' });
    console.log('M2 copie : key=', d1.key, 'version=', d1.version, 'status=', d1.status, 'origin=', d1.origin, 'derivedFromKey=', d1.derivedFromKey);
    await app.call('methods.publish', { key: d1.key, version: d1.version });
    const p = await app.call('projects.create', { name: 'A', methodKey: d1.key });
    const d2 = await app.call('methods.createDraft', { from: { key: d1.key, version: '1.0.0' } });
    const def: MethodDefinition = structuredClone(d2.definition);
    // Renommage d'une étape (libellé seul) + suppression de tous les prérequis du jalon de sortie + ajout d'une étape.
    def.phases[0]!.label = 'Étude préalable';
    if (def.phases[0]!.exit) def.phases[0]!.exit.checks = [];
    def.phases.splice(1, 0, { key: 'nouvelle_etape', label: 'Nouvelle étape' });
    // Réunion : retrait d'un type de réunion du bloc modules.meetings (s'il existe).
    const meetings = (def.modules as any)?.meetings;
    const meetingTypesBefore = meetings?.meetingTypes?.length ?? 0;
    await app.call('methods.updateDraft', { key: d2.key, version: d2.version, definition: def });
    await app.call('methods.publish', { key: d2.key, version: d2.version });
    const pa = await app.call('projects.get', { id: p.id });
    console.log('M2 projet A après publication v2 : methodVersion=', pa.project.methodVersion, 'v2=', d2.version, 'meetingTypes=', meetingTypesBefore);
    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: d2.version });
    console.log('M2 plan : clés=', Object.keys(plan).join(','), ' types.changes=', JSON.stringify(plan.types.map((t) => t.change)), ' fields=', plan.fields.length, ' blocking=', JSON.stringify(plan.blocking));
    const d3 = await app.call('methods.createDraft', { from: { key: d1.key, version: '1.0.0' } });
    console.log('M2 brouillon depuis 1.0.0 : version=', d3.version, ' même contenu que 1.0.0 (hors version)=', JSON.stringify({ ...d3.definition, version: '' }) === JSON.stringify({ ...(await app.call('methods.get', { key: d1.key, version: '1.0.0' })).definition, version: '' }));
    const rec = await app.call('methods.get', { key: d1.key, version: d2.version });
    console.log('M2 enregistrement : champs=', Object.keys(rec).join(','));
    console.log('M2 définition : champs racine=', Object.keys(rec.definition).join(','));
  });

  it('M3 abandon d’un brouillon : ligne effacée', async () => {
    const d = await app.call('methods.createDraft', { name: 'Brouillon jeté' });
    await app.call('methods.deleteDraft', { key: d.key, version: d.version });
    const all = await app.call('methods.list', { includeDrafts: true });
    console.log('M3 brouillon encore listé =', all.some((m) => m.key === d.key), ' clé générée=', d.key);
  });

  it('M4 rejet de modification d’une version publiée et d’une clé builtin', async () => {
    const d = await app.call('methods.createDraft', { name: 'X' });
    await app.call('methods.publish', { key: d.key, version: d.version });
    const r = await app.call('methods.updateDraft', { key: d.key, version: d.version, definition: d.definition }).then(() => 'accepté', (e) => e.code);
    console.log('M4 updateDraft sur publiée =', r);
    const dep = await app.call('methods.deprecate', { key: d.key, version: d.version, reason: 'test' });
    console.log('M4 statut après dépréciation =', dep.status);
  });
});
