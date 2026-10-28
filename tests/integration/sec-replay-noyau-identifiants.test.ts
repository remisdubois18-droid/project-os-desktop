/**
 * SEC-REPLAY-NOYAU — le cœur refuse, au rejeu, un identifiant imposé (`createdIds`) qui n'a pas la forme d'un identifiant
 * de l'application (UC-42, UC-27 ; membre d'équipe hostile). Postes simulés : un point réel, un poste A (auteur de
 * l'opération forgée), un poste B (récepteur). Montage et forge de `sec-replay-identifiants-documents.test.ts`.
 * Statut maximal : « intégré (Linux), postes simulés ».
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { newId, UUID_PATTERN } from '../../src/core/domain/ids';
import { banc, dirOf, montage, nettoyer, rows, settle } from './doc-versions-montage';

afterEach(nettoyer);

interface OpRow { id: string; method: string; params: string | null; created_ids: string }
const opsOf = (x: BackendApp, method: string) => rows<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);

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

const stateOf = (a: BackendApp, id: string) => {
  const r = rows<{ state: string; error: string | null }>(a, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string }) : undefined } : undefined;
};

const HOSTILE = ['../x', '..\\x', '/etc/passwd', 'C:\\Windows\\x', 'CON', 'a\0b', '.'.repeat(64), 'x'.repeat(64), '..'];

describe('SEC-REPLAY-NOYAU — items.create : identifiant imposé sans forme d’identifiant', () => {
  it.each(HOSTILE)('identifiant %j : refusé, aucun élément à ce nom sur le point ni sur B', async (hostile) => {
    const { a, b, p, projectId } = await montage();
    const { meeting } = await a.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-12' });
    const row = rows<{ type_key: string; fields: string }>(a, 'SELECT type_key, fields FROM items WHERE id = ?', meeting.id)[0]!;
    await a.call('items.create', { projectId, typeKey: row.type_key, title: 'Forgé', fields: JSON.parse(row.fields) as Record<string, never> });
    await settle(a, b);
    const create = opsOf(a, 'items.create').at(-1)!;
    forge(a, create, 'op-forgee-element', { ...JSON.parse(create.params!), title: 'Forgé 2' }, [hostile]);
    await a.call('sync.syncNow');
    await settle(a, b);
    expect(stateOf(a, 'op-forgee-element')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    for (const x of [a, b, p]) expect(rows(x, 'SELECT id FROM items WHERE id = ? OR title = ?', hostile, 'Forgé 2')).toEqual([]);
  }, 120_000);

  it('non-régression : un élément créé par l’application (UUID v7) se réplique', async () => {
    const { a, b, projectId } = await montage();
    const { meeting } = await a.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-12' });
    await settle(a, b);
    expect(meeting.id).toMatch(UUID_PATTERN);
    expect(rows(b, 'SELECT id FROM items WHERE id = ?', meeting.id)).toHaveLength(1);
  }, 120_000);
});

describe('SEC-REPLAY-NOYAU — checklist.add : identifiant de case imposé', () => {
  it.each(['../x', 'x'.repeat(64)])('identifiant %j : refusé, aucune case', async (hostile) => {
    const { a, b, p, projectId } = await montage();
    const action = await a.call('items.create', { projectId, typeKey: 'action', title: 'Livrer' });
    await a.call('checklist.add', { itemId: action.id, text: 'Case' });
    await settle(a, b);
    const original = opsOf(a, 'checklist.add')[0]!;
    forge(a, original, 'op-forgee-case', { ...JSON.parse(original.params!), text: 'Forgée' }, [hostile]);
    await a.call('sync.syncNow');
    await settle(a, b);
    expect(stateOf(a, 'op-forgee-case')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    for (const x of [a, b, p]) expect(rows(x, `SELECT id FROM checklist_items WHERE text = 'Forgée'`)).toEqual([]);
  }, 120_000);
});

describe('SEC-REPLAY-NOYAU — meetings.removeAttachment : ligne déjà empoisonnée', () => {
  it('le rejeu ne supprime jamais un fichier hors du dossier de la réunion', async () => {
    const { a, b, p, projectId } = await montage();
    const { meeting } = await a.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-12' });
    const src = join(banc.env.root, 'annexe.txt');
    writeFileSync(src, 'contenu');
    const att = await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });
    await settle(a, b);
    await a.call('meetings.removeAttachment', { id: att.id });
    await settle(a, b);
    const removal = opsOf(a, 'meetings.removeAttachment')[0]!;
    // Ligne empoisonnée présente sur les trois postes (simulation d'un état antérieur à la garde) ; fichier étranger à B.
    const poisoned = newId();
    const relative = '../../../hors-espace-sec/victime.txt';
    const victim = join(dirOf(b), ...relative.split('/'));
    mkdirSync(dirname(victim), { recursive: true });
    writeFileSync(victim, 'fichier étranger');
    for (const x of [a, b, p]) {
      x.requireSession().db.run(
        `INSERT INTO meeting_attachments (id, meeting_id, file_name, relative_path, size, sha256, added_at, added_by, project_id) VALUES (?, ?, 'victime.txt', ?, 1, 'x', '2026-10-12T10:00:00.000Z', 'Camille', ?)`,
        poisoned, meeting.id, relative, projectId,
      );
    }
    forge(a, removal, 'op-forgee-retrait', { id: poisoned }, []);
    await a.call('sync.syncNow');
    await settle(a, b);
    expect(existsSync(victim)).toBe(true);
  }, 120_000);
});
