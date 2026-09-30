/**
 * Sauvegarde et restauration du dossier du point (chantier O, `src/backend/point-admin/archive.ts`) : copie telle
 * quelle, verrou de lancement, noms dangereux, altération, manifeste.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StreamZipWriter } from '../../src/backend/modules/backup/stream-zip';
import { backupPointDirectory, POINT_LOCK, POINT_MANIFEST, restorePointDirectory } from '../../src/backend/point-admin/archive';
import { certificateSha256 } from '../../src/backend/point-admin/certificate';
import { heldPointLock, newLockNonce, releasePointLock, requestPointStop, STALE_MS, writePointLock } from '../../src/backend/point-admin/lock';
import { PosError } from '../../src/core/contracts/errors';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-point-archive-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return PosError.is(e) ? e.code : `autre: ${String(e)}`;
  }
  return 'aucune erreur';
}

function point(dir: string): void {
  mkdirSync(join(dir, 'espace', 'files'), { recursive: true });
  writeFileSync(join(dir, 'espace', 'project-os-workspace.json'), '{"format":"project-os/workspace"}');
  writeFileSync(join(dir, 'espace', 'workspace.sqlite'), Buffer.alloc(300_000, 7));
  writeFileSync(join(dir, 'jetons-des-comptes.json'), '{"tokens":[],"nodes":[]}');
  mkdirSync(join(dir, 'reglages'));
  writeFileSync(join(dir, 'reglages', 'réglages é.json'), '{}');
}

/** Archive fabriquée à la main (entrées et manifeste au choix). */
function forge(path: string, entries: { name: string; data: Buffer }[], manifest: unknown): void {
  const w = new StreamZipWriter(path);
  const drain = (g: Generator) => {
    for (let r = g.next(); !r.done; r = g.next());
  };
  for (const e of entries) drain(w.add(e.name, { kind: 'buffer', data: e.data }, new Date()));
  drain(w.add(POINT_MANIFEST, { kind: 'buffer', data: Buffer.from(JSON.stringify(manifest)) }, new Date()));
  w.finish();
}
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

