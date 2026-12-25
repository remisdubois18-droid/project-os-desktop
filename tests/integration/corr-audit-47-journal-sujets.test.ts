/**
 * CORR-AUDIT-47, point 5 — le sujet des événements de commentaire, d'étiquette, de pièce jointe et de tableau, dans
 * `backup.auditQuery` (donc l'écran Journal) et dans la colonne « Élément » de l'export CSV, est le résumé français du
 * module, jamais l'identifiant technique ; le sujet des genres qui en avaient déjà un ne change pas.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { ENTITY_KIND_LABELS } from '../../src/backend/modules/backup/audit';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const PW = 'mot-de-passe-de-test';
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

it('commentaire, étiquette, pièce jointe, tableau : le Journal et le CSV disent le résumé français', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'essai.libre' });
  const card = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte' });
  const label = (await app.call('label.create', { projectId: alpha.id, name: 'Urgent', color: 'orange' })).labels[0]!;
  await app.call('label.attach', { itemId: card.id, labelId: label.id });
  await app.call('comment.add', { itemId: card.id, text: 'Bonjour' });
  const dir = join(env.root, 'sources');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'plan.pdf'), 'contenu');
  await app.call('cardfile.add', { itemId: card.id, sourcePath: join(dir, 'plan.pdf') });
  const col = (await app.call('board.createColumn', { projectId: alpha.id, viewKey: 'kanban', label: 'À faire', rank: 'K' })).columns[0]!;
  await app.call('board.placeCard', { itemId: card.id, viewKey: 'kanban', columnId: col.id });

  const page = await app.call('backup.auditQuery', { projectId: alpha.id, limit: 200 });
  const subjectOf = (kind: string, action: string) => page.events.find((e) => e.entityKind === kind && e.action === action)?.subject;
  expect(subjectOf('comment', 'comment.added')).toBe(`Commentaire ajouté sur ${card.ref}`);
  expect(subjectOf('label', 'label.attached')).toContain('Urgent');
  expect(subjectOf('card_file', 'cardfile.added')).toBe(`Pièce jointe ajoutée sur ${card.ref} : plan.pdf`);
  expect(subjectOf('board', 'board.cardPlaced')).toBe(`${card.ref} placée dans « À faire »`);
  expect(subjectOf('board', 'board.columnAdded')).toBe('Colonne « À faire » ajoutée');
  for (const e of page.events.filter((x) => ['comment', 'label', 'card_file', 'board'].includes(x.entityKind))) expect(e.subject, `${e.action}`).not.toMatch(UUID);
  // Genres qui avaient déjà un sujet : inchangé.
  expect(page.events.find((e) => e.entityKind === 'item' && e.action === 'created')?.subject).toBe(`${card.ref} « Carte »`);
  expect(page.events.find((e) => e.entityKind === 'project')?.subject).toBe('Alpha');

  const dest = join(env.root, 'journal.csv');
  await app.call('backup.auditExportCsv', { projectId: alpha.id, destination: dest, password: PW });
  const text = (await decryptPayload(dest, { password: PW })).plain.toString('utf8');
  const rows = text.trim().split('\r\n').filter((l) => /;(Commentaire|Étiquette|Pièce jointe|Tableau);/.test(l));
  expect(rows.length).toBeGreaterThanOrEqual(5);
  for (const row of rows) {
    const cells = row.split(';');
    expect(cells[6], row).not.toMatch(UUID);
  }
  expect(text).toContain(`Pièce jointe ajoutée sur ${card.ref} : plan.pdf`);
}, 60_000);

it('la colonne « Élément » ne montre jamais de code : le résumé du module pour tout genre, sinon des mots', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  // Deux gestes réels : jours de l'équipe et d'une personne, écrits au Journal sous « workcal_team » et sous le nom en minuscules.
  await app.call('workcal.setTeam', { rhythm: null, closed: [{ from: '2027-05-07', to: '2027-05-07', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });
  await app.call('workcal.setPerson', { account: null, name: 'Personne Un', rhythms: [], off: [{ from: '2027-05-10', to: '2027-05-10', part: 'day' }], worked: [] });
  const s = app.requireSession();
  const kinds = Object.keys(ENTITY_KIND_LABELS);
  s.tx(() => {
    for (const k of kinds) {
      s.record({ projectId: null, entityKind: k, entityId: `code_${k}`, action: 'avec', data: { summary: `Résumé de ${k}` } });
      s.record({ projectId: null, entityKind: k, entityId: `code_${k}`, action: 'nom', data: { name: `Nom de ${k}` } });
      s.record({ projectId: null, entityKind: k, entityId: `code_${k}`, action: 'sans', data: {} });
    }
  });
  const events = [0, 200].flatMap((offset) => app.call('backup.auditQuery', { limit: 200, offset })).map(async (p) => (await p).events);
  const all = (await Promise.all(events)).flat();
  const of = (kind: string, action: string) => all.find((e) => e.entityKind === kind && e.action === action)!.subject;
  expect(of('workcal_team', 'workcal.team_set')).toMatch(/^Jours de l’équipe : .*\+ fermeture 2027-05-07$/);
  expect(of('workcal_person', 'workcal.person_set')).toBe('Jours de travail de Personne Un modifiés (jours non travaillés)');
  expect(all.filter((e) => e.subject.includes('code_')).map((e) => `${e.entityKind} ${e.action}`)).toEqual([]);
  expect(all.filter((e) => e.subject.trim() === '')).toEqual([]);
  // Genres nommés par leur propre ligne (lien, document, méthode, Espace de travail) mis à part.
  const own = new Set(['workspace', 'link', 'document', 'method']);
  for (const k of kinds.filter((x) => !own.has(x))) {
    expect(of(k, 'avec'), k).toBe(`Résumé de ${k}`);
    expect(of(k, 'nom'), k).toBe(`Nom de ${k}`);
  }
  expect(all.find((e) => e.entityKind === 'project' && e.entityId === alpha.id)?.subject).toBe('Alpha');
});
