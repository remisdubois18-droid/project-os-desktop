/**
 * L4.7b (arbitrage REP-20261009-1920, moment B) — essai unitaire de `ManagedFiles` à requête simulée :
 * le canal des fichiers gérés ne fige jamais la synchronisation quand le contenu est définitivement absent.
 * - `ensureForOp` : `503` ou erreur de transport → `false` (retenue, ordre gardé) ; `404` `unknown_content`
 *   ou `410` → `true`, empreinte dans `filesMissing` (rejeu tolérant : ligne sans le fichier) ;
 * - `deposit` : `HEAD 404` + contenu local → `PUT` ; `HEAD 404` sans contenu local → `filesMissing`,
 *   jamais `filesPending` ; `HEAD 503` → `filesPending` ; ligne héritée dont le fichier est présent au
 *   chemin déclaré mais d'empreinte différente → `filesPending` (origine plausible, jamais écrasé).
 * Session et magasin réels (`testEnv`), seule la requête au point est simulée.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ManagedFiles, type ContentCycle, type ContentResponse } from '../../src/backend/modules/sync/contents';
import type { BackendModule, FilesPort, ModuleContext } from '../../src/backend/modules/types';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import type { FileRef } from '../../src/core/contracts/capture';
import { POS_ERROR_HEADER } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const AT = '2026-10-09T10:00:00.000Z';
let env: TestEnv;
afterEach(() => env?.cleanup());

/** Contextes de modules réels gardés au branchement (magasin `files` de l'espace). */
const contexts = new Map<string, ModuleContext>();
function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) }
      : m,
  );
}

/** Poste réel : espace, projet Alpha, réunion — session et magasin de l'espace pour `ManagedFiles`. */
async function setup() {
  env = testEnv();
  const app = env.makeApp({
    settingsDir: join(env.root, 'reglages'),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: 'Camille',
    modules: withContexts(),
    clock: () => new Date(AT),
  });
  const wsDir = join(env.root, 'espaces', 'A');
  await app.call('workspace.create', { directory: wsDir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
  const { meeting } = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });
  return { session: app.requireSession(), files: contexts.get('meetings')!.files, wsDir, projectId: alpha.id as string, meetingId: meeting.id as string };
}

function cycle(): ContentCycle {
  return { notDeposited: new Set(), retryAfterPush: false, deposited: 0, depositRefused: new Set(), received: 0, removed: 0, tokenRefused: false, filesDeposited: 0, filesReceived: 0, filesMaterialized: 0, filesPending: new Set(), filesMissing: new Set() };
}

const res = (status: number, code?: string): ContentResponse => ({
  status,
  headers: new Headers(code ? { [POS_ERROR_HEADER]: code } : {}),
  body: new Uint8Array(),
});

/** `ManagedFiles` sur la session réelle, requête au point simulée par `respond`. */
function managed(session: WorkspaceSession, files: FilesPort, respond: (method: string) => Promise<ContentResponse> | ContentResponse) {
  const calls: string[] = [];
  const m = new ManagedFiles(
    session,
    BACKEND_MODULES,
    (method, sha256, projectId, body) => {
      const size = body instanceof Uint8Array ? body.length : body?.size;
      calls.push(`${method} ${sha256.slice(0, 8)} ${projectId ?? '-'}${size !== undefined ? ` +${size}o` : ''}`);
      return Promise.resolve(respond(method));
    },
    files,
  );
  return { m, calls };
}

const REF: FileRef = { sha256: 'c'.repeat(64), size: 4, fileName: 'piece.txt' };
const PARAMS = { fileRef: REF, projectId: 'projet-1' };
const OP = { params: JSON.stringify(PARAMS) };

