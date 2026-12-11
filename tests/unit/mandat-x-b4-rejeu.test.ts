/**
 * Mandat D-288, tranche x-b4 (EXT-B4, partie sans Q9) — calcul du rejeu du diagnostic des pièces sur un espace ouvert et de la
 * date de la sauvegarde du partage à demander. Base SQLite réelle réduite aux tables lues ; dossier partagé réel (temporaire).
 *
 * - Date à demander : création de la plus récente des pièces introuvables ou d'un autre contenu ; ni les pièces présentes ni les
 *   pièces non vérifiées ne la déplacent ; aucune : pas de date.
 * - Rejeu : sans dossier partagé rattaché, toutes les pièces sont dans l'espace ; dossier rattaché et joignable, toutes les pièces
 *   rangées sous `files/documents/` y sont contrôlées (même règle que la sauvegarde) ; dossier injoignable, rien d'autre n'est lu.
 * - Lecture seule : ni le dossier partagé, ni la base, ni le rattachement ne changent.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { attachDocumentsFolder, documentsFolderOf } from '../../src/backend/workspace/integrity';
import { diagnoseSharedDocuments, replayDocumentsDiagnostic, sharedFolderPieces } from '../../src/backend/workspace/shared-documents-diagnostic';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
let root: string;
let workspace: string;
let folder: string;
let db: SqliteDb;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-xb4-'));
  workspace = join(root, 'espace');
  folder = join(root, 'partage');
  mkdirSync(workspace);
  mkdirSync(folder);
  db = new SqliteDb(join(workspace, 'base.sqlite'));
  db.exec(`
    CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE items (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, ref TEXT NOT NULL, title TEXT NOT NULL);
    CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL, version INTEGER NOT NULL, relative_path TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE document_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE document_template_versions (id TEXT PRIMARY KEY, template_id TEXT NOT NULL, version INTEGER NOT NULL, relative_path TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, created_at TEXT NOT NULL);
    INSERT INTO projects VALUES ('p-tilleuls', 'École des Tilleuls');
  `);
});
afterEach(() => {
  attachDocumentsFolder(db, null);
  db.close();
  rmSync(root, { recursive: true, force: true });
});

/** Version de document créée le `at` ; fichier écrit dans le dossier partagé (`write`) avec le contenu enregistré, ou un autre. */
function version(o: { id: string; title: string; v: number; at: string; write?: 'same' | 'other' | 'none' }): string {
  const content = `${o.title} v${o.v}`;
  const rel = `files/documents/${o.id}/v${o.v}.odt`;
  if (!db.get('SELECT 1 FROM items WHERE id = ?', o.id)) db.run('INSERT INTO items VALUES (?, ?, ?, ?)', o.id, 'p-tilleuls', o.id.toUpperCase(), o.title);
  db.run('INSERT INTO document_versions VALUES (?, ?, ?, ?, ?, ?, ?)', `${o.id}-v${o.v}`, o.id, o.v, rel, Buffer.byteLength(content), sha(content), o.at);
  const write = o.write ?? 'same';
  if (write !== 'none') {
    mkdirSync(join(folder, o.id), { recursive: true });
    writeFileSync(join(folder, o.id, `v${o.v}.odt`), write === 'same' ? content : `${content} remplacé`);
  }
  return rel;
}

/** Contenu du dossier partagé : chemin, taille, date de modification (preuve de la lecture seule). */
function snapshot(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      const st = statSync(p);
      out.push(`${p}|${st.size}|${st.mtimeMs}`);
      if (st.isDirectory()) walk(p);
    }
  };
  walk(dir);
  return out;
}

