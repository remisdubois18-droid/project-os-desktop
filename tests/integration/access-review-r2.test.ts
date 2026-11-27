/**
 * Essais S1 à S11 de la revue indépendante de la relance 2 du chantier K
 * (`docs/chantiers/controle/revues/essais-2026-09-28-relance2-K.test.ts.txt`), repris par K en relance 3 avec les
 * résultats attendus après correction (R2-K-1 à R2-K-5).
 */
import { mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, win32 } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { isWithinDirectory, relativeWithin } from '../../src/backend/util/paths';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const cap = (method: string, scope: AccessPermission['scope'] = WS, rule?: AccessPermission['rule']): AccessPermission =>
  rule ? { grant: { kind: 'capability', method }, scope, rule } : { grant: { kind: 'capability', method }, scope };
const mine = { op: 'eq', field: 'responsable', value: '@moi' } as const;

async function setup(team = true) {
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
  const owner = team ? (await app.call('access.enableTeam', { confirm: true })).currentAccount! : null;
  const adminRole = team ? (await app.call('access.roles'))[0]! : null;
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner!.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return { acc, role };
  };
  return { app, dir, alpha, beta, owner: owner!, adminRole: adminRole!, member };
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as PosError).code;
  }
}
const accountRev = async (app: BackendApp, id: string) => (await app.call('access.accounts')).find((a) => a.id === id)!.rev;

describe('revue R2 K — anti-blocage', () => {
  it('S1 : désactivations en séquence de deux administrateurs', async () => {
    const { app, owner, adminRole } = await setup();
    const dan = await app.call('access.createAccount', { name: 'Dan' });
    await app.call('access.assign', { accountId: dan.id, roleId: adminRole.id, scope: WS });
    const r = [] as string[];
    r.push(await code(app.call('access.updateAccount', { id: dan.id, rev: await accountRev(app, dan.id), active: false })));
    r.push(await code(app.call('access.updateAccount', { id: owner.id, rev: await accountRev(app, owner.id), active: false })));
    r.push(await code(app.call('access.updateAccount', { id: dan.id, rev: await accountRev(app, dan.id), active: true })));
    await app.call('access.selectAccount', { accountId: dan.id });
    r.push(await code(app.call('access.updateAccount', { id: owner.id, rev: await accountRev(app, owner.id), active: false })));
    r.push(await code(app.call('access.updateAccount', { id: dan.id, rev: await accountRev(app, dan.id), active: false })));
    r.push(await code(app.call('access.updateAccount', { id: owner.id, rev: await accountRev(app, owner.id), active: true })));
    console.log('REVUE2-S1 [prop. désactive Dan, prop. se désactive, prop. réactive Dan, Dan désactive prop., Dan se désactive, Dan réactive prop.] =', r);
    expect(r).toEqual(['OK', 'VALIDATION', 'OK', 'OK', 'VALIDATION', 'OK']);
  });

  it('S2 : rôle administrateur partagé : retirer « toutes » ou lui ajouter une règle ou une portée de projet', async () => {
    const { app, alpha, owner, adminRole } = await setup();
    const dan = await app.call('access.createAccount', { name: 'Dan' });
    await app.call('access.assign', { accountId: dan.id, roleId: adminRole.id, scope: WS });
    const rev = async () => (await app.call('access.roles')).find((x) => x.id === adminRole.id)!.rev;
    const a = await code(app.call('access.updateRole', { id: adminRole.id, rev: await rev(), permissions: [{ grant: { kind: 'group', group: 'access' }, scope: WS }] }));
    const b = await code(app.call('access.updateRole', { id: adminRole.id, rev: await rev(), permissions: [{ grant: { kind: 'all' }, scope: WS, rule: { op: 'filled', field: 'titre' } as never }] }));
    const c = await code(app.call('access.updateRole', { id: adminRole.id, rev: await rev(), permissions: [{ grant: { kind: 'all' }, scope: { kind: 'project', projectId: alpha.id } }] }));
    const d = await code(app.call('access.deleteRole', { id: adminRole.id, rev: await rev() }));
    // Une seconde copie du rôle, tenue par Dan : le retrait devient possible.
    const copy = await app.call('access.createRole', { name: 'Admin 2', fromRole: adminRole.id });
    await app.call('access.assign', { accountId: dan.id, roleId: copy.id, scope: WS });
    const e = await code(app.call('access.updateRole', { id: adminRole.id, rev: await rev(), permissions: [{ grant: { kind: 'group', group: 'access' }, scope: WS }] }));
    await app.call('access.selectAccount', { accountId: dan.id });
    const f = await code(app.call('access.updateRole', { id: adminRole.id, rev: await rev(), permissions: [{ grant: { kind: 'all' }, scope: WS }] }));
    void owner;
    console.log('REVUE2-S2 [retrait de toutes, toutes+règle, toutes sur Alpha, suppression du rôle attribué, retrait avec copie tenue par Dan, Dan rétablit] =', [a, b, c, d, e, f]);
    expect([a, b, c, d, e, f]).toEqual(['VALIDATION', 'VALIDATION', 'VALIDATION', 'CONFLICT', 'OK', 'OK']);
  });

  it('S3 : attribution par projet seulement ne compte pas', async () => {
    const { app, alpha, owner, adminRole } = await setup();
    const dan = await app.call('access.createAccount', { name: 'Dan' });
    const p1 = await code(app.call('access.assign', { accountId: owner.id, roleId: adminRole.id, scope: { kind: 'project', projectId: alpha.id } }));
    const p2 = await code(app.call('access.assign', { accountId: dan.id, roleId: adminRole.id, scope: { kind: 'project', projectId: alpha.id } }));
    const wsAsg = (await app.call('access.assignments')).find((a) => a.accountId === owner.id && a.scope.kind === 'workspace')!;
    const u = await code(app.call('access.unassign', { id: wsAsg.id }));
    console.log('REVUE2-S3 [admin prop. sur Alpha, admin Dan sur Alpha, retrait de l’attribution espace du prop.] =', [p1, p2, u]);
    expect([p1, p2, u]).toEqual(['OK', 'OK', 'VALIDATION']);
  });
});

