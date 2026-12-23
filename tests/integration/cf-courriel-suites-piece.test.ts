/**
 * CF-COURRIEL-SUITES, point BAO-9-D11 (UC-18 communications, UC-42) — la trace d'un envoi de la messagerie du projet
 * (`connector_mail_sends`, `MailSendTrace.attachment`) garde le nom, la taille et l'empreinte de la pièce jointe, jamais
 * son contenu. Par l'API réelle du backend, contre le serveur SMTP simulé ; aucun compte réel.
 *
 * Affirmé :
 * - migration `connectors.0010_mail_piece_jointe` : installation neuve (trois colonnes, déclencheurs en place) ; espace
 *   existant au niveau de `connectors.0009` (lignes d'avant intactes, pièce `NULL`, table toujours en ajout seul) ;
 * - envoi avec pièce : la trace nomme la pièce (nom, taille, empreinte de l'aperçu, égales à la pièce reçue) ;
 * - envoi sans pièce : `attachment` vaut `null`, colonnes `NULL` ;
 * - envoi en échec avec pièce : la trace nomme la pièce aussi (comme la trace Microsoft 365) ;
 * - les résumés du Journal ne changent pas (D-255) ; la garde « un accord ne sert qu'une fois » non plus ;
 * - export anonymisé : le nom de la pièce suit la règle de tout texte libre (nom connu et adresse remplacés), la taille
 *   et l'empreinte restent.
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { migrate } from '../../src/backend/db/migrations';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';
import { debutDeMinute } from '../helpers/minute';
import { FICTITIOUS, PSEUDONYM, anonymizerOver, dump, mailAccount, openSpace, resetMail } from './sav-anon-commun';

let sim: SimulatedMail;
beforeAll(async () => {
  sim = await startSimulatedMail();
});
afterAll(() => sim.close());

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const NEW_COLUMNS = ['attachment_name', 'attachment_size', 'attachment_sha256'];
const columnsOf = (db: SqliteDb) => db.all<{ name: string; type: string }>("SELECT name, type FROM pragma_table_info('connector_mail_sends')");
const triggersOf = (db: SqliteDb) => db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'connector_mail_sends' ORDER BY name").map((t) => t.name);

describe('migration connectors.0010_mail_piece_jointe', () => {
  const AT = '2026-12-01T00:00:00Z';
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const connectorIds = BACKEND_MODULES.find((m) => m.id === 'connectors')!.migrations!.map((m) => m.id);
  /** Toutes les migrations des modules ; `connectors` arrêté à `upTo` migrations. */
  const modules = (upTo?: number) => BACKEND_MODULES.map((m) => ({ module: m.id, migrations: m.id === 'connectors' && upTo !== undefined ? (m.migrations ?? []).slice(0, upTo) : (m.migrations ?? []) }));
  const open = (): SqliteDb => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-connectors-0010-'));
    dirs.push(dir);
    return new SqliteDb(join(dir, 'workspace.sqlite'));
  };

  it('est la dixième du module, juste après `connectors.0009_m365_piece_jointe`', () => {
    expect(connectorIds.slice(8, 10)).toEqual(['connectors.0009_m365_piece_jointe', 'connectors.0010_mail_piece_jointe']);
  });

  it('installation neuve : trois colonnes facultatives, déclencheurs « ni modification ni suppression » en place', () => {
    const db = open();
    migrate(db, modules(), '0.0.0-test', AT);
    const columns = columnsOf(db);
    expect(columns.filter((c) => NEW_COLUMNS.includes(c.name))).toEqual([
      { name: 'attachment_name', type: 'TEXT' },
      { name: 'attachment_size', type: 'INTEGER' },
      { name: 'attachment_sha256', type: 'TEXT' },
    ]);
    expect(triggersOf(db)).toEqual(['connector_mail_sends_no_delete', 'connector_mail_sends_no_update']);
    db.close();
  });

  it('espace existant : lignes d’avant intactes, pièce `NULL`, table toujours en ajout seul', () => {
    const db = open();
    migrate(db, modules(9), '0.0.0-test', AT);
    expect(columnsOf(db).map((c) => c.name)).toEqual(['id', 'account_id', 'at', 'by_name', 'recipients', 'subject', 'body_sha256', 'size', 'outcome', 'error']);
    db.run(`INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by) VALUES ('m', '1', 'published', 'builtin', 'M', '', '{}', 'x', ?, 'u')`, AT);
    db.run(`INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by) VALUES ('pa', 'A', 'm', '1', 'active', ?, 'u', ?, 'u')`, AT, AT);
    db.run(`INSERT INTO connector_mail_accounts (id, project_id, label, imap, smtp, rev, created_at, created_by, updated_at, updated_by) VALUES ('box', 'pa', 'Boîte', '{}', NULL, 1, ?, 'u', ?, 'u')`, AT, AT);
    const before = [
      { id: 's1', account_id: 'box', at: '2026-11-20T10:00:00.000Z', by_name: 'Alix', recipients: '["alice@exemple.test"]', subject: 'Avant', body_sha256: 'a'.repeat(64), size: 321, outcome: 'sent', error: null },
      { id: 's2', account_id: 'box', at: '2026-11-21T10:00:00.000Z', by_name: 'Alix', recipients: '["bruno@exemple.test"]', subject: 'Avant, en échec', body_sha256: 'b'.repeat(64), size: 654, outcome: 'failed', error: 'Refusé par le serveur.' },
    ];
    for (const r of before) db.run('INSERT INTO connector_mail_sends (id, account_id, at, by_name, recipients, subject, body_sha256, size, outcome, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', ...Object.values(r));

    migrate(db, modules(), '0.0.0-test', AT);
    const after = db.all<Record<string, unknown>>('SELECT * FROM connector_mail_sends ORDER BY id');
    expect(after).toEqual(before.map((r) => ({ ...r, attachment_name: null, attachment_size: null, attachment_sha256: null, meeting_id: null, kind: 'mail' })));
    // Toujours en ajout seul : ni modification (pas même pour remplir la pièce après coup) ni suppression.
    expect(triggersOf(db)).toEqual(['connector_mail_sends_no_delete', 'connector_mail_sends_no_update']);
    expect(() => db.run("UPDATE connector_mail_sends SET attachment_name = 'x.docx' WHERE id = 's1'")).toThrow(/IMMUTABLE/);
    expect(() => db.run("DELETE FROM connector_mail_sends WHERE id = 's1'")).toThrow(/IMMUTABLE/);
    // Une ligne nouvelle peut nommer sa pièce.
    db.run(
      "INSERT INTO connector_mail_sends (id, account_id, at, by_name, recipients, subject, body_sha256, size, outcome, error, attachment_name, attachment_size, attachment_sha256) VALUES ('s3', 'box', ?, 'Alix', '[]', 'Après', ?, 1, 'sent', NULL, 'CR-R-1-v1.docx', 2048, ?)",
      AT,
      'c'.repeat(64),
      'd'.repeat(64),
    );
    expect(db.get<Record<string, unknown>>("SELECT attachment_name, attachment_size, attachment_sha256 FROM connector_mail_sends WHERE id = 's3'")).toEqual({ attachment_name: 'CR-R-1-v1.docx', attachment_size: 2048, attachment_sha256: 'd'.repeat(64) });
    db.close();
  });
});

