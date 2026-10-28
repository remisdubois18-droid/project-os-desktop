/**
 * SEC-REPLAY-IDENTIFIANTS — un identifiant ou un nom reçu d'un autre poste ne bâtit jamais un chemin hors du dossier prévu
 * (UC-42, UC-27, UC-25 ; membre d'équipe hostile). Postes simulés : un point réel, un poste A inscrit (l'auteur de
 * l'opération forgée), un poste B joint (le récepteur). Montage et forge de l'essai « identifiant hostile » de DOC-2
 * (`doc-modeles-deux-postes.test.ts`) : une opération réelle de A est copiée dans le journal avec des paramètres et des
 * `createdIds` forgés, puis envoyée au point par un cycle ordinaire.
 *
 * Chaque essai constate (1) ce que fait le point (accepté ou refusé), (2) ce qui est écrit sur B, hors de
 * `files/documents/` en particulier, (3) que le point se rouvre. Statut maximal : « intégré (Linux), postes simulés ».
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { newId, UUID_PATTERN } from '../../src/core/domain/ids';
import { banc, dirOf, generated, montage, nettoyer, rows, settle, variant } from './doc-versions-montage';

afterEach(nettoyer);

interface OpRow { id: string; method: string; params: string | null; created_ids: string }
const opsOf = (x: BackendApp, method: string) => rows<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);

/** Copie une opération du journal de `a` avec des paramètres et des identifiants créés forgés, état « à envoyer ». */
function forge(a: BackendApp, from: OpRow, id: string, params: unknown, createdIds: string[]): void {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id,
    JSON.stringify(params),
    JSON.stringify(createdIds),
    from.id,
  );
}

/** État de l'opération forgée dans le journal de `a` : `refused` avec son code, ou l'état (envoyée, acceptée…) si le point l'a prise. */
const stateOf = (a: BackendApp, id: string) => {
  const r = rows<{ state: string; error: string | null }>(a, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string }) : undefined } : undefined;
};

/** Tout fichier ou dossier de l'arbre de test dont le chemin contient `marque` (hors de l'espace d'où il serait sorti). */
function foundAnywhere(marque: string): string[] {
  const found: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (p.includes(marque)) found.push(p);
      if (e.isDirectory()) walk(p);
    }
  };
  walk(banc.env.root);
  return found;
}

/** Aucune ligne répliquée d'aucun des trois espaces ne porte un chemin qui sort de son dossier. */
function noEscapingRow(...xs: BackendApp[]): void {
  for (const x of xs) {
    expect(rows(x, `SELECT relative_path FROM document_versions WHERE relative_path LIKE '%..%'`)).toEqual([]);
    expect(rows(x, `SELECT working_path FROM document_details WHERE working_path LIKE '%..%'`)).toEqual([]);
    expect(rows(x, `SELECT relative_path FROM meeting_attachments WHERE relative_path LIKE '%..%'`)).toEqual([]);
  }
}

const HOSTILE_IDS = ['../../../hors-espace-sec', '..\\..\\hors-espace-sec', '/etc/hors-espace-sec', 'CON', 'a/b', 'a\0b', '.'.repeat(64), '..'];