describe('revue R2 K — régressions', () => {
  it('S4 : le propriétaire (Administrateur) peut encore tout faire en mode équipe', async () => {
    const { app, dir, alpha, beta, owner } = await setup();
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'B' });
    await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'A' });
    mkdirSync(join(dir, 'files', 'documents', b.id), { recursive: true });
    const bf = writeDocx(join(dir, 'files', 'documents', b.id, 'b.docx'), para('Bêta {{x}}'));
    const out: Record<string, string> = {};
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const role = await app.call('access.createRole', { name: 'R', permissions: [cap('items.update', WS, mine)] });
    out.assign = await code(app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: WS }));
    out.updateRole = await code(app.call('access.updateRole', { id: role.id, rev: role.rev, permissions: [cap('items.update', WS, mine), cap('items.get')] }));
    out.renameOther = await code(app.call('access.updateAccount', { id: bob.id, rev: await accountRev(app, bob.id), name: 'Robert' }));
    out.renameSelf = await code(app.call('access.updateAccount', { id: owner.id, rev: await accountRev(app, owner.id), name: 'Propriétaire' }));
    out.deactivate = await code(app.call('access.updateAccount', { id: bob.id, rev: await accountRev(app, bob.id), active: false }));
    out.reactivate = await code(app.call('access.updateAccount', { id: bob.id, rev: await accountRev(app, bob.id), active: true }));
    const asg = (await app.call('access.assignments')).find((a) => a.accountId === bob.id)!;
    out.unassign = await code(app.call('access.unassign', { id: asg.id }));
    const r2 = (await app.call('access.roles')).find((x) => x.id === role.id)!;
    out.deleteRole = await code(app.call('access.deleteRole', { id: role.id, rev: r2.rev }));
    out.projects = String((await app.call('projects.list')).length);
    out.targets = String((await app.call('portfolio.targets', { projectId: alpha.id })).some((t) => t.projectId === beta.id));
    out.historyAll = String((await app.call('history.list', {})).length > 0);
    out.historyB = String((await app.call('history.list', { entityId: b.id })).length);
    out.openBeta = await code(app.call('shell.openPath', { path: join(dir, 'files', 'documents', b.id, 'b.docx') }));
    out.openDb = await code(app.call('shell.openPath', { path: join(dir, 'workspace.sqlite') }));
    out.inspectBeta = await code(app.call('documents.inspectFile', { sourcePath: bf }));
    out.disableTeam = await code(app.call('access.disableTeam', { reason: 'essai' }));
    out.enableTeam = await code(app.call('access.enableTeam', { confirm: true }));
    console.log('REVUE2-S4', JSON.stringify(out));
    expect(out).toMatchObject({ assign: 'OK', updateRole: 'OK', renameOther: 'OK', renameSelf: 'OK', deactivate: 'OK', reactivate: 'OK', unassign: 'OK', deleteRole: 'OK', projects: '2', targets: 'true', historyAll: 'true', openBeta: 'UNSUPPORTED', openDb: 'UNSUPPORTED', inspectBeta: 'OK', disableTeam: 'OK', enableTeam: 'OK' });
  });

  it('S5 : mode individuel inchangé (avant équipe et après retour)', async () => {
    const { app, dir, alpha, beta } = await setup(false);
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'B' });
    mkdirSync(join(dir, 'files', 'documents', b.id), { recursive: true });
    const bf = writeDocx(join(dir, 'files', 'documents', b.id, 'b.docx'), para('Bêta {{x}}'));
    const probe = async () => ({
      projects: (await app.call('projects.list')).length,
      targets: (await app.call('portfolio.targets', { projectId: alpha.id })).some((t) => t.projectId === beta.id),
      historyB: (await app.call('history.list', { entityId: b.id })).length,
      openDb: await code(app.call('shell.openPath', { path: join(dir, 'workspace.sqlite') })),
      openOutside: await code(app.call('shell.openPath', { path: join(env.root, 'x.txt') })),
      inspectBeta: await code(app.call('documents.inspectFile', { sourcePath: bf })),
    });
    const before = await probe();
    await app.call('access.enableTeam', { confirm: true });
    await app.call('access.disableTeam', { reason: 'essai' });
    const after = await probe();
    console.log('REVUE2-S5 avant', JSON.stringify(before), '; après retour', JSON.stringify(after));
    expect(before).toMatchObject({ projects: 2, targets: true, openDb: 'UNSUPPORTED', openOutside: 'UNSUPPORTED', inspectBeta: 'OK' });
    expect(after).toMatchObject({ projects: 2, targets: true, openDb: 'UNSUPPORTED', openOutside: 'UNSUPPORTED', inspectBeta: 'OK' });
  });
});

