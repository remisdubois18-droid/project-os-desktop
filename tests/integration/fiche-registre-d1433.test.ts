/** D-1433 (UC-37) : la fiche du registre écrite depuis un vrai Espace de travail : ce qui est gardé, ce qui est réglé, aucun nom de personne. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { ZipReader } from '../../src/backend/util/zip';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  // La sauvegarde programmée se lit avec l'état du coffre, servi par l'application de bureau.
  app = env.makeApp({ vault: new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(true) }) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace neutre' });
});
afterEach(() => env.cleanup());

const write = async (name: string) => {
  const r = await app.call('retention.exportRegister', { targetPath: join(env.root, name) });
  const zip = ZipReader.open(r.path);
  try {
    const xml = zip.read(zip.entries.find((e) => e.name === 'word/document.xml')!).toString('utf8');
    return { ...r, text: xml.replace(/<\/w:p>/g, '\n').split(/<[^>]+>/).join('').replace(/&amp;/g, '&') };
  } finally {
    zip.close();
  }
};

it('espace vide, puis rempli : la fiche suit les données et les réglages', async () => {
  const before = await write('avant');
  expect(before.path.endsWith('avant.docx')).toBe(true);
  expect(before.text).toContain('Espace neutre');
  for (const absent of ['Invités à un événement', 'Contacts des fournisseurs', 'Personnes qui ont répondu', '6 mois']) expect(before.text).not.toContain(absent);

  await app.call('methods.importDefinition', { definition: METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.evenement').at(-1)!.definition });
  const { id: projectId } = await app.call('projects.create', { name: 'Fête', methodKey: 'pret.evenement' });
  await app.call('items.create', { projectId, typeKey: 'invite', title: 'Invité', fields: { nom: 'Quetzal Dupont', courriel: 'qd77@exemple.test' } });
  await app.call('suppliers.add', { name: 'Société Q', contact: 'Quentin Exemple', otherNames: [], address: '', phone: '', email: '', notes: '' });
  await app.call('retention.setOldData', { kind: 'guests', months: 6 });
  await app.call('recordings.setRetention', { kind: 'audio', days: 90, justification: 'Compte rendu' });
  const preview = await app.call('retention.preview', { years: 5, mode: 'announce' });
  await app.call('retention.setRule', { years: 5, mode: 'announce', fingerprint: preview.fingerprint });
  await app.call('cardfile.setPhotoPlace', { keep: true });

  // Un chemin peut porter le nom d'une personne : la fiche dit la nature du lieu.
  const copies = join(env.root, 'Quetzal Dupont');
  mkdirSync(copies);
  await app.call('backup.scheduleSet', { destination: copies, rhythm: { kind: 'daily', time: '12:00' }, keep: 5, password: 'mot de passe des copies' });
  await app.call('workspace.setPassword', { password: 'mot de passe de l’espace' });
  await app.call('workspace.rememberOnStation', { remember: true, password: 'mot de passe de l’espace' });

  const after = await write('apres.docx');
  for (const said of ['Invités à un événement', 'Contacts des fournisseurs', 'organiser un événement', '6 mois après le dernier jour du programme', '90 jours', '5 ans après la clôture', 'Le lieu de la prise de vue reste', 'Chaque jour, [où : disque', '[Cet ordinateur retient le mot de passe']) expect(after.text).toContain(said);
  for (const name of ['Quetzal', 'qd77', 'Quentin', 'Société Q', 'Fête']) expect(after.text).not.toContain(name);
  expect(after.blanks).toBeGreaterThan(0);
  // Un fichier déjà là n'est remplacé qu'avec l'accord de la personne ; jamais dans l'Espace de travail.
  await expect(app.call('retention.exportRegister', { targetPath: after.path })).rejects.toMatchObject({ code: 'CONFLICT' });
  expect(await app.call('retention.exportRegister', { targetPath: after.path, overwrite: true })).toMatchObject({ replaced: true });
  await expect(app.call('retention.exportRegister', { targetPath: join(env.workspacesDir, 'ws', 'fiche.docx') })).rejects.toMatchObject({ code: 'VALIDATION' });
});

it('D-1521 : corbeille, fournisseur d’un projet, journal de chantier et demandeur sont dits, sans aucun nom', async () => {
  const projectWith = async (key: string, name: string) => {
    await app.call('methods.importDefinition', { definition: METHOD_LIBRARY.filter((e) => e.definition.key === key).at(-1)!.definition });
    return (await app.call('projects.create', { name, methodKey: key })).id;
  };
  const LINES = ['Invités à un événement', 'Contacts des fournisseurs', 'Personnes citées dans un journal de chantier', 'Demandeurs et commanditaires du portefeuille'];
  const party = await projectWith('pret.evenement', 'Fête');
  const guest = await app.call('items.create', { projectId: party, typeKey: 'invite', title: 'Invité', fields: { nom: 'Quetzal Dupont' } });
  await app.call('items.delete', { id: guest.id, rev: guest.rev });
  const early = (await write('tôt')).text;
  expect(early).toContain(LINES[0]);
  for (const absent of LINES.slice(1)) expect(early).not.toContain(absent);
  expect(early).toContain('aucune n’est demandée');

  const works = await projectWith('pret.travaux', 'Halle');
  await app.call('items.create', { projectId: works, typeKey: 'fournisseur', title: 'Société Q', fields: {} });
  await app.call('items.create', { projectId: works, typeKey: 'journee_chantier', title: 'Journée', fields: { jour: '2031-02-03', incidents: 'Chute sans gravité' } });
  await app.call('portfolio.createRequest', { title: 'Refaire la toiture', requester: 'Quentin Exemple' });
  const late = (await write('tard')).text;
  for (const said of LINES) expect(late).toContain(said);
  expect(late).not.toContain('aucune n’est demandée');
  for (const name of ['Quetzal', 'Société Q', 'Quentin', 'Chute', 'toiture', 'Halle']) expect(late).not.toContain(name);

  // Effacé pour de bon, l'invité ne fait plus sa ligne ; un projet à la corbeille compte encore.
  await app.call('trash.purge', { projectId: party, targets: [{ kind: 'item', id: guest.id }] });
  await app.call('projects.delete', { id: works, rev: (await app.call('projects.get', { id: works })).project.rev });
  const end = (await write('fin')).text;
  expect(end).not.toContain(LINES[0]);
  for (const said of LINES.slice(1)) expect(end).toContain(said);
});
