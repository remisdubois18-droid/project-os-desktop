/**
 * Mandat D-288, tranche x-b1 (EXT-B1) — calcul du diagnostic des pièces du « Dossier des documents » partagé après une
 * restauration : trois classes, trois états, borne de 50 avec le total, tri, libellés sans chemin ni identifiant, sauvegarde
 * sans liste exclue. Base SQLite réelle réduite aux tables lues ; dossier partagé réel (dossier temporaire).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Root lit tout : l'accès refusé est simulé sur `lstatSync` pour les chemins qui contiennent un des segments marqués. */
const denied = vi.hoisted(() => new Set<string>());
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const lstatSync = ((path: string, ...rest: unknown[]) => {
    if ([...denied].some((d) => String(path).includes(d))) throw Object.assign(new Error(`EACCES: permission denied, lstat '${String(path)}'`), { code: 'EACCES' });
    return (real.lstatSync as (...a: unknown[]) => unknown)(path, ...rest);
  }) as typeof real.lstatSync;
  return { ...real, default: { ...real, lstatSync }, lstatSync };
});
import { SqliteDb } from '../../src/backend/db/sqlite';
import { DIAGNOSTIC_LIST_MAX, DIAGNOSTIC_PAUSE_EVERY, diagnoseSharedDocuments } from '../../src/backend/workspace/shared-documents-diagnostic';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
let root: string;
let folder: string;
let db: SqliteDb;

beforeEach(() => {
  denied.clear();
  root = mkdtempSync(join(tmpdir(), 'pos-xb1-'));
  folder = join(root, 'partage');
  mkdirSync(folder);
  db = new SqliteDb(join(root, 'base.sqlite'));
  db.exec(`
    CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE items (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, ref TEXT NOT NULL, title TEXT NOT NULL);
    CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL, version INTEGER NOT NULL, relative_path TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL);
    CREATE TABLE document_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE document_template_versions (id TEXT PRIMARY KEY, template_id TEXT NOT NULL, version INTEGER NOT NULL, relative_path TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL);
    INSERT INTO projects VALUES ('p-tilleuls', 'École des Tilleuls'), ('p-arbres', 'Groupe scolaire des Arbres');
  `);
});
afterEach(() => {
  db.close();
  rmSync(root, { recursive: true, force: true });
});

/** Version de document : fichier écrit dans le dossier partagé (`write`) avec le contenu enregistré, ou un autre. */
function version(o: { id: string; project: string; ref: string; title: string; v: number; content?: string; write?: 'same' | 'other' | 'none' }): string {
  const content = o.content ?? `${o.title} v${o.v}`;
  const rel = `files/documents/${o.id}/v${o.v}.odt`;
  if (!db.get('SELECT 1 FROM items WHERE id = ?', o.id)) db.run('INSERT INTO items VALUES (?, ?, ?, ?)', o.id, o.project, o.ref, o.title);
  db.run('INSERT INTO document_versions VALUES (?, ?, ?, ?, ?, ?)', `${o.id}-v${o.v}`, o.id, o.v, rel, Buffer.byteLength(content), sha(content));
  const write = o.write ?? 'same';
  if (write !== 'none') {
    mkdirSync(join(folder, o.id), { recursive: true });
    writeFileSync(join(folder, o.id, `v${o.v}.odt`), write === 'same' ? content : `${content} modifié`);
  }
  return rel;
}