describe('revue R2 K — historique filtré pour des comptes légitimes', () => {
  it('S6 : lecture limitée à un type, à un objet, à une règle « @moi », à un projet : historique d’un objet lisible', async () => {
    const { app, alpha, owner, member } = await setup();
    const x = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'X', fields: { responsable: 'Rex' } });
    await app.call('items.update', { id: x.id, rev: x.rev, title: 'X modifié' });
    const ownerCount = (await app.call('history.list', { entityId: x.id })).length;
    const probe = async (name: string, perms: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
      await member(name, perms, scope);
      const get = await code(app.call('items.get', { id: x.id }));
      const h = await app.call('history.list', { entityId: x.id, limit: 50 }).then((l) => String(l.length)).catch((e: PosError) => e.code);
      const hp = await app.call('history.list', { projectId: alpha.id, limit: 300 }).then((l) => String(l.length)).catch((e: PosError) => e.code);
      await app.call('access.selectAccount', { accountId: owner.id });
      return `${name}: items.get=${get} history{entityId}=${h} history{projectId}=${hp}`;
    };
    const rows = [
      await probe('Tia', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }], { kind: 'project', projectId: alpha.id }),
      await probe('Oli', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: x.id } }]),
      await probe('Rex', [cap('items.get', WS, mine), cap('history.list', WS, mine)]),
      await probe('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: alpha.id }),
    ];
    const ownerList = await app.call('history.list', { projectId: alpha.id, limit: 300 });
    const ownerProject = ownerList.length;
    // EQUIPE-DROITS 1a (fuite n° 13, D-274) : Lou ne gère pas la liste des accès d'Alpha ; les lignes d'accès des autres comptes
    // (attributions, refus, changement de propriétaire) ne lui sont plus rendues — seule la sienne reste.
    const louId = (await app.call('access.status')).selectableAccounts.find((a) => a.name === 'Lou')!.id;
    const othersAccessLines = ownerList.filter(
      (e) => (e.entityKind === 'access_assignment' || e.entityKind === 'access_denial' || e.action === 'access.owner_changed') && (e.data as { accountId?: unknown } | null)?.accountId !== louId,
    ).length;
    console.log(`REVUE2-S6 propriétaire: history{entityId}=${ownerCount} history{projectId}=${ownerProject}\n` + rows.map((r) => `REVUE2-S6 ${r}`).join('\n'));
    // R2-K-2 : l'historique de l'objet est lisible pour chaque lecture qui couvre l'objet ; celui du projet seulement pour Lou.
    expect(othersAccessLines).toBe(4);
    expect(rows).toEqual([
      `Tia: items.get=OK history{entityId}=${ownerCount} history{projectId}=FORBIDDEN`,
      `Oli: items.get=OK history{entityId}=${ownerCount} history{projectId}=FORBIDDEN`,
      `Rex: items.get=OK history{entityId}=${ownerCount} history{projectId}=FORBIDDEN`,
      // COORD-FUITES-D268, fuites 2 et 4 (R1), puis EQUIPE-DROITS 1a (fuite n° 13) : Lou, lecteur du projet, voit tout l'historique du
      // projet sauf les lignes d'accès des autres comptes (dont la trace marquée du refus de Rex) ; avant 1a : une de moins seulement.
      `Lou: items.get=OK history{entityId}=${ownerCount} history{projectId}=${ownerProject - othersAccessLines}`,
    ]);
  });
});

