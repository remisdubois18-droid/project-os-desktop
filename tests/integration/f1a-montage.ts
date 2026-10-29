/**
 * F1A — montage commun des essais du fichier du projet : des espaces individuels réels (une application backend chacun, ses
 * propres réglages, son profil et son dossier), un jeu « Déménagement » qui touche chaque famille de tables reprises, et des
 * aides de comparaison. Statut maximal de la preuve : « intégré (Linux), postes simulés » (deux applications dans un même
 * processus, aucun vrai partage réseau).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Db } from '../../src/backend/db/sqlite';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

export { testEnv };
export type { TestEnv };

export const METHOD_KEY = 'exemple.demenagement';

/** Méthode simple + budget et charge d'exemple (capacités de ressource) : la méthode du jeu d'essai. */
export function demenagementMethod(): MethodDefinition {
  return { ...withRecommendedFinance(simpleMethod), key: METHOD_KEY, version: '1.0.0', name: 'Méthode simple — déménagement (essai)' };
}

/** Une application neuve, profil `userName`, avec son espace individuel `name`. */
export async function poste(env: TestEnv, userName: string, name = `Espace de ${userName}`): Promise<{ app: BackendApp; directory: string }> {
  const app = env.makeApp({ settingsDir: join(env.root, `reglages-${userName}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: userName });
  const directory = join(env.root, 'espaces', userName);
  await app.call('workspace.create', { directory, name });
  await app.call('methods.importDefinition', { definition: demenagementMethod() });
  return { app, directory };
}

export const sql = <T>(x: BackendApp, query: string, ...args: unknown[]): T[] => x.requireSession().db.all<T>(query, ...args);
export const sha = (text: string | Buffer): string => createHash('sha256').update(text).digest('hex');

/** Empreinte de toutes les tables de l'espace (hors tables internes de SQLite), dans un ordre stable. */
export function spaceFingerprint(db: Db, except: readonly string[] = []): string {
  const h = createHash('sha256');
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);
  for (const t of tables) {
    if (except.includes(t)) continue;
    h.update(`#${t}\n`);
    for (const row of db.all(`SELECT * FROM "${t}" ORDER BY rowid`)) h.update(JSON.stringify(row) + '\n');
  }
  return h.digest('hex');
}

export interface Seed {
  projectId: string;
  otherId: string;
  items: { a1: string; a2: string; decision: string; meeting: string; document: string; doomed: string; other: string; withFile: string };
  documentVersions: string[];
  ids: Record<string, string>;
}

/**
 * Jeu « Déménagement » : deux projets de la même méthode ; chacun des ensembles de lignes que le fichier doit reprendre ou
 * laisser (liens, réunion, comptes rendus, commentaires, étiquettes, tableau, liste à cocher, pièce de carte, document à deux
 * versions, élément supprimé, budget à capacité, lot d'import, migration de méthode, messagerie, texte parlé, ancienne citation).
 */
export async function seedDemenagement(a: BackendApp, env: TestEnv): Promise<Seed> {
  const call = a.call.bind(a) as (m: string, p?: unknown) => Promise<any>;
  const src = join(env.root, 'sources');
  mkdirSync(src, { recursive: true });
  const project = await call('projects.create', { name: 'Déménagement', code: 'DEM', methodKey: METHOD_KEY });
  const other = await call('projects.create', { name: 'Autre chantier', code: 'AUT', methodKey: METHOD_KEY });
  const projectId = project.id as string;
  const mk = async (typeKey: string, title: string, fields: Record<string, unknown> = {}, pid = projectId) =>
    (await call('items.create', { projectId: pid, typeKey, title, fields })).id as string;
  const a1 = await mk('action', 'Réserver le camion', { responsable: 'Paul', charge: 2 });
  const a2 = await mk('action', 'Emballer la cuisine', { responsable: 'Marie', charge: 3 });
  const decision = await mk('decision', 'Choisir le déménageur');
  const meeting = (await call('meetings.schedule', { projectId, title: 'Point déménagement', date: '2026-11-03' })).meeting.id as string;
  const doomed = await mk('action', 'Tâche à supprimer');
  const otherItem = await mk('action', 'Louer un garde-meuble', {}, other.id);
  const withFile = await mk('action', 'Préparer les cartons');
  const link = await call('links.create', { projectId, fromId: a1, toId: a2, kind: 'depends_on' });
  await call('links.create', { projectId, fromId: a2, toId: otherItem, kind: 'depends_on' });
  await call('proposals.create', { projectId, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Prévenir le voisin' } });
  // Réunion : ordre du jour, participants, brouillon de compte rendu.
  const agenda = await call('meetings.addAgendaPoint', { meetingId: meeting, title: 'Calendrier' });
  await call('meetings.addParticipant', { meetingId: meeting, name: 'Marie', attendance: 'present' });
  const draft = await call('meetings.generateMinutes', { meetingId: meeting });
  await call('meetings.saveMinutesDraft', { meetingId: meeting, rev: 1, sections: draft.sections.map((x: { key: string; body: string }) => ({ key: x.key, body: x.body })) });
  // Commentaire, étiquette, tableau avec limite, liste à cocher, pièce de carte.
  await call('comment.add', { itemId: a1, text: 'Penser à vérifier le contrat.' });
  const label = await call('label.create', { projectId, name: 'Urgent', color: 'rouge' });
  await call('label.attach', { itemId: a1, labelId: (label.labels ?? [])[0]?.id });
  await call('board.setDisplay', { projectId, viewKey: 'kanban', stateKey: 'a_faire', label: 'Pour demain' });
  await call('board.setLimit', { projectId, viewKey: 'kanban', columnKey: 'a_faire', limit: 5 });
  await call('checklist.add', { itemId: a2, text: 'Scotch' });
  const file = join(src, 'liste.txt');
  writeFileSync(file, 'cartons, scotch\n');
  await call('cardfile.add', { itemId: withFile, sourcePath: file });
  // Document à deux versions.
  const f1 = join(src, 'plan-v1.txt');
  const f2 = join(src, 'plan-v2.txt');
  writeFileSync(f1, 'Plan version un\n');
  writeFileSync(f2, 'Plan version deux\n');
  const doc = await call('documents.importFile', { projectId, typeKey: 'document', sourcePath: f1, title: 'Plan du camion' });
  const docId = (doc.document?.item?.id ?? doc.item?.id ?? doc.id) as string;
  await call('documents.importVersion', { documentId: docId, sourcePath: f2 });
  // Budget : une capacité de ressource.
  await call('finance.setCapacity', { projectId, resource: 'Claire', capacity: 2 });
  // Élément supprimé logiquement.
  const dm = await call('items.get', { id: doomed });
  await call('items.delete', { id: doomed, rev: dm.rev });
  void agenda;
  return {
    projectId,
    otherId: other.id as string,
    items: { a1, a2, decision, meeting, document: docId, doomed, other: otherItem, withFile },
    documentVersions: [],
    ids: { link: link.id as string, newId: newId() },
  };
}

/** Projet de la méthode « Tableau libre » : colonnes libres et cartes placées (tables `board_columns` et `board_placements`). */
export async function seedTableauLibre(a: BackendApp): Promise<{ projectId: string; cardId: string; columnId: string }> {
  const call = a.call.bind(a) as (m: string, p?: unknown) => Promise<any>;
  const project = await call('projects.create', { name: 'Tableau des courses', methodKey: 'builtin.board' });
  const card = await call('items.create', { projectId: project.id, typeKey: 'carte', title: 'Acheter du scotch' }).catch(async () => {
    const m = await call('methods.get', { key: 'builtin.board', version: project.methodVersion });
    return call('items.create', { projectId: project.id, typeKey: m.definition.objectTypes[0].key, title: 'Acheter du scotch' });
  });
  const board = await call('board.createColumn', { projectId: project.id, viewKey: 'kanban', label: 'À acheter', rank: 'V' });
  await call('board.placeCard', { itemId: card.id, viewKey: 'kanban', columnId: board.columns[0].id });
  return { projectId: project.id as string, cardId: card.id as string, columnId: board.columns[0].id as string };
}

export const OLD_CITATION = 'à 14 h nous avons dit que le directeur partait en mars';
export const SPOKEN_TEXT = 'TEXTE-PARLE-CONFIDENTIEL';
export const MAIL_SUBJECT = 'SUJET-MESSAGERIE-DU-PROJET';

export interface Extras {
  batchId: string;
  mailAccountId: string;
  spokenMeetingId: string;
  citedProposalId: string;
  migratedProjectId: string;
  phasesProjectId: string;
}

/**
 * Lignes que le fichier doit **exclure ou transformer** : lot d'import à chemin propre au poste, messagerie du projet, brouillon
 * qui reprend du texte parlé, proposition tirée d'une transcription **purgée** qui garde une ancienne citation en clair,
 * projet dont la méthode a été migrée, projet par phases (phases, jalon décidé, référence de comparaison).
 */
export async function seedExtras(a: BackendApp, s: Seed): Promise<Extras> {
  const call = a.call.bind(a) as (m: string, p?: unknown) => Promise<any>;
  const db = a.requireSession().db;
  const now = '2026-10-20T10:00:00.000Z';
  // Lot d'import (chemin propre au poste), correspondance et ligne.
  const batchId = newId();
  db.run(
    `INSERT INTO import_batches (id, project_id, kind, type_key, file_name, file_sha256, size, encoding, delimiter, stored_path, settings, counts, created_at, created_by)
     VALUES (?, ?, 'items', 'action', 'taches.csv', ?, 10, 'utf-8', ';', ?, '{}', '{"created":1}', ?, 'Paul')`,
    batchId, s.projectId, sha('x'), `files/imports/${batchId}/taches.csv`, now,
  );
  db.run(`INSERT INTO import_mappings (id, project_id, type_key, name, entries, value_mappings, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'action', 'Ma correspondance', '[]', '{}', ?, 'Paul', ?, 'Paul')`, newId(), s.projectId, now, now);
  db.run(`INSERT INTO import_rows (batch_id, row_index, line, outcome, item_id, item_ref, item_rev, title) VALUES (?, 0, 2, 'created', ?, 'A-1', 1, 'Réserver le camion')`, batchId, s.items.a1);
  // Messagerie du projet (portée projet, mais adresses, objets et destinataires ne voyagent pas).
  const mailAccountId = newId();
  db.run(`INSERT INTO connector_mail_accounts (id, project_id, label, imap, smtp, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'Boîte du déménagement', '{"host":"imap.exemple.test"}', '{"host":"smtp.exemple.test"}', 1, ?, 'Paul', ?, 'Paul')`, mailAccountId, s.projectId, now, now);
  db.run(`INSERT INTO connector_mail_sends (id, account_id, at, by_name, recipients, subject, body_sha256, size, outcome) VALUES (?, ?, ?, 'Paul', '["marie@exemple.test"]', ?, ?, 10, 'sent')`, newId(), mailAccountId, now, MAIL_SUBJECT, sha('corps'));
  // Réunion dont le brouillon reprend du texte parlé.
  const spoken = (await call('meetings.schedule', { projectId: s.projectId, title: 'Réunion enregistrée', date: '2026-11-04' })).meeting.id as string;
  db.run(
    `INSERT INTO meeting_minutes_drafts (meeting_id, meeting_type, sections, generated_at, updated_at, updated_by, rev) VALUES (?, 'generique', ?, ?, ?, 'Paul', 1)`,
    spoken, JSON.stringify([{ key: '_texte_parle', title: 'Texte parlé', body: SPOKEN_TEXT }]), now, now,
  );
  db.run(`INSERT INTO meeting_minutes_choice (meeting_id, drafted_mode, drafted_spoken, updated_at, updated_by) VALUES (?, 'transcription', 1, ?, 'Paul')`, spoken, now);
  // Proposition d'origine enregistrement dont la transcription a été purgée : l'ancienne citation reste dans `proposals`.
  const oldExcerpt = `Assistant « Assistant de réunion » (Prestataire, modèle m1) — « ${OLD_CITATION} »`;
  const cited = await call('proposals.create', { projectId: s.projectId, sourceKind: 'ai', sourceId: spoken, sourceExcerpt: oldExcerpt, targetTypeKey: 'action', payload: { title: 'Annoncer le départ' } });
  const consentId = newId();
  const recordingId = newId();
  const transcriptId = newId();
  db.run(`INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, data_sent, at, by_name) VALUES (?, ?, ?, 'recording', 'granted', 1, '[]', ?, 'Paul')`, consentId, spoken, s.projectId, now);
  db.run(`INSERT INTO recordings (id, meeting_id, project_id, consent_id, file_path, file_name, mime_type, size, sha256, created_at, created_by, audio_deleted_at, audio_deleted_by) VALUES (?, ?, ?, ?, 'files/recordings/x.webm', 'x.webm', 'audio/webm', 1, ?, ?, 'Paul', ?, 'Paul')`, recordingId, spoken, s.projectId, consentId, sha('audio'), now, now);
  db.run(`INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by, deleted_at, deleted_by) VALUES (?, ?, ?, ?, 1, '', '[]', 'Prestataire', 'm1', 'distant', ?, ?, 0, ?, 'Paul', ?, 'Paul')`, transcriptId, recordingId, spoken, s.projectId, consentId, sha(''), now, now);
  db.run(`INSERT INTO recording_extractions (id, transcript_id, text_sha256, run_id, proposal_ids, at, by_name) VALUES (?, ?, ?, ?, ?, ?, 'Paul')`, newId(), transcriptId, sha(''), newId(), JSON.stringify([cited.id]), now);
  // Projet dont la méthode a été migrée.
  const migrated = await call('projects.create', { name: 'Projet migré', code: 'MIG', methodKey: 'builtin.simple', methodVersion: '1.3.0' });
  await call('items.create', { projectId: migrated.id, typeKey: 'action', title: 'Avant la migration' });
  const m = await call('projects.migrate', { id: migrated.id, rev: migrated.rev, toVersion: '1.6.0' });
  await call('items.create', { projectId: migrated.id, typeKey: 'action', title: 'Après la migration' });
  void m;
  // Projet par phases.
  const phased = await call('projects.create', { name: 'Projet par phases', code: 'PHA', methodKey: 'builtin.phases' });
  const overview = await call('phases.overview', { projectId: phased.id });
  const phaseKey = (overview.phases?.[0]?.key ?? overview.phases?.[0]?.phase?.key) as string;
  await call('phases.plan', { projectId: phased.id, phaseKey, plannedEnd: '2026-12-01' });
  const fresh = await call('projects.get', { id: phased.id });
  await call('phases.decide', { projectId: phased.id, rev: fresh.project.rev, phaseKey, kind: 'rejected', comment: 'Pas prêt' });
  await call('baselines.capture', { projectId: phased.id, label: 'Constat initial' });
  return { batchId, mailAccountId, spokenMeetingId: spoken, citedProposalId: cited.id as string, migratedProjectId: migrated.id as string, phasesProjectId: phased.id as string };
}
