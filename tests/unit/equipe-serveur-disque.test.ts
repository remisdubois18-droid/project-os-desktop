/** D-541 : le petit serveur pose un fichier même quand Windows refuse un instant de le renommer. */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Refus joués sur `rename`, comme un antivirus qui tient encore le fichier neuf. */
const refus = vi.hoisted(() => ({ code: 'EPERM', reste: 0, essais: 0 }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const vrai = await importOriginal<typeof import('node:fs/promises')>();
  const rename: typeof vrai.rename = async (de, vers) => {
    refus.essais += 1;
    if (refus.reste > 0) {
      refus.reste -= 1;
      throw Object.assign(new Error(`${refus.code}: rename`), { code: refus.code });
    }
    await vrai.rename(de, vers);
  };
  return { ...vrai, rename, default: { ...vrai, rename } };
});
const { placeBytes } = await import('../../src/team-server/disk');

let dossier: string;
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), 'pos-serveur-disque-'));
  Object.assign(refus, { code: 'EPERM', reste: 0, essais: 0 });
});
afterEach(() => rmSync(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

describe('fichier posé sur le disque du serveur', () => {
  it.each(['EPERM', 'EBUSY', 'EACCES'])('%s un instant : posé au nouvel essai, sans rien laisser à côté', async (code) => {
    writeFileSync(join(dossier, 'recu.json'), 'avant');
    Object.assign(refus, { code, reste: 2 });
    await placeBytes(dossier, 'recu.json', ['après']);
    expect(readFileSync(join(dossier, 'recu.json'), 'utf8')).toBe('après');
    expect(refus.essais).toBe(3);
    expect(readdirSync(dossier)).toEqual(['recu.json']);
  });
  it('refus qui dure : abandon après huit nouveaux essais, l’ancien fichier reste entier ; une autre erreur est rendue tout de suite', async () => {
    writeFileSync(join(dossier, 'recu.json'), 'avant');
    refus.reste = 100;
    await expect(placeBytes(dossier, 'recu.json', ['après'])).rejects.toMatchObject({ code: 'EPERM' });
    expect(refus.essais).toBe(9);
    expect(readFileSync(join(dossier, 'recu.json'), 'utf8')).toBe('avant');
    expect(readdirSync(dossier)).toEqual(['recu.json']);
    Object.assign(refus, { code: 'ENOSPC', reste: 1, essais: 0 });
    await expect(placeBytes(dossier, 'recu.json', ['après'])).rejects.toMatchObject({ code: 'ENOSPC' });
    expect(refus.essais).toBe(1);
  });
});