describe('revue R2 K — renommage', () => {
  it('S7 : gestionnaire des comptes sans « toutes » : renommer un compte sans règle « @moi », se renommer', async () => {
    const { app, member } = await setup();
    const { acc: gil } = await member('Gil', [{ grant: { kind: 'group', group: 'access' }, scope: WS }]);
    const dan = await app.call('access.createAccount', { name: 'Dan' });
    const other = await code(app.call('access.updateAccount', { id: dan.id, rev: await accountRev(app, dan.id), name: 'Daniel' }));
    const note = await code(app.call('access.updateAccount', { id: dan.id, rev: await accountRev(app, dan.id), note: 'nouvelle note' }));
    const self = await code(app.call('access.updateAccount', { id: gil.id, rev: await accountRev(app, gil.id), name: 'Gilles' }));
    console.log('REVUE2-S7 Gil renomme Dan (aucune règle @moi) :', other, '; change la note de Dan :', note, '; se renomme :', self);
    // R2-K-4, décision (a) : permis sans règle « @moi » ; refusé pour un compte qui en détient une, ou vers un nom utilisé.
    expect([other, note, self]).toEqual(['OK', 'OK', 'OK']);
    const { acc: rex } = await member('Rex', [cap('items.update', WS, mine)]);
    await app.call('access.selectAccount', { accountId: gil.id });
    expect(await code(app.call('access.updateAccount', { id: rex.id, rev: await accountRev(app, rex.id), name: 'Rexou' }))).toBe('FORBIDDEN');
    // Nom déjà utilisé comme valeur d'un objet : un compte ainsi renommé désignerait ces objets par « @moi ».
    await app.call('access.selectAccount', { accountId: (await app.call('access.status')).selectableAccounts.find((a) => a.name === 'Testeur')!.id });
    const [alphaProject] = await app.call('projects.list');
    await app.call('items.create', { projectId: alphaProject!.id, typeKey: 'action', title: 'Y', fields: { responsable: 'Zed' } });
    await app.call('access.selectAccount', { accountId: gil.id });
    expect(await code(app.call('access.updateAccount', { id: dan.id, rev: await accountRev(app, dan.id), name: 'Zed' }))).toBe('FORBIDDEN');
  });
});