describe('trace d’un envoi de la messagerie du projet : pièce nommée', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;
  let meetingId: string;
  let boxId: string;
  type Trace = { id: string; outcome: string; subject: string; recipients: string[]; error: string | null; attachment?: { fileName: string; size: number; sha256: string } | null };
  type Shown = { message: string; fingerprint: string; attachment?: { fileName: string; size: number; sha256: string; version: number; format: string } | null };
  const loose = () => app.call.bind(app) as unknown as (m: string, p?: unknown) => Promise<never>;
  const preview = (input: unknown) => loose()('connectors.mailPreviewSend', input) as Promise<Shown>;
  const send = (input: Record<string, unknown>, fingerprint: string) => loose()('connectors.mailSend', { ...input, fingerprint, consent: true }) as Promise<Trace>;
  const traces = () => app.call('connectors.mailSends', { id: boxId }) as Promise<Trace[]>;
  const rows = () => app.requireSession().db.all<Record<string, unknown>>('SELECT subject, outcome, attachment_name, attachment_size, attachment_sha256 FROM connector_mail_sends ORDER BY at, id');
  const mail = (over: Record<string, unknown> = {}) => ({ id: boxId, to: ['alice@exemple.test', 'bruno@exemple.test'], subject: 'Compte rendu — Comité de pilotage', body: 'Bonjour,\nvoici le compte rendu.', ...over });

  beforeEach(async () => {
    sim.received.length = 0;
    sim.smtpLog.length = 0;
    sim.fail = {};
    sim.mode = {};
    env = testEnv();
    app = env.makeApp({ secrets: new MemorySecretStore(), clock: debutDeMinute() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
    meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-11-17' })).meeting.id;
    const box = await app.call('connectors.mailCreate', {
      projectId,
      label: 'Boîte du projet',
      imap: { host: '127.0.0.1', port: sim.imapPort, security: 'none', username: sim.user, mailbox: 'INBOX' },
      smtp: { host: '127.0.0.1', port: sim.smtpPort, security: 'none', username: sim.user, from: 'projet@exemple.test' },
    });
    await app.call('connectors.mailSetSecret', { id: box.id, secret: sim.password });
    boxId = box.id;
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
  });
  afterEach(() => env.cleanup());

  it('envoi avec pièce : la trace rendue et la liste nomment la pièce (nom, taille, empreinte), égales à la pièce reçue ; rien d’autre ne change', async () => {
    const input = mail({ meetingId, minutes: { version: 1, format: 'html' } });
    const shown = await preview(input);
    expect(shown.attachment).toMatchObject({ fileName: expect.stringMatching(/^CR-.+-v1\.html$/), version: 1, format: 'html' });
    const sent = await send(input, shown.fingerprint);
    const expected = { fileName: shown.attachment!.fileName, size: shown.attachment!.size, sha256: shown.attachment!.sha256 };
    // Un seul champ, de la forme de `M365SendTrace.attachment` : ni version, ni format, ni contenu.
    expect(sent.attachment).toEqual(expected);
    expect(sent).toMatchObject({ outcome: 'sent', subject: 'Compte rendu — Comité de pilotage', recipients: ['alice@exemple.test', 'bruno@exemple.test'], error: null });
    expect(await traces()).toEqual([sent]);
    expect(await rows()).toEqual([{ subject: 'Compte rendu — Comité de pilotage', outcome: 'sent', attachment_name: expected.fileName, attachment_size: expected.size, attachment_sha256: expected.sha256 }]);
    // La pièce reçue par le serveur est celle que la trace nomme.
    expect(sim.received).toHaveLength(1);
    expect(sim.received[0]!.data).toBe(shown.message);
    const boundary = /^Content-Type: multipart\/mixed; boundary="([^"]+)"\r$/m.exec(sim.received[0]!.data)![1]!;
    const part = sim.received[0]!.data.split(`--${boundary}`)[2]!;
    const piece = Buffer.from(part.slice(part.indexOf('\r\n\r\n') + 4).replace(/\s+/g, ''), 'base64');
    expect(piece.length).toBe(expected.size);
    expect(sha(piece)).toBe(expected.sha256);
    // Jamais le contenu de la pièce dans la table.
    const stored = JSON.stringify(app.requireSession().db.all('SELECT * FROM connector_mail_sends'));
    expect(stored).not.toContain(piece.toString('base64').slice(0, 120));
    // Résumé du Journal inchangé (D-255 : adresses complètes).
    const events = (await app.call('history.list', {})) as unknown as { action: string; entityKind: string; data: Record<string, unknown> }[];
    expect(events.find((e) => e.entityKind === 'mail_account' && e.action === 'sent')!.data.summary).toBe(
      'Message « Compte rendu — Comité de pilotage » envoyé à alice@exemple.test, bruno@exemple.test par 127.0.0.1 (accord explicite ; texte non conservé)',
    );
    // La garde « un accord ne sert qu'une fois » ne change pas.
    await expect(send(input, shown.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/un accord ne sert qu’une fois/) });
    expect(sim.received).toHaveLength(1);
    expect(await traces()).toHaveLength(1);
  });

  it('envoi sans pièce : `attachment` vaut `null`, colonnes `NULL`', async () => {
    const shown = await preview(mail());
    expect(shown.attachment ?? null).toBeNull();
    const sent = await send(mail(), shown.fingerprint);
    expect(sent.attachment).toBeNull();
    expect(sent).toMatchObject({ outcome: 'sent', subject: 'Compte rendu — Comité de pilotage', recipients: ['alice@exemple.test', 'bruno@exemple.test'] });
    expect(await traces()).toEqual([sent]);
    expect(await rows()).toEqual([{ subject: 'Compte rendu — Comité de pilotage', outcome: 'sent', attachment_name: null, attachment_size: null, attachment_sha256: null }]);
    expect(sim.received[0]!.data).not.toMatch(/multipart/);
  });

  it('envoi en échec avec pièce : la trace de l’échec nomme la pièce aussi ; sans pièce, `null` ; résumé de l’échec inchangé', async () => {
    sim.fail = { data: true };
    const withPiece = mail({ meetingId, minutes: { version: 1, format: 'html' } });
    const shown = await preview(withPiece);
    await expect(send(withPiece, shown.fingerprint)).rejects.toMatchObject({ message: expect.any(String) });
    const plain = mail({ subject: 'Sans pièce' });
    await expect(send(plain, (await preview(plain)).fingerprint)).rejects.toMatchObject({ message: expect.any(String) });
    expect(sim.received).toHaveLength(0);
    const failed = await traces();
    expect(failed).toHaveLength(2);
    expect(failed.find((t) => t.subject === 'Compte rendu — Comité de pilotage')).toMatchObject({ outcome: 'failed', attachment: { fileName: shown.attachment!.fileName, size: shown.attachment!.size, sha256: shown.attachment!.sha256 } });
    expect(failed.find((t) => t.subject === 'Sans pièce')).toMatchObject({ outcome: 'failed', attachment: null });
    const events = (await app.call('history.list', {})) as unknown as { action: string; entityKind: string; data: Record<string, unknown> }[];
    const summaries = events.filter((e) => e.entityKind === 'mail_account' && e.action === 'send_failed').map((e) => String(e.data.summary));
    expect(summaries).toHaveLength(2);
    for (const s of summaries) expect(s).toMatch(/^Envoi « .+ » à 2 destinataires : échec \(/);
  });
});