describe('SEC-REPLAY — documents.recordCreation : documentId imposé par createdIds', () => {
  it.each(HOSTILE_IDS)('documentId hostile %j : refusé au point (VALIDATION), rien écrit hors de files/documents/, le point se rouvre', async (hostile) => {
    const { a, b, p, projectId, templateId } = await montage();
    await generated(a, projectId, templateId);
    await settle(a, b);
    const original = opsOf(a, 'documents.recordCreation')[0]!;
    const params = JSON.parse(original.params!) as { documentId: string; versions: { versionId: string }[] };
    const ids = JSON.parse(original.created_ids) as string[];
    // Identifiant de version neuf (celui de l'original existe déjà : collision, donc refus sans rapport avec l'essai).
    const fresh = newId();
    const forgedParams = { ...params, documentId: hostile, versions: params.versions.map((v) => ({ ...v, versionId: fresh })) };
    const forgedIds = ids.map((x) => (x === params.documentId ? hostile : x === params.versions[0]!.versionId ? fresh : x));
    forge(a, original, 'op-forgee-creation', forgedParams, forgedIds);
    await a.call('sync.syncNow');
    await settle(a, b);
    if (process.env.SEC_DEBUG) console.log('PREUVE', hostile, JSON.stringify({ etat: stateOf(a, 'op-forgee-creation'), dehors: foundAnywhere('hors-espace-sec').map((x) => x.replace(banc.env.root, '<racine>')), pointRows: rows(p, 'SELECT relative_path FROM document_versions WHERE relative_path LIKE ?', '%hors%'), bRows: rows(b, 'SELECT relative_path FROM document_versions WHERE relative_path LIKE ?', '%hors%') }));
    expect(stateOf(a, 'op-forgee-creation')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(foundAnywhere('hors-espace-sec')).toEqual([]);
    noEscapingRow(a, b, p);
    const directory = dirOf(p);
    await p.call('workspace.close');
    await p.call('workspace.open', { directory });
  }, 120_000);

  it('versionId hostile (identifiant de version imposé) : refusé au point, aucune ligne', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    await generated(a, projectId, templateId);
    await settle(a, b);
    const original = opsOf(a, 'documents.recordCreation')[0]!;
    const params = JSON.parse(original.params!) as { documentId: string; versions: { versionId: string }[] };
    const ids = JSON.parse(original.created_ids) as string[];
    const hostile = '../../../hors-espace-sec';
    const freshDoc = newId();
    const forgedParams = { ...params, documentId: freshDoc, versions: params.versions.map((v) => ({ ...v, versionId: hostile })) };
    const forgedIds = ids.map((x) => (x === params.versions[0]!.versionId ? hostile : x === params.documentId ? freshDoc : x));
    forge(a, original, 'op-forgee-version-id', forgedParams, forgedIds);
    await a.call('sync.syncNow');
    await settle(a, b);
    expect(stateOf(a, 'op-forgee-version-id')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(foundAnywhere('hors-espace-sec')).toEqual([]);
    noEscapingRow(a, b, p);
  }, 120_000);

  it('non-régression : un document créé par l’application (identifiant newId) se réplique toujours, à l’octet près', async () => {
    const { a, b, projectId, templateId } = await montage();
    const { documentId, workingPath } = await generated(a, projectId, templateId);
    expect(documentId).toMatch(UUID_PATTERN);
    await settle(a, b);
    const onB = rows<{ relative_path: string }>(b, 'SELECT relative_path FROM document_versions WHERE document_id = ?', documentId);
    expect(onB).toHaveLength(1);
    expect(existsSync(join(dirOf(b), ...onB[0]!.relative_path.split('/')))).toBe(true);
    expect(workingPath).toContain(documentId);
  }, 120_000);
});

describe('SEC-REPLAY — documents.recordVersion : documentId reçu', () => {
  it.each(HOSTILE_IDS)('documentId hostile %j : refusé au point (VALIDATION), rien écrit hors de files/documents/', async (hostile) => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    // Nouvelle version légitime : l'opération « recordVersion » de A, dont on forge le document.
    await a.call('documents.importVersion', { documentId, sourcePath: variant('Deuxieme.docx', 'Deuxième') });
    const original = opsOf(a, 'documents.recordVersion')[0]!;
    const params = JSON.parse(original.params!) as { documentId: string };
    forge(a, original, 'op-forgee-version', { ...params, documentId: hostile }, JSON.parse(original.created_ids) as string[]);
    await a.call('sync.syncNow');
    await settle(a, b);
    expect(stateOf(a, 'op-forgee-version')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(foundAnywhere('hors-espace-sec')).toEqual([]);
    noEscapingRow(a, b, p);
  }, 120_000);

  it('non-régression : une nouvelle version d’un document créé par l’application se réplique (importVersion)', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    const { documentId } = await generated(a, projectId, templateId);
    await settle(a, b);
    await a.call('documents.importVersion', { documentId, sourcePath: variant('Deuxieme.docx', 'Deuxième') });
    await settle(a, b);
    for (const x of [a, b, p]) expect(rows(x, 'SELECT version FROM document_versions WHERE document_id = ? ORDER BY version', documentId)).toEqual([{ version: 1 }, { version: 2 }]);
  }, 120_000);
});

