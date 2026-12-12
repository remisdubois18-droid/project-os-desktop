/**
 * BAO-9, relance D-264/D-265, étape R-2, relance 1 de la relecture de niveau 3 (m1, m2) — réponses des écritures et
 * écriture effective de la phrase d'envoi, sur une application réelle :
 * - m2 : la mise à jour vise la ligne lue (`before.id`), même si son identifiant n'est pas celui que le service donne à une
 *   ligne neuve (fichier de projet forgé que la vérification accepte) ; une mise à jour qui ne change aucune ligne est une
 *   erreur, sans événement inscrit ni « réglée » annoncée.
 * V1 individuelle (D-313) : les cas m1 (rôles sur mesure) sont retirés.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function refused(p: Promise<unknown>): Promise<{ code: string; message: string }> {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('Refus attendu');
}

describe('BAO-9 R-2 (m2) — la mise à jour vise la ligne lue', () => {
  async function solo() {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const db = app.requireSession().db;
    const events = () => db.all<{ entity_id: string; changes: string | null }>(`SELECT entity_id, changes FROM events WHERE entity_kind = 'mailsend_phrase' ORDER BY seq`);
    return { app, alpha, db, events };
  }
  const OTHER_ID = '11111111-2222-4333-8444-555555555555';

  it('ligne du projet d’un autre identifiant (fichier forgé) : elle est changée, l’événement nomme cette ligne', async () => {
    const { app, alpha, db, events } = await solo();
    db.run(`INSERT INTO mailsend_phrases (id, project_id, body, updated_at, updated_by, rev) VALUES (?, ?, 'Ancienne : {{projet}}', '2026-11-01T00:00:00.000Z', 'Ailleurs', 1)`, OTHER_ID, alpha.id);
    await app.call('mailsend.setProjectPhrase', { projectId: alpha.id, body: 'Nouvelle : {{reunion}}', rev: 1 });
    expect(db.all('SELECT id, body, rev FROM mailsend_phrases')).toEqual([{ id: OTHER_ID, body: 'Nouvelle : {{reunion}}', rev: 2 }]);
    expect((await app.call('mailsend.phrase', { projectId: alpha.id })).project).toMatchObject({ body: 'Nouvelle : {{reunion}}', rev: 2 });
    const last = events().at(-1)!;
    expect(last.entity_id).toBe(OTHER_ID);
    expect(JSON.parse(last.changes!)).toEqual([{ field: 'body', before: 'Ancienne : {{projet}}', after: 'Nouvelle : {{reunion}}' }]);
  });

  it('ligne de l’espace d’un autre identifiant : elle est changée', async () => {
    const { app, db } = await solo();
    db.run(`INSERT INTO mailsend_phrases (id, project_id, body, updated_at, updated_by, rev) VALUES (?, NULL, 'Ancienne de l’espace', '2026-11-01T00:00:00.000Z', 'Ailleurs', 1)`, OTHER_ID);
    await app.call('mailsend.setWorkspacePhrase', { body: 'Nouvelle de l’espace', rev: 1 });
    expect(db.all('SELECT id, body, rev FROM mailsend_phrases')).toEqual([{ id: OTHER_ID, body: 'Nouvelle de l’espace', rev: 2 }]);
  });

  it('mise à jour qui ne change aucune ligne : erreur, aucun événement inscrit, phrase inchangée', async () => {
    const { app, alpha, db, events } = await solo();
    await app.call('mailsend.setProjectPhrase', { projectId: alpha.id, body: 'Première : {{reunion}}', rev: 0 });
    const n = events().length;
    // Une mise à jour ignorée par la base (aucune ligne changée) : SQLite `RAISE(IGNORE)`.
    db.exec(`CREATE TRIGGER essai_ignore BEFORE UPDATE ON mailsend_phrases BEGIN SELECT RAISE(IGNORE); END`);
    const e = await refused(app.call('mailsend.setProjectPhrase', { projectId: alpha.id, body: 'Seconde : {{reunion}}', rev: 1 }));
    expect(e.code).toBe('CONFLICT');
    expect(events()).toHaveLength(n);
    db.exec('DROP TRIGGER essai_ignore');
    expect((await app.call('mailsend.phrase', { projectId: alpha.id })).project).toMatchObject({ body: 'Première : {{reunion}}', rev: 1 });
  });
});