describe('x-b4 — date de la sauvegarde du partage à demander', () => {
  it('création de la plus récente des pièces introuvables ou d’un autre contenu', async () => {
    const a = version({ id: 'pv', title: 'PV de recette', v: 1, at: '2026-11-02T09:00:00.000Z', write: 'none' });
    const b = version({ id: 'plan', title: 'Plan de câblage', v: 2, at: '2026-12-04T13:05:00.000Z', write: 'other' });
    const c = version({ id: 'note', title: 'Note', v: 1, at: '2026-12-08T10:00:00.000Z' });
    const d = await diagnoseSharedDocuments(db, workspace, [a, b, c], folder);
    expect(d).toMatchObject({ present: 1, missing: 1, altered: 1 });
    expect(d.requestFrom).toBe('2026-12-04T13:05:00.000Z');
  });

  it('une pièce non vérifiée ne déplace pas la date ; sans pièce introuvable ni différente, pas de date', async () => {
    const a = version({ id: 'pv', title: 'PV de recette', v: 1, at: '2026-11-02T09:00:00.000Z', write: 'none' });
    const b = version({ id: 'cr', title: 'Compte rendu', v: 1, at: '2026-12-09T08:00:00.000Z' });
    const eio = async () => {
      throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' });
    };
    const d = await diagnoseSharedDocuments(db, workspace, [a, b], folder, { hashFile: eio });
    expect(d).toMatchObject({ missing: 1, unverified: 1 });
    expect(d.requestFrom).toBe('2026-11-02T09:00:00.000Z');
    const only = await diagnoseSharedDocuments(db, workspace, [b], folder, { hashFile: eio });
    expect(only.unverified).toBe(1);
    expect(only.requestFrom).toBeUndefined();
  });

  it('maximum par l’instant, pas par le texte : un autre décalage horaire compte juste, une date illisible est ignorée', async () => {
    // 15:05+02:00 = 13:05Z, plus ancien que 13:30Z, alors que le texte « 2026-12-04T15… » se classe après « 2026-12-04T13… ».
    const a = version({ id: 'pv', title: 'PV de recette', v: 1, at: '2026-12-04T15:05:00+02:00', write: 'none' });
    const b = version({ id: 'plan', title: 'Plan de câblage', v: 1, at: '2026-12-04T13:30:00.000Z', write: 'none' });
    const c = version({ id: 'note', title: 'Note', v: 1, at: 'pas une date', write: 'none' });
    const d = await diagnoseSharedDocuments(db, workspace, [a, b, c], folder);
    expect(d.missing).toBe(3);
    expect(d.requestFrom).toBe('2026-12-04T13:30:00.000Z');
    const only = await diagnoseSharedDocuments(db, workspace, [c], folder);
    expect(only.requestFrom).toBeUndefined();
  });

  it('au-delà des 50 lignes de la liste, la date couvre toutes les pièces', async () => {
    const excluded = Array.from({ length: 60 }, (_, i) =>
      version({ id: `d${String(i).padStart(2, '0')}`, title: `Pièce ${String(i).padStart(2, '0')}`, v: 1, at: `2026-12-${String(1 + (i % 9)).padStart(2, '0')}T10:00:00.000Z`, write: 'none' }),
    );
    // La plus récente est hors des 50 premières lignes (tri par référence).
    db.run(`UPDATE document_versions SET created_at = '2026-12-09T17:30:00.000Z' WHERE id = 'd59-v1'`);
    const d = await diagnoseSharedDocuments(db, workspace, excluded, folder);
    expect(d.list).toHaveLength(50);
    expect(d.list.map((p) => p.title)).not.toContain('Pièce 59');
    expect(d.requestFrom).toBe('2026-12-09T17:30:00.000Z');
  });
});