describe('SEC-REPLAY — meetings.addAttachment : identifiant de la ligne imposé par createdIds', () => {
  it.each(['../../../../hors-espace-sec', '..\\..\\hors-espace-sec', 'a/b', '.'.repeat(64)])('identifiant hostile %j : refusé au point, aucune ligne, le fichier d’un autre dossier n’est jamais retiré', async (hostile) => {
    const { a, b, p, projectId } = await montage();
    const { meeting } = await a.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-12' });
    const src = join(banc.env.root, 'annexe.txt');
    writeFileSync(src, 'contenu de la pièce jointe');
    await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });
    await settle(a, b);
    const original = opsOf(a, 'meetings.addAttachment')[0]!;
    forge(a, original, 'op-forgee-piece', JSON.parse(original.params!), [hostile]);
    await a.call('sync.syncNow');
    await settle(a, b);
    const onB = rows<{ id: string; relative_path: string }>(b, 'SELECT id, relative_path FROM meeting_attachments WHERE id = ?', hostile);
    // Le fichier d'un autre dossier de l'ordinateur, à l'endroit où le chemin forgé pointerait.
    const victim = onB[0] ? join(dirOf(b), ...onB[0].relative_path.split('/')) : null;
    if (process.env.SEC_DEBUG) console.log('PREUVE-PIECE', hostile, JSON.stringify({ etat: stateOf(a, 'op-forgee-piece'), bRows: onB, pointRows: rows(p, 'SELECT id, relative_path FROM meeting_attachments WHERE id = ?', hostile) }));
    if (victim) {
      mkdirSync(join(victim, '..'), { recursive: true });
      if (!existsSync(victim)) writeFileSync(victim, 'fichier étranger à retirer');
      await b.call('meetings.removeAttachment', { id: hostile }).catch(() => undefined);
      if (process.env.SEC_DEBUG) console.log('PREUVE-RETRAIT', hostile, victim.replace(banc.env.root, '<racine>'), existsSync(victim));
    }
    expect(stateOf(a, 'op-forgee-piece')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    expect(rows(p, 'SELECT id FROM meeting_attachments WHERE id = ?', hostile)).toEqual([]);
    expect(onB).toEqual([]);
    noEscapingRow(a, b, p);
  }, 120_000);
});

describe('SEC-REPLAY — réunion à identifiant imposé (createdIds de meetings.schedule ou d’items.create)', () => {
  it('meetings.schedule à identifiant hostile : refusé au point (VALIDATION), aucune réunion', async () => {
    const { a, b, p, projectId } = await montage();
    await a.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-12' });
    await settle(a, b);
    const original = opsOf(a, 'meetings.schedule')[0]!;
    const ids = JSON.parse(original.created_ids) as string[];
    forge(a, original, 'op-forgee-reunion', { ...JSON.parse(original.params!), title: 'Forgée' }, ['../../../../hors-espace-sec', ...ids.slice(1)]);
    await a.call('sync.syncNow');
    await settle(a, b);
    expect(stateOf(a, 'op-forgee-reunion')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    for (const x of [a, b, p]) expect(rows(x, `SELECT id FROM items WHERE title = 'Forgée'`)).toEqual([]);
  }, 120_000);

  it('items.create d’un élément de type réunion à identifiant hostile (cœur, hors de cette fiche) : même s’il est accepté, aucune pièce jointe n’y bâtit un chemin hors de files/meetings/', async () => {
    const { a, b, p, projectId } = await montage();
    const { meeting } = await a.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-12' });
    const src = join(banc.env.root, 'annexe.txt');
    writeFileSync(src, 'contenu de la pièce jointe');
    await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });
    await settle(a, b);
    const hostile = '../../../hors-espace-sec';
    // Élément de type réunion à identifiant hostile, créé par l'opération `items.create` de A (identifiant imposé forgé).
    const row = rows<{ type_key: string; fields: string }>(a, 'SELECT type_key, fields FROM items WHERE id = ?', meeting.id)[0]!;
    const made = await a.call('items.create', { projectId, typeKey: row.type_key, title: 'Réunion forgée', fields: JSON.parse(row.fields) as Record<string, never> });
    const create = opsOf(a, 'items.create').at(-1)!;
    forge(a, create, 'op-forgee-element', JSON.parse(create.params!), [hostile]);
    await a.call('sync.syncNow');
    await settle(a, b);
    const accepted = rows(p, 'SELECT id FROM items WHERE id = ?', hostile).length === 1;
    if (process.env.SEC_DEBUG) appendFileSync(process.env.SEC_DEBUG, 'PREUVE-ELEMENT ' + JSON.stringify({ etat: stateOf(a, 'op-forgee-element'), accepteAuPoint: accepted, original: made.id }) + '\n');
    // Puis une pièce jointe rejouée sur cette réunion : refusée, aucun chemin hors de files/meetings/.
    const attach = opsOf(a, 'meetings.addAttachment')[0]!;
    forge(a, attach, 'op-forgee-piece-element', { ...JSON.parse(attach.params!), meetingId: hostile }, [newId()]);
    await a.call('sync.syncNow');
    await settle(a, b);
    expect(rows(p, 'SELECT id FROM meeting_attachments WHERE meeting_id = ?', hostile)).toEqual([]);
    expect(foundAnywhere('hors-espace-sec')).toEqual([]);
    noEscapingRow(a, b, p);
    // Enregistrements : l'import d'un fichier audio sur cette réunion (geste de la personne, sur son poste) ne bâtit pas
    // `files/recordings/<réunion>/…` avec un identifiant de réunion hostile.
    if (rows(b, 'SELECT id FROM items WHERE id = ?', hostile).length === 1) {
      const audio = join(banc.env.root, 'prise.ogg');
      writeFileSync(audio, Buffer.concat([Buffer.from('OggS'), Buffer.alloc(64)]));
      await b.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Équipe', recipients: 'Équipe', contact: 'équipe@exemple.test', other: '' } }).catch(() => undefined);
      const consent = await b.call('recordings.recordConsent', { meetingId: hostile, decision: 'granted', participantsInformed: true }).then(() => 'accordé', (e: Error) => e.message);
      const imported = await b.call('recordings.importAudio', { meetingId: hostile, sourcePath: audio }).then(() => 'importé', (e: Error) => e.message);
      if (process.env.SEC_DEBUG) appendFileSync(process.env.SEC_DEBUG, 'PREUVE-ENREGISTREMENT ' + JSON.stringify({ consent, imported, dehors: foundAnywhere('hors-espace-sec').map((x) => x.replace(banc.env.root, '<racine>')) }) + '\n');
      expect(foundAnywhere('hors-espace-sec')).toEqual([]);
      expect(rows(b, `SELECT file_path FROM recordings WHERE file_path LIKE '%..%'`)).toEqual([]);
    }
  }, 120_000);
});

