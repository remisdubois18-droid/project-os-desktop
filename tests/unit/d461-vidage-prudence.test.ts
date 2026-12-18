/**
 * D-461 (relecture) — vidage du dossier des fichiers mis de côté (`emptySetAside`), cas de prudence :
 * - un sous-dossier remplacé par un lien **pendant** le vidage : le dossier est relu avant chaque retrait, rien n'est retiré à
 *   travers le lien, la cible reste intacte ;
 * - un sous-dossier sur un autre disque (point de montage) : laissé, son contenu intact (essai mené seulement là où l'on peut monter
 *   un disque en mémoire, sous Linux en administrateur) ;
 * - Windows (plateforme simulée) : un fichier en lecture seule lié physiquement à un autre nom est laissé ; seul, il est retiré.
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { emptySetAside } from '../../src/backend/workspace/set-aside-folder';
import { SET_ASIDE_DIR } from '../../src/backend/workspace/orphan-files';

let root: string;
let ws: string;
let aside: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'd461-vidage-'));
  ws = join(root, 'espace');
  aside = join(ws, SET_ASIDE_DIR);
  mkdirSync(aside, { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('D-461 : vidage prudent des fichiers mis de côté', () => {
  it.skipIf(process.platform === 'win32')('dossier daté remplacé par un lien pendant le vidage : rien n’est retiré à travers le lien', () => {
    const dated = join(aside, '20261218-101500');
    mkdirSync(dated);
    for (const n of ['a.docx', 'b.docx', 'c.docx']) writeFileSync(join(dated, n), 'mis de côté');
    const outside = join(root, 'dehors');
    mkdirSync(outside);
    for (const n of ['a.docx', 'b.docx', 'c.docx']) writeFileSync(join(outside, n), 'précieux');
    let swapped = false;
    const r = emptySetAside(
      ws,
      (p) => {
        unlinkSync(p);
        if (!swapped) {
          // Après le premier retrait : le dossier daté est déplacé et un lien vers « dehors » prend sa place.
          swapped = true;
          renameSync(dated, join(root, 'deplace'));
          symlinkSync(outside, dated, 'dir');
        }
      },
    );
    expect(swapped).toBe(true);
    for (const n of ['a.docx', 'b.docx', 'c.docx']) expect(readFileSync(join(outside, n), 'utf8')).toBe('précieux');
    expect(r.removed).toBe(1);
    expect(r.left).toBeGreaterThanOrEqual(2);
    expect(existsSync(aside)).toBe(true);
  });

  it('sous-dossier sur un autre disque (point de montage) : laissé, contenu intact', (ctx) => {
    if (process.platform !== 'linux') return ctx.skip();
    const mnt = join(aside, '20261218-101500', 'monte');
    mkdirSync(mnt, { recursive: true });
    try {
      execFileSync('mount', ['-t', 'tmpfs', 'none', mnt], { stdio: 'ignore' });
    } catch {
      return ctx.skip(); // pas le droit de monter un disque ici (poste ordinaire, CI) : essai sans objet
    }
    try {
      writeFileSync(join(mnt, 'autre-disque.txt'), 'à garder');
      writeFileSync(join(aside, '20261218-101500', 'local.txt'), 'à retirer');
      const r = emptySetAside(ws);
      expect(r).toMatchObject({ removed: 1, left: 1 });
      expect(readFileSync(join(mnt, 'autre-disque.txt'), 'utf8')).toBe('à garder');
    } finally {
      execFileSync('umount', [mnt], { stdio: 'ignore' });
    }
  });

  it('Windows (simulé) : fichier en lecture seule lié physiquement à un autre nom laissé ; seul, retiré', () => {
    const version = join(ws, 'version.docx');
    writeFileSync(version, 'version');
    const linked = join(aside, 'lie.docx');
    linkSync(version, linked);
    chmodSync(version, 0o444);
    const alone = join(aside, 'seul.docx');
    writeFileSync(alone, 'seul');
    chmodSync(alone, 0o444);
    const r = emptySetAside(ws, unlinkSync, 'win32');
    expect(r).toMatchObject({ removed: 1, left: 1 });
    expect(existsSync(linked)).toBe(true);
    expect(existsSync(alone)).toBe(false);
    expect(readFileSync(version, 'utf8')).toBe('version');
    // Hors de Windows, le même fichier lié n'est qu'un nom retiré (l'attribut n'est pas touché). Sur un vrai Windows, le
    // système refuse de retirer un fichier en lecture seule : cette moitié n'a de sens qu'ailleurs.
    if (process.platform === 'win32') return;
    expect(emptySetAside(ws)).toMatchObject({ removed: 1, left: 0 });
    expect(readFileSync(version, 'utf8')).toBe('version');
  });
});