describe('x-b4 — rejeu du diagnostic sur l’espace ouvert', () => {
  it('pièces rangées dans le dossier partagé rattaché : même règle que la sauvegarde', async () => {
    version({ id: 'pv', title: 'PV de recette', v: 1, at: '2026-11-02T09:00:00.000Z' });
    version({ id: 'plan', title: 'Plan de câblage', v: 1, at: '2026-12-04T13:05:00.000Z', write: 'none' });
    attachDocumentsFolder(db, folder);
    expect(sharedFolderPieces(db)).toEqual(['files/documents/plan/v1.odt', 'files/documents/pv/v1.odt']);
    const r = await replayDocumentsDiagnostic(db, workspace);
    expect(r.folder).toBe('reachable');
    expect(r.documents).toMatchObject({ restored: 0, present: 1, problems: 1, missing: 1, requestFrom: '2026-12-04T13:05:00.000Z' });
    expect(r.documents!.list[0]).toMatchObject({ title: 'Plan de câblage', state: 'missing' });
  });

  it('sans dossier partagé rattaché : toutes les pièces sont dans l’espace, rien n’est lu', async () => {
    version({ id: 'pv', title: 'PV de recette', v: 1, at: '2026-11-02T09:00:00.000Z', write: 'none' });
    const hashed: string[] = [];
    const r = await replayDocumentsDiagnostic(db, workspace, { hashFile: async (p) => (hashed.push(p), '') });
    expect(r).toEqual({ folder: 'none', documents: { restored: 1, present: 0, problems: 0, missing: 0, altered: 0, unverified: 0, list: [], total: 0 } });
    expect(hashed).toEqual([]);
  });

  it('dossier partagé encore injoignable : un état distinct, rien d’autre (aucune pièce lue, aucune liste)', async () => {
    version({ id: 'pv', title: 'PV de recette', v: 1, at: '2026-11-02T09:00:00.000Z' });
    const gone = join(root, 'partage-injoignable');
    attachDocumentsFolder(db, gone);
    const hashed: string[] = [];
    const r = await replayDocumentsDiagnostic(db, workspace, { hashFile: async (p) => (hashed.push(p), '') });
    expect(r).toEqual({ folder: 'unreachable', documents: null });
    expect(hashed).toEqual([]);
    expect(documentsFolderOf(db)).toBe(gone);
  });

  it('lecture seule : dossier partagé, base et rattachement inchangés', async () => {
    version({ id: 'pv', title: 'PV de recette', v: 1, at: '2026-11-02T09:00:00.000Z' });
    version({ id: 'plan', title: 'Plan de câblage', v: 1, at: '2026-12-04T13:05:00.000Z', write: 'other' });
    attachDocumentsFolder(db, folder);
    const before = snapshot(folder);
    const changes = db.get<{ n: number }>('SELECT total_changes() AS n')!.n;
    const r = await replayDocumentsDiagnostic(db, workspace);
    expect(r.documents).toMatchObject({ present: 1, altered: 1 });
    expect(snapshot(folder)).toEqual(before);
    expect(db.get<{ n: number }>('SELECT total_changes() AS n')!.n).toBe(changes);
    expect(documentsFolderOf(db)).toBe(folder);
  });

  it('dossier changé pendant le rejeu (réglage du poste) : aucun résultat mêlé, l’ancien rattachement n’est pas remis', async () => {
    version({ id: 'pv', title: 'PV de recette', v: 1, at: '2026-11-02T09:00:00.000Z' });
    attachDocumentsFolder(db, folder);
    const other = join(root, 'nouveau-partage');
    const { sha256File } = await import('../../src/backend/util/hash');
    const err = await replayDocumentsDiagnostic(db, workspace, {
      hashFile: async (p) => {
        attachDocumentsFolder(db, other);
        return sha256File(p);
      },
    }).catch((e: unknown) => e);
    expect((err as { code?: string }).code).toBe('CONFLICT');
    expect(documentsFolderOf(db)).toBe(other);
  });

  it('racine qui est un lien cassé (jonction vers un partage absent) ou un fichier : injoignable', async () => {
    version({ id: 'pv', title: 'PV de recette', v: 1, at: '2026-11-02T09:00:00.000Z' });
    const link = join(root, 'jonction');
    symlinkSync(join(root, 'cible-absente'), link);
    attachDocumentsFolder(db, link);
    expect(await replayDocumentsDiagnostic(db, workspace)).toEqual({ folder: 'unreachable', documents: null });
    const file = join(root, 'fichier');
    writeFileSync(file, 'x');
    attachDocumentsFolder(db, file);
    expect(await replayDocumentsDiagnostic(db, workspace)).toEqual({ folder: 'unreachable', documents: null });
  });

  it('annulation : le rejeu s’arrête, le rattachement reste celui de l’espace', async () => {
    for (let i = 0; i < 5; i++) version({ id: `d${i}`, title: `Pièce ${i}`, v: 1, at: '2026-12-01T10:00:00.000Z' });
    attachDocumentsFolder(db, folder);
    let seen = 0;
    const err = await replayDocumentsDiagnostic(db, workspace, {
      checkAborted: () => {
        if (++seen > 2) throw Object.assign(new Error('annulé'), { code: 'CANCELLED' });
      },
    }).catch((e: unknown) => e);
    expect((err as { code?: string }).code).toBe('CANCELLED');
    expect(documentsFolderOf(db)).toBe(folder);
  });
});