describe('revue R2 K — fichiers', () => {
  it('S8 : modèle de document, pièce jointe de réunion, lien symbolique, dossier « ..x »', async () => {
    const { app, dir, alpha, beta, member } = await setup();
    // Modèle importé par le propriétaire.
    const src = writeDocx(join(env.root, 'Modèle.docx'), para('Modèle {{titre}}'));
    const t = await app.call('documents.importTemplate', { sourcePath: src, name: 'Modèle' });
    const tdir = join(dir, 'files', 'documents', 'modeles', t.id);
    const tfile = join(tdir, readdirSync(tdir)[0]!);
    // Réunion d'Alpha avec une pièce jointe.
    const m = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
    const pj = join(env.root, 'pj.txt');
    writeFileSync(pj, 'pièce jointe');
    await app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: pj });
    const mdir = join(dir, 'files', 'meetings', m.meeting.id);
    const mfile = join(mdir, readdirSync(mdir)[0]!);
    // Fichier de Bêta et lien symbolique hors de l'espace vers lui.
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'B' });
    mkdirSync(join(dir, 'files', 'documents', b.id), { recursive: true });
    const bf = writeDocx(join(dir, 'files', 'documents', b.id, 'b.docx'), para('Bêta {{secret_beta}}'));
    const link = join(env.root, 'lien.docx');
    symlinkSync(bf, link);
    // Dossier « ..x » dans l'espace.
    mkdirSync(join(dir, '..x'), { recursive: true });
    const dotx = writeDocx(join(dir, '..x', 'f.docx'), para('Dans l’espace {{y}}'));
    await member('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    const r = {
      openTemplate: await code(app.call('shell.openPath', { path: tfile })),
      inspectTemplate: await code(app.call('documents.inspectFile', { sourcePath: tfile })),
      openMeetingAttachment: await code(app.call('shell.openPath', { path: mfile })),
      inspectLinkToBeta: await code(app.call('documents.inspectFile', { sourcePath: link })),
      inspectDotX: await code(app.call('documents.inspectFile', { sourcePath: dotx })),
      relDotX: relativeWithin(dir, dotx),
      isWithinDotX: isWithinDirectory(dir, dotx, { strict: true }),
    };
    console.log('REVUE2-S8', JSON.stringify(r));
    // R2-K-1 (aide commune) : « ..x » est dans l'espace, hors de files/ : refus prudent ; lien vers Bêta : refusé.
    expect(r).toEqual({ openTemplate: 'UNSUPPORTED', inspectTemplate: 'OK', openMeetingAttachment: 'UNSUPPORTED', inspectLinkToBeta: 'FORBIDDEN', inspectDotX: 'FORBIDDEN', relDotX: '..x/f.docx', isWithinDotX: true });
  });

  it('S9 : chemins Windows (logique de path.win32, sans système Windows)', () => {
    const B = '01990000-0000-7000-8000-0000000000bb';
    const ws = 'C:\\Users\\Camille Martin Dupont\\Documents\\ws';
    const cases: Record<string, string> = {
      antislashEtSlash: `C:\\Users\\Camille Martin Dupont\\Documents\\ws/files\\documents/${B}\\b.docx`,
      lettreMinuscule: `c:\\users\\Camille Martin dupont\\documents\\WS\\files\\documents\\${B}\\b.docx`,
      filesMajuscules: `C:\\Users\\Camille Martin Dupont\\Documents\\ws\\FILES\\documents\\${B}\\b.docx`,
      nomCourt83: `C:\\Users\\CAMILL~1\\Documents\\ws\\files\\documents\\${B}\\b.docx`,
      prefixeLong: `\\\\?\\C:\\Users\\Camille Martin Dupont\\Documents\\ws\\files\\documents\\${B}\\b.docx`,
      partageAdmin: `\\\\localhost\\C$\\Users\\Camille Martin Dupont\\Documents\\ws\\files\\documents\\${B}\\b.docx`,
      lecteurSubst: `X:\\files\\documents\\${B}\\b.docx`,
    };
    const out = Object.entries(cases).map(([k, p]) => {
      const rel = win32.relative(win32.resolve(ws), win32.resolve(p));
      // Ancienne règle de K (supprimée en relance 3, R2-K-1), affichée pour mémoire seulement : la règle en vigueur est
      // `relativeWithin` (règle commune), qui ne s'exécute pas ici faute de système Windows (revue R3-K-6).
      const outside = !rel || rel.startsWith('..') || win32.isAbsolute(rel);
      return `ancienne règle — ${k}: rel=${JSON.stringify(rel)} → ${outside ? 'HORS de l’espace' : rel.split('\\')[0] === 'files' ? 'files/… (portée du projet)' : 'dans l’espace, prudent'}`;
    });
    console.log('REVUE2-S9\n' + out.join('\n'));
  });
});