describe('x-b1 — diagnostic des pièces du dossier partagé', () => {
  it('classe les pièces en trois classes et trois états', async () => {
    const restoredRel = version({ id: 'doc-a', project: 'p-tilleuls', ref: 'DOC-1', title: 'Note de cadrage', v: 1, write: 'none' });
    const present = version({ id: 'doc-b', project: 'p-tilleuls', ref: 'PV-1', title: 'PV de recette', v: 1 });
    const missing = version({ id: 'doc-b', project: 'p-tilleuls', ref: 'PV-1', title: 'PV de recette', v: 2, write: 'none' });
    const altered = version({ id: 'doc-c', project: 'p-tilleuls', ref: 'PL-1', title: 'Plan de câblage', v: 3, write: 'other' });
    const unreadable = version({ id: 'doc-d', project: 'p-arbres', ref: 'CR-1', title: 'Compte rendu', v: 1 });
    const excluded = [present, missing, altered, unreadable];
    expect(excluded).not.toContain(restoredRel);
    const d = await diagnoseSharedDocuments(db, root, excluded, folder, {
      hashFile: async (p) => {
        if (p.includes('doc-d')) throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' });
        const { sha256File } = await import('../../src/backend/util/hash');
        return sha256File(p);
      },
    });
    expect(d).toMatchObject({ restored: 1, present: 1, problems: 3, missing: 1, altered: 1, unverified: 1, total: 3 });
    expect(d.list.map((p) => [p.project, p.reference, p.title, p.version, p.state])).toEqual([
      ['École des Tilleuls', 'PL-1', 'Plan de câblage', 3, 'altered'],
      ['École des Tilleuls', 'PV-1', 'PV de recette', 2, 'missing'],
      ['Groupe scolaire des Arbres', 'CR-1', 'Compte rendu', 1, 'unverified'],
    ]);
  });

  it('l’empreinte compte : un fichier présent au contenu différent n’est pas « présent »', async () => {
    const rel = version({ id: 'doc-c', project: 'p-tilleuls', ref: 'PL-1', title: 'Plan de câblage', v: 3, write: 'other' });
    const d = await diagnoseSharedDocuments(db, root, [rel], folder);
    expect(d.present).toBe(0);
    expect(d.altered).toBe(1);
  });

  it('borne la liste à 50 lignes et donne le total', async () => {
    const excluded = Array.from({ length: 63 }, (_, i) => version({ id: `doc-${String(i).padStart(2, '0')}`, project: 'p-tilleuls', ref: `D-${i}`, title: `Pièce ${i}`, v: 1, write: 'none' }));
    const d = await diagnoseSharedDocuments(db, root, excluded, folder);
    expect(DIAGNOSTIC_LIST_MAX).toBe(50);
    expect(d.list).toHaveLength(50);
    expect(d.total).toBe(63);
    expect(d.problems).toBe(63);
    expect(d.missing).toBe(63);
  });

  it('trie par projet, document puis version ; les modèles en dernier', async () => {
    const excluded = [
      version({ id: 'z', project: 'p-tilleuls', ref: 'PV-1', title: 'PV de recette', v: 2, write: 'none' }),
      version({ id: 'z', project: 'p-tilleuls', ref: 'PV-1', title: 'PV de recette', v: 1, write: 'none' }),
      version({ id: 'y', project: 'p-arbres', ref: 'PV-1', title: 'PV de recette', v: 1, write: 'none' }),
      version({ id: 'x', project: 'p-tilleuls', ref: 'DOC-1', title: 'Note', v: 1, write: 'none' }),
    ];
    db.run(`INSERT INTO document_templates VALUES ('t1', 'Modèle de PV')`);
    db.run(`INSERT INTO document_template_versions VALUES ('t1-v1', 't1', 1, 'files/documents/modeles/t1/v1.odt', 3, ?)`, sha('abc'));
    excluded.push('files/documents/modeles/t1/v1.odt');
    const d = await diagnoseSharedDocuments(db, root, excluded, folder);
    expect(d.list.map((p) => `${p.project ?? '—'}|${p.reference ?? '—'}|${p.version}|${p.kind}`)).toEqual([
      'École des Tilleuls|DOC-1|1|document',
      'École des Tilleuls|PV-1|1|document',
      'École des Tilleuls|PV-1|2|document',
      'Groupe scolaire des Arbres|PV-1|1|document',
      '—|—|1|template',
    ]);
    expect(d.list[4]!.title).toBe('Modèle de PV');
  });

  it('les lignes ne portent ni chemin interne ni identifiant', async () => {
    const rel = version({ id: 'doc-identifiant-0123', project: 'p-tilleuls', ref: 'PV-1', title: 'PV de recette', v: 2, write: 'none' });
    const d = await diagnoseSharedDocuments(db, root, [rel], folder);
    const text = JSON.stringify(d);
    expect(text).not.toContain('files/documents');
    expect(text).not.toContain('doc-identifiant-0123');
    expect(text).not.toContain('p-tilleuls');
    expect(text).not.toContain(folder);
  });

  it('sans liste exclue (documents dans la sauvegarde) : classe 1 seule', async () => {
    version({ id: 'doc-a', project: 'p-tilleuls', ref: 'DOC-1', title: 'Note', v: 1, write: 'none' });
    version({ id: 'doc-a', project: 'p-tilleuls', ref: 'DOC-1', title: 'Note', v: 2, write: 'none' });
    const d = await diagnoseSharedDocuments(db, root, [], null);
    expect(d).toEqual({ restored: 2, present: 0, problems: 0, missing: 0, altered: 0, unverified: 0, list: [], total: 0 });
  });

  it('dossier partagé injoignable : rien n’est prouvé absent, toutes les pièces sont « non vérifiées »', async () => {
    const a = version({ id: 'a', project: 'p-tilleuls', ref: 'A', title: 'A', v: 1 });
    const b = version({ id: 'b', project: 'p-tilleuls', ref: 'B', title: 'B', v: 1, write: 'none' });
    const d = await diagnoseSharedDocuments(db, root, [a, b], join(root, 'lecteur-deconnecte'));
    expect(d).toMatchObject({ present: 0, problems: 2, missing: 0, unverified: 2 });
  });

  it('accès refusé sur un dossier en chemin : « non vérifiée », jamais « introuvable » ; absence prouvée : « introuvable »', async () => {
    const a = version({ id: 'doc-refuse', project: 'p-tilleuls', ref: 'A', title: 'A', v: 1 });
    const b = version({ id: 'doc-absent', project: 'p-tilleuls', ref: 'B', title: 'B', v: 1, write: 'none' });
    denied.add('doc-refuse');
    const d = await diagnoseSharedDocuments(db, root, [a, b], folder);
    expect(d.list.map((p) => [p.reference, p.state])).toEqual([['A', 'unverified'], ['B', 'missing']]);
  });

  it('lien ou jonction en chemin, ou pièce qui est un lien : « non vérifiée »', async () => {
    const elsewhere = join(root, 'ailleurs');
    mkdirSync(join(elsewhere, 'doc-lien'), { recursive: true });
    const a = version({ id: 'doc-lien', project: 'p-tilleuls', ref: 'A', title: 'A', v: 1, write: 'none' });
    writeFileSync(join(elsewhere, 'doc-lien', 'v1.odt'), 'A v1');
    symlinkSync(join(elsewhere, 'doc-lien'), join(folder, 'doc-lien'));
    const b = version({ id: 'doc-fichier-lien', project: 'p-tilleuls', ref: 'B', title: 'B', v: 1, write: 'none' });
    mkdirSync(join(folder, 'doc-fichier-lien'));
    symlinkSync(join(elsewhere, 'doc-lien', 'v1.odt'), join(folder, 'doc-fichier-lien', 'v1.odt'));
    const d = await diagnoseSharedDocuments(db, root, [a, b], folder);
    expect(d.list.map((p) => [p.reference, p.state])).toEqual([['A', 'unverified'], ['B', 'unverified']]);
  });

  it('la taille d’abord : autre taille, « autre contenu » sans lire le fichier ; même taille, l’empreinte tranche', async () => {
    const bigger = version({ id: 'doc-taille', project: 'p-tilleuls', ref: 'A', title: 'A', v: 1, write: 'other' });
    const sameSize = version({ id: 'doc-octet', project: 'p-tilleuls', ref: 'B', title: 'B', v: 1, content: 'abcdef', write: 'none' });
    mkdirSync(join(folder, 'doc-octet'));
    writeFileSync(join(folder, 'doc-octet', 'v1.odt'), 'abcdeX');
    const read: string[] = [];
    const { sha256File } = await import('../../src/backend/util/hash');
    const d = await diagnoseSharedDocuments(db, root, [bigger, sameSize], folder, { hashFile: async (p) => (read.push(p), sha256File(p)) });
    expect(d.list.map((p) => [p.reference, p.state])).toEqual([['A', 'altered'], ['B', 'altered']]);
    expect(read).toHaveLength(1);
    expect(read[0]).toContain('doc-octet');
  });

  it('rend la main pendant la boucle : une annulation demandée pendant une pause est vue avant la fin', async () => {
    const excluded = Array.from({ length: 3 * DIAGNOSTIC_PAUSE_EVERY }, (_, i) => version({ id: `m-${i}`, project: 'p-tilleuls', ref: `M-${i}`, title: `M ${i}`, v: 1, write: 'none' }));
    let aborted = false;
    let pauses = 0;
    let examined = 0;
    await expect(
      diagnoseSharedDocuments(db, root, excluded, folder, {
        pause: async () => {
          pauses++;
          await new Promise<void>((r) => setImmediate(r));
          aborted = true;
        },
        checkAborted: () => {
          if (aborted) throw new Error('annulé');
          examined++;
        },
      }),
    ).rejects.toThrow('annulé');
    expect(pauses).toBe(1);
    expect(examined).toBe(DIAGNOSTIC_PAUSE_EVERY);
  });

  it('rend la progression en octets et s’arrête sur annulation', async () => {
    const a = version({ id: 'a', project: 'p-tilleuls', ref: 'A', title: 'A', v: 1, content: 'aaaa' });
    const b = version({ id: 'b', project: 'p-tilleuls', ref: 'B', title: 'B', v: 1, content: 'bbbbbb' });
    const seen: [number, number][] = [];
    await diagnoseSharedDocuments(db, root, [a, b], folder, { onProgress: (d, t) => seen.push([d, t]) });
    expect(seen[0]).toEqual([0, 10]);
    expect(seen.at(-1)).toEqual([10, 10]);
    let n = 0;
    await expect(
      diagnoseSharedDocuments(db, root, [a, b], folder, {
        checkAborted: () => {
          if (++n === 2) throw new Error('annulé');
        },
      }),
    ).rejects.toThrow('annulé');
  });
});