describe('SEC-REPLAY — au récepteur : opération forgée déjà acceptée par un point sans la garde', () => {
  it('B refuse (VALIDATION) l’opération reçue, n’écrit rien hors de files/documents/ et reçoit encore les opérations suivantes', async () => {
    const { a, b, p, projectId, templateId } = await montage();
    await generated(a, projectId, templateId);
    await settle(a, b);
    // Le point (sans la garde, simulé) a accepté une copie forgée de l'opération de création : ligne ajoutée à son journal.
    const pdb = p.requireSession().db;
    const real = pdb.all<{ id: string; op: string }>(`SELECT id, op FROM sync_authority_log WHERE status = 'applied' ORDER BY seq`).find((x) => x.op.includes('documents.recordCreation'))!;
    const stored = JSON.parse(real.op) as { id: string; params: { documentId: string; versions: { versionId: string }[] }; createdIds: string[] };
    const hostile = '../../../hors-espace-sec';
    const fresh = newId();
    const forgedOp = {
      ...stored,
      id: 'op-forgee-recue',
      params: { ...stored.params, documentId: hostile, versions: stored.params.versions.map((v) => ({ ...v, versionId: fresh })) },
      createdIds: stored.createdIds.map((x) => (x === stored.params.documentId ? hostile : x === stored.params.versions[0]!.versionId ? fresh : x)),
    };
    const columns = pdb.all<{ name: string }>('PRAGMA table_info(sync_authority_log)').map((c) => c.name).filter((c) => c !== 'seq');
    const copy = pdb.get<Record<string, unknown>>('SELECT * FROM sync_authority_log WHERE id = ?', real.id)!;
    const forged: Record<string, unknown> = { ...copy, id: 'op-forgee-recue', op: JSON.stringify(forgedOp) };
    pdb.run(`INSERT INTO sync_authority_log (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, ...columns.map((c) => forged[c]));
    const r = (await b.call('sync.syncNow')) as { ok: boolean; receivedFailed: number };
    if (process.env.SEC_DEBUG) appendFileSync(process.env.SEC_DEBUG, 'PREUVE-RECEPTEUR ' + JSON.stringify({ r, dehors: foundAnywhere('hors-espace-sec').map((x) => x.replace(banc.env.root, '<racine>')) }) + '\n');
    expect(foundAnywhere('hors-espace-sec')).toEqual([]);
    noEscapingRow(b);
    // Le cycle n'est pas arrêté : un document légitime de A arrive encore sur B.
    const next = await generated(a, projectId, templateId, 'Rapport suivant');
    await settle(a, b);
    expect(rows(b, 'SELECT id FROM document_versions WHERE document_id = ?', next.documentId)).toHaveLength(1);
  }, 120_000);
});
