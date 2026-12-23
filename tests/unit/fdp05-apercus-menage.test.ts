/**
 * FDP-05 (audit du 21/12/2026) — les aperçus PDF en clair laissés dans le dossier temporaire par un arrêt brutal sont
 * retirés au lancement suivant (`cleanStalePrivateDirs`, appelé par le processus principal avant la partie locale).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { PreviewStore } from '../../src/backend/modules/documents/conversions';
import { cleanStalePrivateDirs, LENT_PREFIX, PREVIEW_PREFIX, temporaryFolder } from '../../src/backend/util/private-dir';

const parent = mkdtempSync(join(tmpdir(), 'pos-fdp05-'));
afterAll(() => rmSync(parent, { recursive: true, force: true }));

/** Numéro d'un processus terminé (lancé puis attendu). */
const deadPid = (): number => {
  const r = spawnSync(process.execPath, ['-e', '']);
  return r.pid!;
};
const previewDir = (name: string, owner: number | null, prefix = PREVIEW_PREFIX): string => {
  const dir = join(parent, `${prefix}${name}`);
  mkdirSync(dir, { mode: 0o700 });
  writeFileSync(join(dir, '01a2965b-v1.pdf'), '%PDF-1.4 CANARI');
  if (owner !== null) writeFileSync(join(dir, '.processus'), String(owner));
  return dir;
};

describe('ménage des aperçus au lancement (FDP-05)', () => {
  it('retire le dossier d’un processus disparu et celui d’une version d’avant (sans numéro) ; garde celui d’un processus vivant', () => {
    const dead = previewDir('mort', deadPid());
    const legacy = previewDir('ancien', null);
    const alive = previewDir('vivant', process.pid);
    const garbled = previewDir('illisible', null);
    writeFileSync(join(garbled, '.processus'), 'pas un nombre');
    const lent = previewDir('prete', deadPid(), LENT_PREFIX);
    const removed = cleanStalePrivateDirs(parent);
    expect(removed.sort()).toEqual([dead, garbled, legacy, lent].sort());
    expect(existsSync(dead)).toBe(false);
    expect(existsSync(legacy)).toBe(false);
    expect(existsSync(alive)).toBe(true);
    rmSync(alive, { recursive: true });
  });

  it('dossiers de travail (D-500) : celui d’un processus disparu part avec sa copie en clair, celui d’un processus vivant et un nom voisin restent', () => {
    const own = temporaryFolder('project-os-converti-', parent);
    const dead = join(parent, `project-os-converti-p${deadPid()}-aB3dE_`);
    const other = join(parent, 'project-os-converti-du-mois');
    for (const dir of [dead, other]) mkdirSync(dir);
    writeFileSync(join(dead, 'copie.docx'), 'en clair', { mode: 0o400 });
    expect(cleanStalePrivateDirs(parent)).toEqual([dead]);
    expect([existsSync(dead), existsSync(own), existsSync(other)]).toEqual([false, true, true]);
  });

  it('tout dossier provisoire de la partie locale passe par `temporaryFolder`, que le lancement suivant sait retirer', () => {
    const sources = (readdirSync(join(__dirname, '../../src/backend'), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
    const direct = sources.filter((f) => /mkdtemp(Sync)?\(\s*join\(\s*tmpdir\(\)/.test(readFileSync(join(__dirname, '../../src/backend', f), 'utf8')));
    expect(direct).toEqual([join('util', 'private-dir.ts')]);
  });

  it('ne suit jamais un lien et ne touche à rien d’autre du dossier temporaire', () => {
    const outside = mkdtempSync(join(tmpdir(), 'pos-fdp05-cible-'));
    writeFileSync(join(outside, 'garde.txt'), 'x');
    let linked = false;
    try {
      symlinkSync(outside, join(parent, `${PREVIEW_PREFIX}lien`));
      linked = true;
    } catch {
      /* liens refusés sur ce poste */
    }
    writeFileSync(join(parent, `${PREVIEW_PREFIX}fichier`), 'x');
    mkdirSync(join(parent, 'autre-dossier'));
    expect(cleanStalePrivateDirs(parent)).toEqual([]);
    expect(existsSync(join(outside, 'garde.txt'))).toBe(true);
    if (linked) expect(existsSync(join(parent, `${PREVIEW_PREFIX}lien`))).toBe(true);
    expect(existsSync(join(parent, 'autre-dossier'))).toBe(true);
    rmSync(outside, { recursive: true, force: true });
  });

  it('dossier absent ou illisible : rien, sans erreur', () => {
    expect(cleanStalePrivateDirs(join(parent, 'nexiste-pas'))).toEqual([]);
  });

  it('un aperçu écrit porte le numéro de son processus (reconnu vivant tant qu’il tourne)', () => {
    const store = new PreviewStore();
    try {
      const path = store.write('essai-v1.pdf', new Uint8Array([37, 80, 68, 70]));
      const dir = store.directory!;
      expect(path.startsWith(dir)).toBe(true);
      expect(readFileSync(join(dir, '.processus'), 'utf8')).toBe(String(process.pid));
      expect(readdirSync(dir).sort()).toEqual(['.processus', 'essai-v1.pdf']);
      expect(cleanStalePrivateDirs(join(dir, '..')).includes(dir)).toBe(false);
      expect(existsSync(path)).toBe(true);
    } finally {
      store.dispose();
    }
  });

  it('le processus principal fait le ménage avant de lancer la partie locale', () => {
    const main = readFileSync(join(__dirname, '../../src/main/main.ts'), 'utf8');
    expect(main.indexOf('cleanStalePrivateDirs();')).toBeGreaterThan(0);
    expect(main.indexOf('cleanStalePrivateDirs();')).toBeLessThan(main.indexOf('forkBackendProcess()'));
  });
});
