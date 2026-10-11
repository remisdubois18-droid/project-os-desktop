/**
 * SEC-A-5 et SEC-A-7 (CH-78) : `shell.showItemInFolder` confiné (fichiers de l'espace ouvert, ou aperçus produits
 * par l'application sous `tmpdir()/project-os-apercus-*`), `shell.copySecret` borné en longueur en profondeur.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PREVIEW_PREFIX } from '../../src/backend/modules/documents/conversions';
import { SECRET_COPY_MAX_CHARS, SecretClipboard, type ClipboardLike, type TimerLike } from '../../src/main/secret-clipboard';
import { canShowItemInFolder, createShellHandlers } from '../../src/main/shell-handlers';

const fakeClipboard = (): ClipboardLike => ({
  readText: () => '',
  writeText: () => undefined,
  clear: () => undefined,
});
const fakeTimers = (): TimerLike => ({ setTimeout: () => 0, clearTimeout: () => undefined });

const workspace = mkdtempSync(join(tmpdir(), 'pos-espace-'));
mkdirSync(join(workspace, 'projet'), { recursive: true });
const workspaceFile = join(workspace, 'projet', 'fichier.txt');
writeFileSync(workspaceFile, 'contenu');

const previewDir = mkdtempSync(join(tmpdir(), PREVIEW_PREFIX));
const previewFile = join(previewDir, 'doc-v1.pdf');
writeFileSync(previewFile, '%PDF-1.4');

const handlers = () => createShellHandlers(() => null, () => workspace, new SecretClipboard(fakeClipboard(), fakeTimers()));

describe('confinement de shell.showItemInFolder (SEC-A-5)', () => {
  it('accepte un fichier de l’espace ouvert et un aperçu produit par l’application', () => {
    expect(canShowItemInFolder(workspaceFile, workspace)).toBe(true);
    expect(canShowItemInFolder(previewFile, workspace)).toBe(true);
    // L'aperçu est reconnu même sans espace ouvert (la fenêtre reste utilisable entre deux espaces).
    expect(canShowItemInFolder(previewFile, null)).toBe(true);
  });

  it('refuse tout chemin hors de l’espace et hors des aperçus', () => {
    for (const p of [
      join(tmpdir(), 'evil.pdf'),
      previewDir, // le dossier lui-même n'est pas un aperçu montrable
      join(previewDir, 'sous-dossier', 'f.pdf'), // profondeur au-delà de l'aperçu
      join(tmpdir(), `faux-${PREVIEW_PREFIX}x`, 'f.pdf'),
      join(workspace, '..', 'hors-espace.txt'),
      workspace,
    ]) {
      expect(canShowItemInFolder(p, workspace), p).toBe(false);
    }
  });

  it('le gestionnaire refuse (FORBIDDEN) un chemin hors de l’espace et hors des aperçus', async () => {
    await expect(Promise.resolve().then(() => handlers()['shell.showItemInFolder']!({ path: join(tmpdir(), 'evil.pdf') } as never))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});

describe('borne de shell.copySecret (SEC-A-7)', () => {
  it('refuse un texte plus long que la borne du contrat (seconde ligne de défense)', async () => {
    const sc = new SecretClipboard(fakeClipboard(), fakeTimers());
    await expect(sc.copy('x'.repeat(SECRET_COPY_MAX_CHARS + 1))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(sc.copy('x'.repeat(SECRET_COPY_MAX_CHARS))).resolves.toMatchObject({ clearAfterSeconds: expect.any(Number) });
    await expect(handlers()['shell.copySecret']!({ secret: 'x'.repeat(SECRET_COPY_MAX_CHARS + 1) } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(SECRET_COPY_MAX_CHARS).toBe(4096);
  });
});
