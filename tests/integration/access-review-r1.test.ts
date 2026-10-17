/**
 * Essais R0 à R9 de la revue indépendante de la relance 1 du chantier K
 * (`docs/chantiers/controle/revues/essais-2026-09-28-relance1-K.test.ts.txt`), repris par K en relance 2 avec les
 * résultats attendus **après correction** (R1-K-1 à R1-K-8) : ils échouaient ou révélaient une fuite avant.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { isWithinDirectory } from '../../src/backend/util/paths';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS, rule?: AccessPermission['rule']): AccessPermission =>
  rule ? { grant: { kind: 'capability', method }, scope, rule } : { grant: { kind: 'capability', method }, scope };

async function setup() {
  env = testEnv();
  const app = env.makeApp({
    settingsDir: env.settingsDir,
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: 'Testeur',
    modules: BACKEND_MODULES,
  });
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const [adminRole] = await app.call('access.roles');
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return { acc, role };
  };
  return { app, dir, alpha, beta, owner, adminRole: adminRole!, member };
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as PosError).code;
  }
}

describe('revue R1 K', () => {
  it('R0 : comptes du catalogue', () => {
    const all = [...ACCESS_RULES.values()];
    const by = (s: string) => all.filter((r) => r.status === s).length;
    const access = all.filter((r) => r.method.startsWith('access.')).length;
    console.log(`REVUE-R0 total=${all.length} precise=${by('precise')} always=${by('always')} default=${by('default')} access=${access} autres=${all.length - access}`);
  });

  it('R1 : verrou — le propriétaire retire son rôle administrateur ; plus personne ne peut rendre « toutes les capacités » ni revenir au mode individuel', async () => {
    const { app, owner, adminRole, member } = await setup();
    // Bob gère les droits (tout le groupe « Comptes et droits » sur tout l'espace) — sans « toutes les capacités ».
    const { acc: bob } = await member('Bob', [{ grant: { kind: 'group', group: 'access' }, scope: WS }]);
    await app.call('access.selectAccount', { accountId: owner.id });
    const ownerAsg = (await app.call('access.assignments')).find((a) => a.accountId === owner.id && a.roleId === adminRole.id)!;
    const r1 = await code(app.call('access.unassign', { id: ownerAsg.id }));
    console.log('REVUE-R1 unassign admin du propriétaire :', r1);
    await app.call('access.selectAccount', { accountId: bob.id });
    const r2 = await code(app.call('access.disableTeam', { reason: 'essai' }));
    const r3 = await code(app.call('access.assign', { accountId: owner.id, roleId: adminRole.id, scope: WS }));
    const r4 = await code(app.call('access.assign', { accountId: bob.id, roleId: adminRole.id, scope: WS }));
    await app.call('access.selectAccount', { accountId: owner.id });
    const r5 = await code(app.call('access.disableTeam', { reason: 'essai' }));
    const r6 = await code(app.call('access.assign', { accountId: owner.id, roleId: adminRole.id, scope: WS }));
    console.log('REVUE-R1 Bob disableTeam', r2, '; Bob rend admin au propriétaire', r3, '; Bob s’attribue admin', r4, '; propriétaire disableTeam', r5, '; propriétaire se rend admin', r6);
    // R1-K-1 : le dernier compte actif qui détient « toutes les capacités » ne peut plus se les retirer.
    expect(r1).toBe('VALIDATION');
    // r3 : l'attribution du propriétaire existe toujours (son retrait a été refusé) : CONFLICT.
    expect([r2, r3, r4]).toEqual(['FORBIDDEN', 'CONFLICT', 'FORBIDDEN']);
    // Le propriétaire garde tout : il peut encore revenir au mode individuel (r5), après quoi r6 est permis (mode individuel).
    expect(r5).toBe('OK');
    expect(r6).toBe('CONFLICT');
  });

  it('R1b : verrou — le propriétaire se désactive ; personne ne peut le réactiver', async () => {
    const { app, owner, member } = await setup();
    const { acc: bob } = await member('Bob', [{ grant: { kind: 'group', group: 'access' }, scope: WS }]);
    await app.call('access.selectAccount', { accountId: owner.id });
    const o = (await app.call('access.accounts')).find((a) => a.id === owner.id)!;
    const r1 = await code(app.call('access.updateAccount', { id: owner.id, rev: o.rev, active: false }));
    await app.call('access.selectAccount', { accountId: bob.id });
    const o2 = (await app.call('access.accounts')).find((a) => a.id === owner.id)!;
    const r2 = await code(app.call('access.updateAccount', { id: owner.id, rev: o2.rev, active: true }));
    const r3 = await code(app.call('access.disableTeam', { reason: 'essai' }));
    console.log('REVUE-R1b désactivation du propriétaire', r1, '; réactivation par Bob', r2, '; disableTeam par Bob', r3);
    // R1-K-1 : se désactiver est refusé tant qu'aucun autre compte actif ne détient « toutes les capacités ».
    expect(r1).toBe('VALIDATION');
    expect([r2, r3]).toEqual(['OK', 'FORBIDDEN']);
  });

  it('R2 : renommer son compte change « @moi » : accès aux objets d’une autre personne', async () => {
    const { app, alpha, owner, member } = await setup();
    const x = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'X de Carla', fields: { responsable: 'Carla' } });
    const mine = { op: 'eq', field: 'responsable', value: '@moi' } as const;
    const { acc: bob } = await member('Bob', [cap('items.update', WS, mine), cap('items.get', WS, mine), cap('access.updateAccount'), cap('access.accounts')]);
    const before = await code(app.call('items.update', { id: x.id, rev: x.rev, title: 'Modifié par Bob (avant)' }));
    const b = (await app.call('access.accounts')).find((a) => a.id === bob.id)!;
    const ren = await code(app.call('access.updateAccount', { id: bob.id, rev: b.rev, name: 'Carla' }));
    const after = await code(app.call('items.update', { id: x.id, rev: x.rev, title: 'Modifié par Bob (après renommage)' }));
    console.log('REVUE-R2 avant', before, '; renommage', ren, '; après', after);
    void owner;
    // R1-K-2 : se renommer en détenant une règle « @moi » exige « toutes les capacités ».
    expect([before, ren, after]).toEqual(['FORBIDDEN', 'FORBIDDEN', 'FORBIDDEN']);
  });

  it('R3 : chemin avec « .. » ou identifiant en majuscules : le contrôle laisse passer un fichier de Bêta', async () => {
    const { app, dir, alpha, beta, member } = await setup();
    const a = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'B' });
    const betaFile = join(dir, 'files', 'documents', b.id, 'b.docx');
    mkdirSync(join(dir, 'files', 'documents', b.id), { recursive: true });
    mkdirSync(join(dir, 'files', 'documents', a.id), { recursive: true });
    writeFileSync(betaFile, 'secret de Bêta');
    await member('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    const direct = await code(app.call('shell.openPath', { path: betaFile }));
    const traversal = join(dir, 'files', 'documents', a.id) + '/../' + b.id + '/b.docx';
    const viaDotDot = await code(app.call('shell.openPath', { path: traversal }));
    const upper = join(dir, 'files', 'documents', b.id.toUpperCase(), 'b.docx');
    const viaUpper = await code(app.call('shell.openPath', { path: upper }));
    const show = await code(app.call('shell.showItemInFolder', { path: traversal }));
    console.log('REVUE-R3 direct', direct, '; via ..', viaDotDot, '; majuscules', viaUpper, '; showItemInFolder via ..', show);
    console.log('REVUE-R3 gestionnaire Electron : isWithinDirectory(strict) =', isWithinDirectory(dir, traversal, { strict: true }), '; resolve =', resolve(traversal) === resolve(betaFile) ? 'fichier de Bêta' : resolve(traversal));
    expect(direct).toBe('FORBIDDEN');
    // R1-K-3 : chemin réel et identifiants sans casse ; UNSUPPORTED voudrait dire que le contrôle a laissé passer.
    expect([viaDotDot, viaUpper, show]).toEqual(['FORBIDDEN', 'FORBIDDEN', 'FORBIDDEN']);
    const own = join(dir, 'files', 'documents', a.id, 'a.docx');
    expect(await code(app.call('shell.openPath', { path: own }))).toBe('UNSUPPORTED');
    expect(await code(app.call('shell.openPath', { path: join(dir, 'workspace.sqlite') }))).toBe('FORBIDDEN');
    expect(await code(app.call('shell.openPath', { path: join(dir, 'files', 'documents', '01990000-0000-7000-8000-0000000000ff', 'x.docx') }))).toBe('FORBIDDEN');
  });

  it('R4 : documents.inspectFile lit un fichier de Bêta avec une lecture limitée à Alpha', async () => {
    const { app, dir, alpha, beta, member } = await setup();
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'B' });
    mkdirSync(join(dir, 'files', 'documents', b.id), { recursive: true });
    const f = writeDocx(join(dir, 'files', 'documents', b.id, 'note.docx'), para('Budget confidentiel de Bêta : {{montant_confidentiel_beta}}'));
    await member('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    const res = await app.call('documents.inspectFile', { sourcePath: f }).catch((e: PosError) => e.code);
    console.log('REVUE-R4 inspectFile par Lou :', typeof res === 'string' ? res : `${res.slots.length} emplacement(s)`);
    // R1-K-4 : fichier d'un projet non lisible refusé ; fichier hors de l'espace (import de modèle) toujours examinable.
    expect(res).toBe('FORBIDDEN');
    const outside = writeDocx(join(env.root, 'externe.docx'), para('Modèle {{titre}}'));
    expect(await code(app.call('documents.inspectFile', { sourcePath: outside }))).toBe('OK');
  });

  it('R5 : history.list par entityId = nom de méthode : refus d’autres projets visibles', async () => {
    const { app, alpha, beta, owner, member } = await setup();
    const a = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'A' });
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'B confidentiel' });
    // Lou lit Alpha ; Max lit Bêta.
    const { acc: lou } = await member('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    // 1er refus de items.delete : dans Alpha (Lou elle-même).
    expect(await code(app.call('items.delete', { id: a.id, rev: a.rev }))).toBe('FORBIDDEN');
    const { acc: max } = await member('Max', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: beta.id });
    expect(await code(app.call('items.delete', { id: b.id, rev: b.rev }))).toBe('FORBIDDEN');
    await app.call('access.selectAccount', { accountId: lou.id });
    const direct = await code(app.call('history.list', { projectId: beta.id }));
    const leak = await app.call('history.list', { entityId: 'items.delete' }).catch((e: PosError) => e.code);
    const lines = typeof leak === 'string' ? leak : leak.map((ev) => `${ev.projectId === beta.id ? 'BÊTA' : ev.projectId === alpha.id ? 'Alpha' : ev.projectId} | ${String((ev.data as { summary?: string }).summary)} | ${String((ev.data as { message?: string }).message).slice(0, 120)}`);
    console.log('REVUE-R5 history.list {projectId: Bêta} :', direct, '\nREVUE-R5 history.list {entityId: items.delete} :', lines);
    void owner;
    void max;
    expect(direct).toBe('FORBIDDEN');
    // R1-K-5 : les événements des projets non lisibles sont filtrés.
    expect(Array.isArray(leak) && leak.some((ev) => ev.projectId === beta.id)).toBe(false);
    expect(Array.isArray(leak) && leak.some((ev) => ev.projectId === alpha.id)).toBe(true);
  });

  it('R6 : lecture limitée à un type : projects.list vide alors que les objets de ce type sont lisibles', async () => {
    const { app, alpha, member } = await setup();
    // Une action existe dans Alpha : la lecture limitée au type la couvre (chantier `acces-resume-projet` : un projet
    // sans élément lisible ne figure plus dans la liste, comme au point — cas essayé dans `acces-resume-projet-partiel`).
    await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action d’Alpha' });
    await member('Tia', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }], { kind: 'project', projectId: alpha.id });
    const list = await app.call('projects.list');
    const items = await code(app.call('items.list', { projectId: alpha.id, typeKeys: ['action'] }));
    console.log('REVUE-R6 projects.list', list.map((p) => p.name), '; items.list(action)', items);
    // R1-K-8 : le projet reste dans la liste dès qu'une lecture de portée plus étroite s'y applique.
    expect(list.map((p) => p.name)).toEqual(['Alpha']);
    expect(items).toBe('OK');
  });

  it('R7 : attribuer son propre rôle « @moi » à un autre compte (règle identique, objets différents)', async () => {
    const { app, alpha, member } = await setup();
    const x = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'X de Carla', fields: { responsable: 'Carla' } });
    const mine = { op: 'eq', field: 'responsable', value: '@moi' } as const;
    const { acc: bob, role } = await member('Bob', [cap('items.update', WS, mine), cap('access.assign'), cap('access.createAccount')]);
    const carla = await app.call('access.createAccount', { name: 'Carla' });
    const asg = await code(app.call('access.assign', { accountId: carla.id, roleId: role.id, scope: WS }));
    await app.call('access.selectAccount', { accountId: carla.id });
    const upd = await code(app.call('items.update', { id: x.id, rev: x.rev, title: 'modifié' }));
    console.log('REVUE-R7 Bob crée « Carla », lui attribue son rôle', asg, '; en « Carla » : items.update sur X', upd);
    void bob;
  });

  it('R8 : dernier gestionnaire limité — un compte avec « toutes » sur un projet ne peut rien déléguer de « toutes »', async () => {
    const { app, alpha, adminRole, member } = await setup();
    const { acc: pm } = await member('Pia', [{ grant: { kind: 'all' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    const tom = await code(app.call('access.assign', { accountId: pm.id, roleId: adminRole.id, scope: { kind: 'project', projectId: alpha.id } }));
    console.log('REVUE-R8 Pia (toutes sur Alpha) attribue Administrateur sur Alpha :', tom);
  });
  it('R9 : portfolio.targets {projectId: Alpha} liste les objets de Bêta à un lecteur d’Alpha', async () => {
    const { app, alpha, beta, member } = await setup();
    await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Titre confidentiel de Bêta' });
    await member('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    const direct = await code(app.call('items.list', { projectId: beta.id }));
    const t = await app.call('portfolio.targets', { projectId: alpha.id }).catch((e: PosError) => e.code);
    console.log('REVUE-R9 items.list Bêta :', direct, '; portfolio.targets(Alpha) :', typeof t === 'string' ? t : t.map((x) => `${x.projectName} / ${x.ref} ${x.title}`));
    // R1-K-6 : objets candidats des seuls projets lisibles.
    expect(Array.isArray(t) && t.some((x) => x.projectId === beta.id)).toBe(false);
  });
});
