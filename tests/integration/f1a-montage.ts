/**
 * F1A — montage commun des essais du fichier du projet : des espaces individuels réels (une application backend chacun, ses
 * propres réglages, son profil et son dossier), un jeu « Déménagement » qui touche chaque famille de tables reprises, et des
 * aides de comparaison. Statut maximal de la preuve : « intégré (Linux), postes simulés » (deux applications dans un même
 * processus, aucun vrai partage réseau).
 */
import { createHash, sign } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Db } from '../../src/backend/db/sqlite';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
// Base figée sans budget (D-393 : la 1.12.0 en porte un, que l'exemple recommandé ne remplace pas).
import { simpleMethod_1_11_0 as simpleMethod } from '../../src/core/methods/builtin/simple-1.11.0';
import { newId } from '../../src/core/domain/ids';
import { MemorySecretStore, type SecretStore } from '../../src/backend/app/secrets';
import { makeJudge } from '../../src/backend/modules/projectfile/judge';
import { PROJECT_SIGNATURE_ALGORITHM, PROJECT_SIGNATURE_VERSION } from '../../src/core/contracts/project-signature';
import { signedMessage } from '../../src/core/domain/project-signature';
import { ensureOwnSigner, readOwnSigner } from '../../src/backend/modules/projectfile/signature';
import { testEnv, type TestEnv } from '../helpers/backend';

export { testEnv };
export type { TestEnv };

export const METHOD_KEY = 'exemple.demenagement';

/** Méthode simple + budget et charge d'exemple (capacités de ressource) : la méthode du jeu d'essai. */
export function demenagementMethod(): MethodDefinition {
  return { ...withRecommendedFinance(simpleMethod), key: METHOD_KEY, version: '1.0.0', name: 'Méthode simple — déménagement (essai)' };
}

/**
 * Postes créés par `poste` dans un même environnement d'essai : chacun reconnaît les autres par le **vrai** geste
 * (`projectfile.recognize` sur un fichier de présentation signé), comme des collègues qui se sont déjà reconnus. Les essais de la
 * signature (f1b-*) créent leurs postes eux-mêmes et décident qui reconnaît qui.
 */
const colleagues = new Map<string, Array<{ app: BackendApp; secrets: SecretStore; name: string }>>();

/**
 * Une application neuve, profil `userName`, avec son espace individuel `name`. Son coffre mémoire est passé **explicitement**
 * (`secrets`) pour que l'aide d'essai atteigne le sceau du poste : resigner un fichier forgé, lire son identité.
 */