describe('export anonymisé : nom de la pièce d’un envoi de la messagerie du projet', () => {
  it('`attachment_name` suit la règle de tout texte libre (nom connu et adresse remplacés) ; taille et empreinte gardées ; export réel relu', async () => {
    resetMail(sim);
    const sp = await openSpace();
    try {
      // Forme que l'API ne produit pas (le nom réel est `CR-<référence>-v<n>.<ext>`) : un nom de pièce qui porte un nom
      // de la liste des personnes ou une adresse. Même règle que l'essai de SAV-ANON-COURRIELS sur « CR-<nom>-v2.docx ».
      await sp.app.call('people.add', { name: 'Bernard' });
      const row = { id: newId(), account_id: newId(), by_name: 'Bernard', recipients: '[]', subject: 's', error: null, attachment_name: 'CR-Bernard-v2.docx', attachment_size: 2048, attachment_sha256: 'e'.repeat(64) };
      const other = { ...row, id: newId(), attachment_name: 'CR pour alice@exemple.test.docx' };
      const a = anonymizerOver(sp.app, [dump('connector_mail_sends', [row, other])]);
      const out = a.deep(row);
      expect(String(out.attachment_name)).toMatch(/^CR-Personne \d+-v2\.docx$/);
      expect(out.attachment_name).toBe(`CR-${String(out.by_name)}-v2.docx`);
      expect(String(out.by_name)).toMatch(PSEUDONYM);
      expect(out.attachment_size).toBe(2048);
      expect(out.attachment_sha256).toBe('e'.repeat(64));
      const outOther = String(a.deep(other).attachment_name);
      expect(outOther).not.toContain('alice@exemple.test');
      expect(outOther.replace(/^CR pour /, '').replace(/\.docx$/, '')).toMatch(FICTITIOUS);

      // Export réel d'un envoi réel avec pièce : les trois colonnes sortent, le nom réel (sans nom de personne) reste.
      const box = await mailAccount(sp.app, sim, sp.projectId, 'Boîte du projet');
      const meeting = (await sp.app.call('meetings.schedule', { projectId: sp.projectId, title: 'Comité', date: '2026-11-17' })).meeting;
      await sp.app.call('meetings.generateMinutes', { meetingId: meeting.id });
      await sp.app.call('meetings.publishMinutes', { meetingId: meeting.id });
      const input = { id: box.id, to: ['alice@exemple.test'], subject: 'Compte rendu', body: 'Bonjour.', meetingId: meeting.id, minutes: { version: 1, format: 'html' as const } };
      const shown = await sp.app.call('connectors.mailPreviewSend', input);
      await sp.app.call('connectors.mailSend', { ...input, fingerprint: shown.fingerprint, consent: true });
      const real = (await sp.exported(true)).table('connector_mail_sends').rows[0]!;
      expect(real.attachment_name).toBe(shown.attachment!.fileName);
      expect(Number(real.attachment_size)).toBe(shown.attachment!.size);
      expect(real.attachment_sha256).toBe(shown.attachment!.sha256);
      expect(JSON.stringify(real)).not.toContain('alice@exemple.test');
    } finally {
      sp.env.cleanup();
    }
  });
});
