/**
 * CH-102 / SEC-D-5 — durcissement NTFS de l'espace de travail sous Windows (pan Windows du constat).
 * Recette honnête sur Windows réel : les ACL sont relues dans la SDDL réelle (`icacls /save`), jamais
 * affirmées ; les événements du journal sont lus dans la base. Sous POSIX, les modes 0700/0600 jouent
 * le rôle équivalent (vérifiés dans `workspace-droits.test.ts`) — ce fichier ne joue rien hors Windows.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACL_MARKER_FILE, currentUserSid } from '../../src/backend/util/acl';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

const WIN = process.platform === 'win32';
let env: TestEnv;
const dirs: string[] = [];

beforeEach(() => {
  env = testEnv();
});
afterEach(() => {
  env?.cleanup();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 3 });
});

/** SDDL réelle d'un chemin, lue par `icacls /save` (ligne 2 du fichier UTF-16LE). */
function sddlOf(path: string): string {
  const out = join(tmpdir(), `pos-acl-save-${randomBytes(4).toString('hex')}.txt`);
  const r = spawnSync('icacls', [path, '/save', out], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
  expect(r.status, `icacls /save sur ${path} : ${r.stderr || r.stdout}`).toBe(0);
  const text = readFileSync(out, 'utf16le').replace(/^﻿/, '');
  rmSync(out, { force: true });
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[1] ?? '';
}
const aces = (sddl: string) => sddl.match(/\([A-Z];[^()]*\)/g) ?? [];

/** Événements `security.acl.*` du journal de l'espace ouvert, dans l'ordre. */
function aclEvents(app: BackendApp): { action: string; data: string }[] {
  const session = app.currentSession as unknown as { db: { all<T>(sql: string): T[] } } | null;
  expect(session, 'un espace est ouvert').toBeTruthy();
  return session!.db.all<{ action: string; data: string }>("SELECT action, data FROM events WHERE action LIKE 'security.acl.%' ORDER BY seq");
}

describe.skipIf(!WIN)('espace de travail : durcissement NTFS (CH-102, SEC-D-5)', () => {
  it('à la création : racine limitée au compte courant et à SYSTEM ; files/, base et sauvegardes héritent', async () => {
    const dir = join(env.workspacesDir, 'espace');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: dir, name: 'Espace' });
    const sid = currentUserSid()!;

    // Racine : héritage retiré (D:P), exactement les deux attributions attendues.
    const root = sddlOf(dir);
    expect(root.startsWith('D:P'), `héritage retiré : ${root}`).toBe(true);
    expect(aces(root), `deux attributions seulement : ${root}`).toHaveLength(2);
    expect(root).toContain('FA;;;SY');
    expect(root).toContain(`FA;;;${sid}`);

    // Descendance héritée : données structurées, fichiers gérés — et `files/backup/` (SEC-D-5) dès qu'il existe.
    for (const p of [join(dir, 'files'), join(dir, 'workspace.sqlite')]) {
      const s = sddlOf(p);
      expect(s).toContain('ID');
      expect(s).toContain(`FA;;;${sid}`);
      expect(s).toContain('FA;;;SY');
    }
    mkdirSync(join(dir, 'files', 'backup', 'auto'), { recursive: true });
    writeFileSync(join(dir, 'files', 'backup', 'auto', 'sauvegarde.posbackup'), 'archive');
    for (const p of [join(dir, 'files', 'backup'), join(dir, 'files', 'backup', 'auto', 'sauvegarde.posbackup')]) {
      const s = sddlOf(p);
      expect(s, `files/backup protégé par héritage : ${s}`).toContain(`FA;;;${sid}`);
      expect(aces(s)).toHaveLength(2);
    }

    // Marqueur lié au chemin et au compte ; événement tracé au journal.
    expect(existsSync(join(dir, ACL_MARKER_FILE))).toBe(true);
    const events = aclEvents(app);
    expect(events).toHaveLength(1);
    expect(events[0]!.action).toBe('security.acl.hardened');
    expect(events[0]!.data).toContain('durcis');

    await app.call('workspace.close');
  });

  it('à la réouverture : déjà durci → marqueur sauté, aucun doublon au journal', async () => {
    const dir = join(env.workspacesDir, 'espace');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: dir, name: 'Espace' });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect(aclEvents(app)).toHaveLength(1);
    await app.call('workspace.close');
  });

  it('rattrapage : un espace d’avant CH-102 (sans marqueur) est durci au premier accès', async () => {
    const dir = join(env.workspacesDir, 'espace');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: dir, name: 'Espace' });
    await app.call('workspace.close');
    // Simule l'espace d'une version antérieure : pas de marqueur, droits par défaut du parent.
    rmSync(join(dir, ACL_MARKER_FILE), { force: true });
    await app.call('workspace.open', { directory: dir });
    const sddl = sddlOf(dir);
    expect(sddl.startsWith('D:P')).toBe(true);
    expect(aces(sddl)).toHaveLength(2);
    const events = aclEvents(app);
    expect(events).toHaveLength(2);
    expect(events[1]!.action).toBe('security.acl.hardened');
    // L'accès à l'espace fonctionne normalement après le durcissement.
    expect(app.currentSession?.info.name).toBe('Espace');
    await app.call('workspace.close');
  });

  it('espace copié : la copie est re-durcie à l’ouverture (marqueur lié à l’ancien chemin)', async () => {
    const src = join(env.workspacesDir, 'original');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: src, name: 'Original' });
    await app.call('workspace.close');
    const destRoot = mkdtempSync(join(tmpdir(), 'pos-acl-copy-'));
    dirs.push(destRoot);
    const copy = join(destRoot, 'copie');
    cpSync(src, copy, { recursive: true });
    // La copie porte le marqueur de l'original — lié à un autre chemin : redurcissement à l'ouverture.
    await app.call('workspace.open', { directory: copy });
    expect(aces(sddlOf(copy))).toHaveLength(2);
    expect(sddlOf(copy)).toContain(`FA;;;${currentUserSid()!}`);
    const marker = JSON.parse(readFileSync(join(copy, ACL_MARKER_FILE), 'utf8')) as { directory: string };
    expect(marker.directory).toBe(copy);
    await app.call('workspace.close');
  });
});