describe('revue R2 K — voies annexes', () => {
  it('S10 : pièce jointe d’Alpha copiée depuis un fichier de Bêta (écriture sur Alpha seulement)', async () => {
    const { app, dir, alpha, beta, owner, member } = await setup();
    const m = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
    const b = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'B' });
    mkdirSync(join(dir, 'files', 'documents', b.id), { recursive: true });
    const bf = join(dir, 'files', 'documents', b.id, 'secret.txt');
    writeFileSync(bf, 'secret de Bêta');
    void owner;
    await member('Wes', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'nature', nature: 'write' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    const open = await code(app.call('shell.openPath', { path: bf }));
    const attach = await app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: bf }).then((a) => `OK (${JSON.stringify(a).slice(0, 80)})`).catch((e: PosError) => e.code);
    console.log('REVUE2-S10 Wes (Alpha) ouvre le fichier de Bêta :', open, '; le joint à une réunion d’Alpha :', attach);
    // R2-K-5 : le fichier source d'un projet non lisible est refusé ; un fichier hors de l'espace reste permis.
    expect([open, attach]).toEqual(['FORBIDDEN', 'FORBIDDEN']);
    const outside = join(env.root, 'externe.txt');
    writeFileSync(outside, 'fichier choisi');
    expect(await code(app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: outside }))).toBe('OK');
  });

  it('S11 : chemins atypiques (octet nul, relatif, vide de sens) : pas d’erreur interne', async () => {
    const { app, dir, alpha, member } = await setup();
    await member('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }], { kind: 'project', projectId: alpha.id });
    const r = {
      nul: await code(app.call('shell.openPath', { path: join(dir, 'files', 'a\u0000b') })),
      relatif: await code(app.call('shell.openPath', { path: 'files/documents/x.docx' })),
      racine: await code(app.call('shell.openPath', { path: '/' })),
      dossierEspace: await code(app.call('shell.openPath', { path: dir })),
      inspectNul: await code(app.call('documents.inspectFile', { sourcePath: join(dir, 'files', 'a\u0000b') })),
    };
    console.log('REVUE2-S11', JSON.stringify(r));
    expect(Object.values(r).every((x) => x === 'FORBIDDEN')).toBe(true);
  });
});
