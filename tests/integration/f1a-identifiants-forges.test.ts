/**
 * F1A étape 3 (SEC-REPLAY-IDENTIFIANTS, SEC-REPLAY-NOYAU, SEC-OUVERTURE-PROGRAMMES) — identifiants forgés : le fichier est
 * l'« opération forgée » de ce chantier. Un identifiant ou un chemin lu dans le fichier ne bâtit jamais un chemin hors du
 * dossier prévu, ne désigne jamais une ligne d'un autre projet du receveur, et un faux événement ne s'affiche jamais dans
 * l'historique d'un autre projet. Fichiers bien formés (longueur et code de contrôle recalculés).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { HOSTILE_CANARY, forge, forgeText, hostileKit, setCell, spaceFingerprint, table, type Kit, type Seed, type TestEnv } from './f1a-montage';

const CANARY = HOSTILE_CANARY;
let env: TestEnv;
let b: BackendApp;
let seed: Seed;
let good: Buffer;
let bOther: { projectId: string; itemId: string };
let refused: Kit['refused'];
let put: Kit['put'];
let history: Kit['history'];

beforeAll(async () => {
  const k = await hostileKit();
  ({ env, b, seed, good, bOther, refused, put, history } = k);
}, 180_000);
afterAll(() => env?.cleanup());

describe('F1A — identifiants, références et chemins forgés', () => {
  it.each(['../x', '..\\x', '/etc/passwd', 'CON', '.'.repeat(64), '', '01A18835-C0B0-719E-BCF3-2EB595A1F1F1', 'pas-un-uuid'])('identifiant hostile « %s » pour la clé de chaque table', async (bad) => {
    for (const [name, column] of [['items', 'id'], ['labels', 'id'], ['card_files', 'id'], ['document_versions', 'id'], ['events', 'id'], ['proposals', 'id'], ['checklist_items', 'id'], ['checklist_lists', 'id']] as const) {
      await refused(put(forge(good, (body) => setCell(table(body, name), 0, column, bad))), 'hostile');
    }
  });
  it('project_id d’un autre projet du receveur', async () => {
    for (const name of ['items', 'labels', 'checklist_items', 'checklist_lists', 'card_comments', 'board_limits'])
      await refused(put(forge(good, (body) => setCell(table(body, name), 0, 'project_id', bOther.projectId))), 'hostile');
  });
  it('identifiant d’élément déjà pris par un élément d’un autre projet du receveur : l’autre projet reste intact octet pour octet', async () => {
    const taken = forgeText(good, (t) => t.split(seed.items.a2).join(bOther.itemId));
    const before = spaceFingerprint(b.requireSession().db);
    await refused(put(taken), 'hostile');
    expect(spaceFingerprint(b.requireSession().db)).toBe(before);
  });
  it('événement : autre projet, action ou genre du poste, identifiant cité hors du fichier, date lointaine', async () => {
    const ev = (mutate: (t: ReturnType<typeof table>) => void) => put(forge(good, (body) => mutate(table(body, 'events'))));
    await refused(ev((t) => setCell(t, 0, 'project_id', bOther.projectId)), 'hostile');
    await refused(ev((t) => setCell(t, 0, 'project_id', null)), 'hostile');
    for (const action of ['sync.received', 'backup.created', 'security.vault.created']) await refused(ev((t) => setCell(t, 0, 'action', action)), 'hostile');
    await refused(ev((t) => setCell(t, 0, 'entity_id', bOther.itemId)), 'hostile');
    await refused(ev((t) => setCell(t, 0, 'entity_id', `../${CANARY}`)), 'hostile');
    await refused(ev((t) => setCell(t, 0, 'correlation_id', 'pas-un-uuid')), 'hostile');
    await refused(ev((t) => setCell(t, 0, 'data', JSON.stringify({ toId: bOther.itemId, toProjectId: bOther.projectId, kind: 'depends_on' }))), 'hostile');
    await refused(ev((t) => setCell(t, 0, 'data', JSON.stringify({ itemId: bOther.itemId }))), 'hostile');
    await refused(ev((t) => setCell(t, 0, 'at', '2999-01-01T00:00:00.000Z')), 'clock_ahead');
    await refused(ev((t) => setCell(t, 0, 'at', 'pas une date')), 'hostile');
  });
  it('un faux événement de lien ne s’affiche jamais dans l’historique d’un autre projet du receveur', async () => {
    const before = await history(b, bOther.projectId);
    await refused(put(forge(good, (body) => setCell(table(body, 'events'), 0, 'data', JSON.stringify({ fromId: seed.items.a1, toId: bOther.itemId, kind: 'depends_on', toProjectId: bOther.projectId })))), 'hostile');
    expect(await history(b, bOther.projectId)).toEqual(before);
  });
  it('événement qui cite un projet autre que le sien (toProjectId), même inconnu du receveur', async () => {
    const unknown = '01a00000-0000-7000-8000-0000000000aa';
    await refused(put(forge(good, (body) => setCell(table(body, 'events'), 0, 'data', JSON.stringify({ toProjectId: unknown })))), 'hostile');
  });
  it('ligne de portée espace (colonne de projet vide) glissée dans le fichier : une communication de l’espace n’est pas du projet', async () => {
    await refused(
      put(forge(good, (body) => {
        const t = table(body, 'communications');
        const row = t.columns.map((c) => ({ id: '01a00000-0000-7000-8000-00000000c001', project_id: null, title: 'Communication de l’espace', subject: 's', body: 'b', created_at: '2026-10-20T10:00:00.000Z', created_by: 'Paul', updated_at: '2026-10-20T10:00:00.000Z', updated_by: 'Paul', rev: 1 } as Record<string, unknown>)[c] ?? null);
        t.rows.push(row);
      })),
      'hostile',
    );
  });
  it('lien dont une extrémité est un élément d’un autre projet du receveur', async () => {
    await refused(put(forge(good, (body) => setCell(table(body, 'links'), 0, 'to_id', bOther.itemId))), 'hostile');
  });
  it('lignes qui désignent un élément absent du fichier ou d’un autre projet', async () => {
    const stray = '01a00000-0000-7000-8000-00000000dead';
    for (const [name, col] of [['label_assignments', 'item_id'], ['card_files', 'item_id'], ['card_comments', 'item_id'], ['checklist_items', 'item_id'], ['checklist_lists', 'item_id'], ['checklist_items', 'list_id'], ['checklist_items', 'converted_item_id'], ['meeting_agenda', 'meeting_id'], ['meeting_participants', 'meeting_id'], ['document_versions', 'document_id']] as const) {
      await refused(put(forge(good, (body) => setCell(table(body, name), 0, col, stray))), 'hostile');
      await refused(put(forge(good, (body) => setCell(table(body, name), 0, col, bOther.itemId))), 'hostile');
    }
  });
  it.each(['../evasion.txt', '..\\evasion.txt', '/etc/passwd', 'C:\\evasion.txt', 'files/documents/x:flux', 'files/documents/CON/x', 'files/documents/.contents/x', 'files/documents/../../x', `files/${'a/'.repeat(2100)}x`, 'files\\documents\\x'])('chemin hostile « %s »', async (bad) => {
    for (const [name, column] of [['document_versions', 'relative_path'], ['document_details', 'working_path'], ['card_files', 'relative_path']] as const)
      await refused(put(forge(good, (body) => setCell(table(body, name), 0, column, bad))), 'hostile');
    await refused(put(forge(good, (body) => setCell(table(body, 'import_batches'), 0, 'stored_path', bad))), 'hostile');
  });
  it('ATQ-03 (audit du 21/12/2026) : nom de pièce jointe à l’affichage inversé (« Compte-rendu‮fdp.chm »), chemin cohérent', async () => {
    const name = 'Compte-rendu\u202efdp.chm';
    await refused(
      put(
        forge(good, (body) => {
          const t = table(body, 'card_files');
          const row = t.rows[0]!;
          const at = (c: string) => row[t.columns.indexOf(c)];
          setCell(t, 0, 'file_name', name);
          setCell(t, 0, 'relative_path', `files/cards/${at('item_id')}/${at('id')}-${name}`);
        }),
      ),
      'hostile',
    );
  });
  it('chemin sûr mais différent du chemin dérivé de ses identifiants', async () => {
    await refused(put(forge(good, (body) => setCell(table(body, 'card_files'), 0, 'relative_path', 'files/cards/autre/elle-meme.txt'))), 'hostile');
    await refused(put(forge(good, (body) => setCell(table(body, 'document_versions'), 0, 'relative_path', 'files/documents/autre/versions/v1-x.txt'))), 'hostile');
    await refused(put(forge(good, (body) => setCell(table(body, 'import_batches'), 0, 'stored_path', 'files/imports/x/taches.csv'))), 'hostile');
  });
});