describe('L4.7b — ManagedFiles à requête simulée : jamais de blocage définitif', () => {
  it('ensureForOp : 503 ou erreur de transport → retenue (ordre gardé) ; 404 unknown_content ou 410 → introuvable, sans retenue', async () => {
    const { session, files } = await setup();

    // Erreur passagère : `false`, l'opération attend — `filesPending`, jamais `filesMissing`.
    for (const respond of [() => res(503), () => Promise.reject(new Error('point injoignable'))]) {
      const { m } = managed(session, files, respond);
      const c = cycle();
      expect(await m.ensureForOp(PARAMS, c)).toBe(false);
      expect(c.filesPending.has(REF.sha256)).toBe(true);
      expect(c.filesMissing.size).toBe(0);
    }

    // `404` avec l'en-tête `unknown_content` ou `410` : définitivement absent — `true` (rejeu sans le fichier).
    for (const respond of [() => res(404, 'unknown_content'), () => res(410, 'share_purged')]) {
      const { m } = managed(session, files, respond);
      const c = cycle();
      expect(await m.ensureForOp(PARAMS, c)).toBe(true);
      expect(c.filesMissing.has(REF.sha256)).toBe(true);
      expect(c.filesPending.size).toBe(0);
    }

    // `404` sans code d'erreur : pas « définitivement absent » — retenue comme toute autre réponse.
    {
      const { m } = managed(session, files, () => res(404));
      const c = cycle();
      expect(await m.ensureForOp(PARAMS, c)).toBe(false);
      expect(c.filesPending.has(REF.sha256)).toBe(true);
    }
  });

  it('deposit : HEAD 404 + contenu au magasin → PUT ; sans contenu local → introuvable ; 503 → en attente', async () => {
    const { session, files, projectId } = await setup();

    // Référence portée par une opération en attente (`mine`), contenu présent au magasin → déposée.
    const src = join(env.root, 'source.txt');
    writeFileSync(src, 'OCTETS-DE-LA-PIECE');
    const local = await files.stage(src);
    const op = { params: JSON.stringify({ fileRef: local, projectId }) };
    {
      const { m, calls } = managed(session, files, (method) => res(method === 'PUT' ? 200 : 404, 'unknown_content'));
      const c = cycle();
      await m.deposit(c, { holder: 'camille', mine: [op] });
      expect(calls.map((x) => x.split(' ')[0])).toEqual(['HEAD', 'PUT']);
      expect(calls[1]).toContain(local.sha256.slice(0, 8));
      expect(c.filesDeposited).toBe(1);
      expect(c.filesPending.size).toBe(0);
      expect(c.filesMissing.size).toBe(0);
    }

    // Même référence sans contenu local (magasin vide pour elle) et `404` au point : introuvable, pas retenue.
    {
      const { m, calls } = managed(session, files, () => res(404, 'unknown_content'));
      const c = cycle();
      await m.deposit(c, { holder: 'camille', mine: [OP] });
      expect(calls.map((x) => x.split(' ')[0])).toEqual(['HEAD']);
      expect(c.filesMissing.has(REF.sha256)).toBe(true);
      expect(c.filesPending.size).toBe(0);
    }

    // `503` au `HEAD` : erreur passagère — la référence reste en attente (`filesPending`).
    {
      const { m } = managed(session, files, () => res(503));
      const c = cycle();
      await m.deposit(c, { holder: 'camille', mine: [OP] });
      expect(c.filesPending.has(REF.sha256)).toBe(true);
      expect(c.filesMissing.size).toBe(0);
    }
  });

  it('deposit : même couple désigné par une ligne présente et une opération en attente → une seule évaluation (un HEAD, un PUT)', async () => {
    const { session, files, wsDir, projectId, meetingId } = await setup();
    // Contenu au magasin ET ligne gérée présente (pièce ajoutée, pas encore retirée) : le couple est aussi
    // porté par l'opération en attente — le dépôt ne l'évalue qu'une fois (revue : `!seen.add(…)` ne sautait rien).
    const src = join(env.root, 'piece-doublee.txt');
    writeFileSync(src, 'CONTENU-DOUBLE');
    const ref = await files.stage(src);
    const relPath = `files/meetings/${meetingId}/piece-doublee.txt`;
    mkdirSync(join(wsDir, 'files', 'meetings', meetingId), { recursive: true });
    writeFileSync(join(wsDir, ...relPath.split('/')), 'CONTENU-DOUBLE');
    session.db.run(
      'INSERT INTO meeting_attachments (id, meeting_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      'att-t5', meetingId, projectId, 'piece-doublee.txt', relPath, ref.size, ref.sha256, AT, 'Camille',
    );
    const op = { params: JSON.stringify({ fileRef: ref, projectId }) };
    const { m, calls } = managed(session, files, (method) => res(method === 'PUT' ? 200 : 404, 'unknown_content'));
    const c = cycle();
    await m.deposit(c, { holder: 'camille', mine: [op] });
    expect(calls.map((x) => x.split(' ')[0])).toEqual(['HEAD', 'PUT']);
    expect(c.filesDeposited).toBe(1);
    expect(c.filesPending.size).toBe(0);
    expect(c.filesMissing.size).toBe(0);
  });

  it('deposit : ligne héritée dont le fichier est présent au chemin déclaré mais d’empreinte différente → en attente, jamais introuvable', async () => {
    const { session, files, wsDir, projectId, meetingId } = await setup();
    // Ligne gérée d'avant C5 : fichier toujours au chemin déclaré, contenu différent de celui désigné —
    // origine plausible : en attente (nouvel essai), jamais écrasé ni lâché « introuvable ».
    const legacyPath = `files/meetings/${meetingId}/legacy-different.txt`;
    mkdirSync(join(wsDir, 'files', 'meetings', meetingId), { recursive: true });
    writeFileSync(join(wsDir, ...legacyPath.split('/')), 'AUTRE-CONTENU');
    session.db.run(
      'INSERT INTO meeting_attachments (id, meeting_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      'att-t4', meetingId, projectId, 'different.txt', legacyPath, 12, REF.sha256, AT, 'Camille',
    );
    const { m } = managed(session, files, () => res(404, 'unknown_content'));
    const c = cycle();
    await m.deposit(c, { holder: 'camille', mine: [] });
    expect(c.filesPending.has(REF.sha256)).toBe(true);
    expect(c.filesMissing.size).toBe(0);
    expect(c.filesDeposited).toBe(0);
  });
});