describe('dossier du point : sauvegarde et restauration', () => {
  it('copie telle quelle (noms accentués compris), verrou exclu, restauration identique', async () => {
    const dir = join(root, 'point');
    point(dir);
    // Verrou d'un processus mort : ignoré et exclu.
    writeFileSync(join(dir, POINT_LOCK), '999999999');
    const r = await backupPointDirectory(dir, join(root, 'a.zip'));
    expect(r.files).toBe(4);
    const out = join(root, 'restaure');
    await restorePointDirectory(join(root, 'a.zip'), out);
    expect(readFileSync(join(out, 'espace', 'workspace.sqlite')).equals(readFileSync(join(dir, 'espace', 'workspace.sqlite')))).toBe(true);
    expect(existsSync(join(out, 'reglages', 'réglages é.json'))).toBe(true);
    expect(existsSync(join(out, POINT_LOCK))).toBe(false);
  });

  it('point en marche (verrou vivant) : sauvegarde refusée ; dossier sans espace : refusé', async () => {
    const dir = join(root, 'point');
    point(dir);
    writeFileSync(join(dir, POINT_LOCK), JSON.stringify({ pid: process.pid, nonce: newLockNonce(), startedAt: '' }));
    expect(await code(backupPointDirectory(dir, join(root, 'a.zip')))).toBe('CONFLICT');
    expect(existsSync(join(root, 'a.zip'))).toBe(false);
    mkdirSync(join(root, 'vide'));
    expect(await code(backupPointDirectory(join(root, 'vide'), join(root, 'b.zip')))).toBe('VALIDATION');
  });

  it('archive altérée, incomplète, étrangère ou à noms dangereux : refusée, rien de restauré', async () => {
    const good = Buffer.from('contenu');
    const base = [{ name: 'espace/project-os-workspace.json', data: good }];
    const files = (list: { name: string; data: Buffer }[]) => list.map((e) => ({ name: e.name, size: e.data.length, sha256: sha(e.data) }));
    const cases: [string, { name: string; data: Buffer }[], unknown][] = [
      ['altérée', base, { format: 'project-os/point-backup', version: 1, files: [{ ...files(base)[0], sha256: sha(Buffer.from('autre')) }] }],
      ['incomplète', base, { format: 'project-os/point-backup', version: 1, files: [...files(base), { name: 'x', size: 1, sha256: sha(good) }] }],
      ['étrangère', base, { format: 'project-os/backup', version: 1, files: files(base) }],
      ['trop récente', base, { format: 'project-os/point-backup', version: 99, files: files(base) }],
      ['remontée', [...base, { name: '../evasion', data: good }], { format: 'project-os/point-backup', version: 1, files: files([...base, { name: '../evasion', data: good }]) }],
      ['absolue', [...base, { name: '/etc/x', data: good }], { format: 'project-os/point-backup', version: 1, files: files([...base, { name: '/etc/x', data: good }]) }],
      ['sans espace', [{ name: 'a', data: good }], { format: 'project-os/point-backup', version: 1, files: files([{ name: 'a', data: good }]) }],
    ];
    for (const [label, entries, manifest] of cases) {
      const archive = join(root, `${label}.zip`);
      forge(archive, entries, manifest);
      const out = join(root, 'sortie', label);
      expect(await code(restorePointDirectory(archive, out)), label).toBe('VALIDATION');
      expect(existsSync(out), label).toBe(false);
    }
    expect(existsSync(join(root, 'evasion'))).toBe(false);
    expect(existsSync(join(root, 'sortie', 'evasion'))).toBe(false);
  });

  it('verrou : tenu seulement avec processus vivant ET battement récent ; ancien format ou périmé : ignoré (MC10-O-1)', () => {
    const dir = join(root, 'point');
    point(dir);
    const lock = join(dir, POINT_LOCK);
    writeFileSync(lock, String(process.pid));
    expect(heldPointLock(dir)).toBeNull();
    writeFileSync(lock, JSON.stringify({ pid: process.pid, nonce: newLockNonce(), startedAt: '' }));
    expect(heldPointLock(dir)?.pid).toBe(process.pid);
    const old = new Date(Date.now() - STALE_MS - 5_000);
    utimesSync(lock, old, old);
    expect(heldPointLock(dir)).toBeNull();
    writeFileSync(lock, JSON.stringify({ pid: 999_999_999, nonce: newLockNonce(), startedAt: '' }));
    expect(heldPointLock(dir)).toBeNull();
  });

  it('retrait du verrou seulement par son nonce ; écritures jamais à travers un lien (MC11-O-3, MC11-O-6)', async () => {
    const dir = join(root, 'point');
    point(dir);
    const mine = newLockNonce();
    writePointLock(dir, { pid: process.pid, nonce: mine, startedAt: '' });
    releasePointLock(dir, newLockNonce());
    expect(heldPointLock(dir)?.nonce).toBe(mine);
    releasePointLock(dir, mine);
    expect(heldPointLock(dir)).toBeNull();
    const { symlinkSync } = await import('node:fs');
    const victim = join(root, 'victime.txt');
    writeFileSync(victim, 'intact');
    symlinkSync(victim, join(dir, 'point-admin.stop'));
    requestPointStop(dir, mine);
    symlinkSync(victim, join(dir, POINT_LOCK));
    writePointLock(dir, { pid: process.pid, nonce: mine, startedAt: '' });
    expect(readFileSync(victim, 'utf8')).toBe('intact');
  });

  it('remplacement réservé à une archive de point ; archive hors du dossier du point sur le chemin réel (MC10-O-2)', async () => {
    const dir = join(root, 'point');
    point(dir);
    const other = join(root, 'base.sqlite');
    writeFileSync(other, 'précieux');
    expect(await code(backupPointDirectory(dir, other, { overwrite: true }))).toBe('VALIDATION');
    expect(readFileSync(other, 'utf8')).toBe('précieux');
    await backupPointDirectory(dir, join(root, 'a.zip'));
    expect((await backupPointDirectory(dir, join(root, 'a.zip'), { overwrite: true })).files).toBe(4);
    const { symlinkSync } = await import('node:fs');
    symlinkSync(join(dir, 'espace'), join(root, 'lien'));
    expect(await code(backupPointDirectory(dir, join(root, 'lien', 'x.zip')))).toBe('VALIDATION');
  });

  it('empreinte d’un certificat PEM ; contenu illisible refusé', () => {
    expect(() => certificateSha256('pas un certificat')).toThrow(/Certificat illisible/);
  });
});
