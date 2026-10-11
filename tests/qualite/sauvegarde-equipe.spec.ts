/**
 * Chantier Q — sauvegarde et restauration (UC-37) d'un espace **d'équipe** riche, sur une installation neuve :
 * noms accentués, pièce jointe de réunion, document importé, comptes, rôle, attribution, historique. Restauré à
 * l'identique puis comme copie ; comparaison des données, des fichiers (empreintes), des droits et de l'intégrité du
 * journal. Données fictives.
 */
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { api, apiRaw, createWorkspace, launch, sandbox } from './aides';

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

interface Snapshot {
  projects: string[];
  items: string[];
  accounts: string[];
  roles: string[];
  assignments: number;
  attachment: { fileName: string; sha: string };
  document: { title: string; sha: string };
  projectHistory: number;
}

async function snapshot(page: Page, projectName: string): Promise<Snapshot> {
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', undefined);
  const project = projects.find((p) => p.name === projectName)!;
  const items = await api<{ id: string; ref: string; title: string; typeKey: string }[]>(page, 'items.list', { projectId: project.id });
  const meeting = items.find((i) => i.typeKey === 'reunion')!;
  const detail = await api<{ attachments: { fileName: string; absolutePath: string }[] }>(page, 'meetings.get', { meetingId: meeting.id });
  const docs = await api<{ item: { id: string; title: string } }[]>(page, 'documents.list', { projectId: project.id });
  const doc = await api<{ versions: { absolutePath: string }[] }>(page, 'documents.get', { documentId: docs[0]!.item.id });
  const history = await api<unknown[]>(page, 'history.list', { projectId: project.id, limit: 500 });
  const att = detail.attachments[0]!;
  return {
    projects: projects.map((p) => p.name).sort(),
    items: items.map((i) => `${i.ref} ${i.title}`).sort(),
    accounts: (await api<{ name: string }[]>(page, 'access.accounts', undefined)).map((a) => a.name).sort(),
    roles: (await api<{ name: string }[]>(page, 'access.roles', undefined)).map((r) => r.name).sort(),
    assignments: (await api<unknown[]>(page, 'access.assignments', undefined)).length,
    attachment: { fileName: att.fileName, sha: sha(att.absolutePath) },
    document: { title: docs[0]!.item.title, sha: sha(doc.versions[0]!.absolutePath) },
    projectHistory: history.length,
  };
}

test('espace d’équipe riche : sauvegarde, restauration à l’identique et comme copie sur une installation neuve', async () => {
  const s1 = sandbox();
  const piece = join(s1.root, 'Pièce jointe — séance été.txt');
  writeFileSync(piece, 'Support présenté en séance : « œuvre », 12 €.\n');
  const note = join(s1.root, 'Note de cadrage déjà rédigée.txt');
  writeFileSync(note, 'Objectif : moderniser l’accueil.\n');
  const archive = join(s1.root, 'Sauvegarde équipe.posbackup');
  // CH-85 : une sauvegarde « .posbackup » est toujours chiffrée — mot de passe exigé à la création, à
  // l'inspection et à la restauration (aucun secret réel, jetable propre au test).
  const mdp = 'mot-de-passe-qualite-jetable-0123456789';

  // 1. Espace d'équipe riche sur l'installation 1.
  let { app, page } = await launch(s1);
  await createWorkspace(page, s1, 'Équipe sauvegarde', 'Camille');
  await api(page, 'methods.importDefinition', { definition: documentsSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Été — Œuvres', methodKey: 'exemple.simple_documents' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Préparer l’état des lieux', fields: { echeance: '2026-10-15', responsable: 'Zoé' } });
  const meeting = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'reunion', title: 'Comité « été »', fields: { date_reunion: '2026-10-20' } });
  await api(page, 'meetings.addAttachment', { meetingId: meeting.id, sourcePath: piece });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: note, title: 'Note de cadrage' });
  const camille = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecteur du projet', fromPreset: 'observateur' });
  await api(page, 'access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: project.id } });
  const before = await snapshot(page, 'Été — Œuvres');
  await api(page, 'backup.create', { destination: archive, password: mdp });
  await api(page, 'backup.inspect', { path: archive, password: mdp }); // lève une erreur si l'archive est invalide
  await app.close();

  // 2. Installation neuve : restauration à l'identique, ouverture, comparaison.
  const s2 = sandbox();
  ({ app, page } = await launch(s2));
  const same = join(s2.workspaces, 'Équipe restaurée');
  await api(page, 'backup.restore', { path: archive, directory: same, password: mdp });
  await api(page, 'workspace.open', { directory: same });
  const status = await api<{ team: boolean; currentAccount: { name: string } | null; selectableAccounts: { id: string; name: string }[] }>(page, 'access.status', undefined);
  expect(status.team).toBe(true);
  console.log('Compte courant après restauration sur un poste neuf :', JSON.stringify(status.currentAccount));
  await api(page, 'access.selectAccount', { accountId: camille.id });
  expect(await snapshot(page, 'Été — Œuvres')).toEqual({ ...before, projectHistory: expect.any(Number) });
  const after = await snapshot(page, 'Été — Œuvres');
  expect(after.projectHistory).toBeGreaterThanOrEqual(before.projectHistory);
  expect((await api<{ ok: boolean; missing: number }>(page, 'backup.auditIntegrity', undefined))).toMatchObject({ ok: true, missing: 0 });
  // Droits restaurés : Bob lit, n'écrit pas.
  await api(page, 'access.selectAccount', { accountId: bob.id });
  expect((await api<{ name: string }[]>(page, 'projects.list', undefined)).map((p) => p.name)).toEqual(['Été — Œuvres']);
  expect(await apiRaw(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Écrit par Bob' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  await api(page, 'access.selectAccount', { accountId: camille.id });

  // 3. Restauration comme copie : nouvel identifiant d'espace, même contenu, mêmes droits.
  const copyDir = join(s2.workspaces, 'Équipe copie');
  const firstId = (await api<{ id: string }>(page, 'workspace.current', undefined)).id;
  await api(page, 'backup.restore', { path: archive, directory: copyDir, password: mdp, copy: { name: 'Équipe sauvegarde (copie)' } });
  await api(page, 'workspace.open', { directory: copyDir });
  const current = await api<{ id: string; name: string }>(page, 'workspace.current', undefined);
  expect(current.id).not.toBe(firstId);
  expect(current.name).toBe('Équipe sauvegarde (copie)');
  const copyStatus = await api<{ team: boolean; currentAccount: { name: string } | null }>(page, 'access.status', undefined);
  expect(copyStatus.team).toBe(true);
  await api(page, 'access.selectAccount', { accountId: camille.id });
  const copied = await snapshot(page, 'Été — Œuvres');
  expect({ ...copied, projectHistory: 0 }).toEqual({ ...before, projectHistory: 0 });
  expect((await api<{ ok: boolean }>(page, 'backup.auditIntegrity', undefined)).ok).toBe(true);
  await api(page, 'access.selectAccount', { accountId: bob.id });
  expect(await apiRaw(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Écrit par Bob (copie)' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  await app.close();
});