export async function poste(env: TestEnv, userName: string, name = `Espace de ${userName}`): Promise<{ app: BackendApp; directory: string; secrets: MemorySecretStore }> {
  const secrets = new MemorySecretStore();
  const app = env.makeApp({ settingsDir: join(env.root, `reglages-${userName}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: userName, secrets });
  const directory = join(env.root, 'espaces', userName);
  await app.call('workspace.create', { directory, name, password: 'essai-chiffrement', rememberOnStation: true });
  await app.call('methods.importDefinition', { definition: demenagementMethod() });
  const known = colleagues.get(env.root) ?? [];
  for (const other of known) {
    try {
      other.app.requireSession();
    } catch {
      continue; // le poste d'un autre essai du même fichier a fermé son espace : il ne reconnaît plus personne
    }
    // Un collègue passé en espace d'équipe (ou sans la permission de reconnaître) ne reconnaît personne : l'essai qui le fait n'en dépend pas.
    await introduce({ app, secrets }, userName, other.app, env).catch(() => undefined);
    await introduce(other, other.name, app, env).catch(() => undefined);
  }
  if (known.length === 0) forgeSecrets = secrets; // le premier poste d'un essai est l'auteur des fichiers forgés
  colleagues.set(env.root, [...known, { app, secrets, name: userName }]);
  return { app, directory, secrets };
}

export const sql = <T>(x: BackendApp, query: string, ...args: unknown[]): T[] => x.requireSession().db.all<T>(query, ...args);
export const sha = (text: string | Buffer): string => createHash('sha256').update(text).digest('hex');

/** Empreinte de toutes les tables de l'espace (hors tables internes de SQLite), dans un ordre stable. */
export function spaceFingerprint(db: Db, except: readonly string[] = []): string {
  const h = createHash('sha256');
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);
  for (const t of tables) {
    // La chaîne du Journal (D-397) suit `events` : un événement écrit en plus y ajoute son maillon.
    if (except.includes(t) || (t === 'event_chain' && except.includes('events'))) continue;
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
  // Colonnes libres (K-LIBRE) : la première colonne du tableau est renommée, puis reçoit une limite de cartes.
  const board = await call('board.get', { projectId, viewKey: 'kanban' });
  const firstColumn = board.columns[0];
  await call('board.updateColumn', { projectId, id: firstColumn.id, label: 'Pour demain' });
  await call('board.setLimit', { projectId, viewKey: 'kanban', columnKey: firstColumn.id, limit: 5 });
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
  const phased = await call('projects.create', { name: 'Projet par étapes', code: 'PHA', methodKey: 'builtin.phases' });
  const overview = await call('phases.overview', { projectId: phased.id });
  const phaseKey = (overview.phases?.[0]?.key ?? overview.phases?.[0]?.phase?.key) as string;
  await call('phases.plan', { projectId: phased.id, phaseKey, plannedEnd: '2026-12-01', previousPlannedEnd: null });
  const fresh = await call('projects.get', { id: phased.id });
  await call('phases.decide', { projectId: phased.id, rev: fresh.project.rev, phaseKey, kind: 'rejected', comment: 'Pas prêt' });
  await call('baselines.capture', { projectId: phased.id, label: 'Constat initial' });
  return { batchId, mailAccountId, spokenMeetingId: spoken, citedProposalId: cited.id as string, migratedProjectId: migrated.id as string, phasesProjectId: phased.id as string };
}

/* ------------------------------------------------------------------ Fichiers forgés ------------------------- */

export interface Split {
  header: any;
  body: any;
  bodyText: string;
}

export function splitFile(bytes: Buffer): Split {
  const eol = bytes.indexOf(10);
  const bodyText = bytes.subarray(eol + 1).toString('utf8');
  return { header: JSON.parse(bytes.subarray(0, eol).toString('utf8')), body: JSON.parse(bodyText), bodyText };
}

/**
 * Coffre du poste qui signe les fichiers forgés des essais (F1B) : celui de l'auteur du kit en cours. Sans lui, un fichier forgé
 * n'a pas de signature (donc `unsigned`) : c'est voulu pour les essais qui ne cherchent pas la signature.
 */
let forgeSecrets: SecretStore | null = null;
export const setForgeSigner = (secrets: SecretStore | null): void => {
  forgeSecrets = secrets;
};

/** Resigne un en-tête (objet) avec le sceau d'un coffre simulé. Le membre `signature` existant est écarté. */
export function resignHeader(header: Record<string, any>, secrets: SecretStore): Record<string, any> {
  const r0 = readOwnSigner(secrets);
  if (r0.state === 'none') ensureOwnSigner(secrets, () => '2026-10-30T09:00:00.000Z');
  const r = readOwnSigner(secrets);
  if (r.state !== 'ready') throw new Error('Ce poste simulé n’a pas de sceau utilisable.');
  const { signature: _drop, ...rest } = header;
  void _drop;
  const sig = sign(null, Buffer.from(signedMessage(rest), 'utf8'), r.signer.privateKey);
  return { ...rest, formatVersion: rest.formatVersion === 1 ? 2 : rest.formatVersion, signature: { v: PROJECT_SIGNATURE_VERSION, alg: PROJECT_SIGNATURE_ALGORITHM, publicKey: r.signer.publicKeyDer.toString('base64'), signature: sig.toString('base64') } };
}

/** Jugement d'un poste simulé (pour lire un fichier avec `readProjectFile`) : sa clé, ses personnes reconnues. */
export const judgeOf = (x: { app: BackendApp; secrets: SecretStore }) => makeJudge(x.app.requireSession(), x.secrets);

/**
 * Réécrit un fichier : longueur et code de contrôle du corps recalculés pour que l'intégrité passe, puis (si un poste signataire
 * est réglé par `setForgeSigner`) l'en-tête est **resigné** : le fichier forgé reste un fichier signé par un poste reconnu.
 */
export function joinFile(header: any, bodyText: string): Buffer {
  const body = Buffer.from(bodyText, 'utf8');
  const raw = { ...header, body: { bytes: body.length, sha256: sha(body) } };
  const h = forgeSecrets ? resignHeader(raw, forgeSecrets) : raw;
  return Buffer.concat([Buffer.from(JSON.stringify(h), 'utf8'), Buffer.from('\n'), body]);
}

/** Fichier bien formé mais forgé : `mutate` change le corps (et l'en-tête) ; comptages et tête d'historique sont recalculés. */
export function forge(bytes: Buffer, mutate: (body: any, header: any) => void, opts: { recount?: boolean } = {}): Buffer {
  const { header, body } = splitFile(bytes);
  mutate(body, header);
  if (opts.recount !== false) {
    header.counts = Object.fromEntries(body.tables.map((t: any) => [t.name, t.rows.length]));
    const events = body.tables.find((t: any) => t.name === 'events');
    const last = events?.rows[events.rows.length - 1];
    header.history = { events: events?.rows.length ?? 0, head: last ? { eventId: last[events.columns.indexOf('id')], at: last[events.columns.indexOf('at')] } : null };
    body.meta = { project: header.project, migrations: header.schema.migrations, history: header.history, counts: header.counts };
  }
  return joinFile(header, JSON.stringify(body));
}

/** Fichier forgé au niveau du texte du corps (clés `__proto__`, JSON invalide…). */
export function forgeText(bytes: Buffer, mutate: (text: string) => string): Buffer {
  const { header, bodyText } = splitFile(bytes);
  return joinFile(header, mutate(bodyText));
}

export const table = (body: any, name: string): { columns: string[]; rows: any[][] } => body.tables.find((t: any) => t.name === name);
export const cell = (t: { columns: string[]; rows: any[][] }, row: number, column: string): any => t.rows[row]![t.columns.indexOf(column)];
export const setCell = (t: { columns: string[]; rows: any[][] }, row: number, column: string, value: unknown): void => {
  t.rows[row]![t.columns.indexOf(column)] = value;
};

/* ------------------------------------------------------------------ Monde « fichier reçu » ----------------- */

export const HOSTILE_CANARY = 'CANARI-HOSTILE-4242';

/**
 * Présentation réelle entre deux postes : l'expéditeur crée son sceau, signe un fichier de présentation (en-tête seul, hors du
 * dossier partagé), et le destinataire le reconnaît par le **vrai** geste `projectfile.recognize`. Jamais une écriture directe
 * de la table. L'espace de l'expéditeur n'est pas touché (aucun projet créé).
 */
export async function introduce(from: { app: BackendApp; secrets: SecretStore }, fromName: string, to: BackendApp, env: TestEnv): Promise<void> {
  const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
  await call(from.app, 'projectfile.createSigner', {});
  const header = resignHeader(
    {
      format: 'project-os/project-file',
      formatVersion: 2,
      createdAt: '2026-10-30T09:00:00.000Z',
      createdBy: { id: from.app.profile().id, name: fromName },
      appVersion: '0.0.0-test',
      origin: { workspaceId: newId(), workspaceName: `Espace de ${fromName}` },
      project: { id: newId(), name: 'Présentation', code: '', status: 'active', methodKey: METHOD_KEY, methodVersion: '1.0.0' },
      schema: { migrations: [] },
      history: { events: 0, head: null },
      counts: {},
      body: { bytes: 0, sha256: sha('') },
    },
    from.secrets,
  );
  const path = join(env.root, `presentation-${fromName}-${newId()}.posprojet`);
  writeFileSync(path, `${JSON.stringify(header)}\n`);
  await call(to, 'projectfile.recognize', { filePath: path, name: fromName });
}

/**
 * Signataire vu à l'aperçu (ce que l'écran redonne à `apply`). Si le fichier n'est pas montrable (cas de refus), l'identité est
 * relevée dans le membre `signature` de son en-tête ; des zéros si le fichier n'est pas signé du tout.
 */
export async function signerOf(x: BackendApp, filePath: string): Promise<string> {
  try {
    const i = await (x.call as (m: string, p?: unknown) => Promise<any>).call(x, 'projectfile.inspect', { filePath });
    return i.signature.fingerprint as string;
  } catch {
    try {
      const bytes = readFileSync(filePath);
      const header = JSON.parse(bytes.subarray(0, bytes.indexOf(10)).toString('utf8'));
      return createHash('sha256').update(Buffer.from(header.signature.publicKey, 'base64')).digest('hex');
    } catch {
      return '0'.repeat(64);
    }
  }
}

/** Le receveur reconnaît l'auteur d'un fichier par le vrai geste « C'est bien cette personne ». */
export const recognizes = (to: BackendApp, filePath: string, name = 'Paul'): Promise<unknown> => (to.call as (m: string, p?: unknown) => Promise<any>).call(to, 'projectfile.recognize', { filePath, name });

export interface Kit {
  env: TestEnv;
  /** Poste de l'auteur (Paul) et du receveur (Marie, avec son propre projet et un Dossier des documents réglé). */
  a: BackendApp;
  b: BackendApp;
  /** Coffres des deux postes (Paul = a, Marie = b). */
  aSecrets: SecretStore;
  bSecrets: SecretStore;
  seed: Seed;
  extras: Extras;
  good: Buffer;
  goodPath: string;
  bOther: { projectId: string; itemId: string };
  /** Écrit un fichier dans le dossier des fichiers reçus ; rend son chemin. */
  put(bytes: Buffer, name?: string): string;
  history(x: BackendApp, projectId: string): Promise<unknown>;
  inspectOk(path: string): Promise<any>;
  /**
   * Refus attendu de `projectfile.inspect` : famille de refus, phrase française sans valeur du fichier ni jargon, rien d'écrit
   * chez le receveur (empreinte de l'espace), l'autre projet du receveur intact (empreinte et historique avec jointure), aucun
   * temporaire, dossier des fichiers reçus inchangé.
   */
  refused(path: string, reasons: string | string[]): Promise<{ code: string; message: string; details: any }>;
}

export async function hostileKit(): Promise<Kit> {
  const { readFileSync, readdirSync, existsSync } = await import('node:fs');
  const { expect } = await import('vitest');
  const env = testEnv();
  const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
  const pa = await poste(env, 'Paul');
  const a = pa.app;
  await call(a, 'projectfile.createSigner', {});
  setForgeSigner(pa.secrets);
  const seed = await seedDemenagement(a, env);
  const extras = await seedExtras(a, seed);
  await seedTableauLibre(a);
  const out = join(env.root, 'recus');
  mkdirSync(out, { recursive: true });
  const goodPath = join(out, 'bon.posprojet');
  await call(a, 'projectfile.build', { projectId: seed.projectId, filePath: goodPath, plain: true });
  const good = readFileSync(goodPath);
  const pb = await poste(env, 'Marie');
  const b = pb.app;
  // Marie reconnaît Paul par le vrai geste, sur un fichier de Paul : ses fichiers forgés, resignés par Paul, sont ensuite ceux d'une personne reconnue.
  await call(b, 'projectfile.recognize', { filePath: goodPath, name: 'Paul' });
  const mine = await call(b, 'projects.create', { name: 'Chez Marie', code: 'MAR', methodKey: METHOD_KEY });
  const item = await call(b, 'items.create', { projectId: mine.id, typeKey: 'action', title: 'Acheter du papier' });
  const bOther = { projectId: mine.id as string, itemId: item.id as string };
  const shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  await call(b, 'documents.setFolder', { folderPath: shared });
  let n = 0;
  const put = (bytes: Buffer, name?: string): string => {
    const path = join(out, name ?? `cas-${++n}.posprojet`);
    writeFileSync(path, bytes);
    return path;
  };
  const history = (x: BackendApp, projectId: string) => call(x, 'history.list', { projectId, limit: 500, includeIncomingLinks: true });
  const tempFiles = (dir: string): string[] => (existsSync(dir) ? (readdirSync(dir, { recursive: true }) as string[]).filter((f) => String(f).endsWith('.project-os-tmp')) : []);
  const refused: Kit['refused'] = async (path, reasons) => {
    const dbB = b.requireSession().db;
    const before = { fp: spaceFingerprint(dbB), hist: await history(b, bOther.projectId), tmp: tempFiles(pb.directory), recus: readdirSync(out).length };
    const e = await call(b, 'projectfile.inspect', { filePath: path }).then(() => null, (x) => x);
    expect(e, 'le fichier aurait dû être refusé').not.toBeNull();
    const allowed = Array.isArray(reasons) ? reasons : [reasons];
    expect(allowed, `${e.code} ${e.message}`).toContain(e.details?.reason);
    expect(e.message).toMatch(/[a-zéè]/);
    expect(e.message).not.toContain(HOSTILE_CANARY);
    expect(JSON.stringify(e.details ?? {})).not.toContain(HOSTILE_CANARY);
    expect(e.message).not.toMatch(/paquet|empreinte|rejeu|migration|identifiant/i);
    expect(spaceFingerprint(dbB)).toBe(before.fp);
    expect(await history(b, bOther.projectId)).toEqual(before.hist);
    expect(tempFiles(pb.directory)).toEqual(before.tmp);
    expect(readdirSync(out).length).toBe(before.recus);
    return e;
  };
  return { env, a, b, aSecrets: pa.secrets, bSecrets: pb.secrets, seed, extras, good, goodPath, bOther, put, history, inspectOk: (path) => call(b, 'projectfile.inspect', { filePath: path }), refused };
}

/** Projet synthétique volumineux (éléments et événements insérés en SQL direct) pour la mesure de la borne. */
export async function seedBigProject(a: BackendApp, items = 5000, events = 60_000): Promise<string> {
  const call = a.call.bind(a) as (m: string, p?: unknown) => Promise<any>;
  const project = await call('projects.create', { name: 'Gros chantier', code: 'GRO', methodKey: METHOD_KEY });
  const db = a.requireSession().db;
  const now = '2026-10-20T10:00:00.000Z';
  db.exec('BEGIN');
  for (let i = 0; i < items; i++) {
    const id = `01a00000-0000-7000-8000-${String(i).padStart(12, '0')}`;
    db.run(
      `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, origin, created_at, created_by, updated_at, updated_by, rev)
       VALUES (?, ?, 'action', ?, ?, ?, 'a_faire', '{"responsable":"Paul","description":"${'texte '.repeat(20)}"}', '{"kind":"manual"}', ?, 'Paul', ?, 'Paul', 1)`,
      id, project.id, `A-${i + 1000}`, i + 1000, `Élément ${i}`, now, now,
    );
  }
  for (let i = 0; i < events; i++) {
    db.run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id)
       VALUES (?, ?, 'u', 'Paul', ?, 'item', ?, 'updated', '[{"field":"title","before":"a","after":"b"}]', NULL, NULL)`,
      `01a10000-0000-7000-8000-${String(i).padStart(12, '0')}`, now, project.id, `01a00000-0000-7000-8000-${String(i % items).padStart(12, '0')}`,
    );
  }
  db.exec('COMMIT');
  return project.id as string;
}
