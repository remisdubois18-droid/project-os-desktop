/**
 * F1B étape 3 — le dépôt et le piège du « déjà enregistré » (constat 12) : un ancien fichier sans signature, ou d’une personne non
 * reconnue, de même projet et de même corps n’est JAMAIS un doublon ; le nouveau fichier prend un nom suffixé, rien n’est écrasé.
 * Un fichier de ce poste, lui, reste un doublon. Écrit dans la même passe que le code ; le piège a été constaté par mutation (garde
 * du doublon neutralisée : le dépôt répond « déjà enregistré tel quel » pour un fichier que la lecture refuse « sans signature »).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { call, headerOf, ownFingerprint, plant, rewriteHeader, signKit, split, type SignKit } from './f1b-montage';

let kit: SignKit;
afterEach(() => kit?.env.cleanup());

const legacy = (path: string): void => rewriteHeader(path, ({ signature: _s, ...h }) => ({ ...h, formatVersion: 1 }), null);

describe('F1B — doublon au dépôt', () => {
  it('un fichier de ce poste, signé, de même corps : « déjà enregistré tel quel », aucun fichier de plus', async () => {
    kit = await signKit();
    const first = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const again = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    expect(again).toMatchObject({ unchanged: true, fileName: first.fileName });
    expect(kit.files()).toEqual([first.fileName]);
  });

  it('un ancien fichier sans signature de même corps n’est pas un doublon : nouveau fichier, nom suffixé, l’ancien intact', async () => {
    kit = await signKit();
    const first = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const oldPath = join(kit.reserved, first.fileName);
    legacy(oldPath);
    const oldBytes = readFileSync(oldPath);
    const second = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    expect(second.unchanged).toBe(false);
    expect(second.fileName).toBe(first.fileName.replace('.posprojet', '-2.posprojet'));
    expect(readFileSync(oldPath).equals(oldBytes)).toBe(true); // jamais écrasé
    expect(headerOf(join(kit.reserved, second.fileName)).formatVersion).toBe(2);
    expect(kit.files()).toHaveLength(2);
    // Un troisième dépôt retrouve le fichier signé : c’est lui, le doublon.
    const third = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    expect(third).toMatchObject({ unchanged: true, fileName: second.fileName });
  });

  it('un fichier de même corps signé par une personne que ce poste ne reconnaît pas n’est pas un doublon', async () => {
    kit = await signKit({ lea: true });
    const first = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const path = join(kit.reserved, first.fileName);
    // Léa resigne le fichier de Paul sous le même nom : même projet, même corps.
    await call(kit.lea!.app, 'projectfile.createSigner', {});
    rewriteHeader(path, (h) => h, kit.lea!);
    const second = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    expect(second.unchanged).toBe(false);
    expect(second.fileName).not.toBe(first.fileName);
    expect(headerOf(join(kit.reserved, second.fileName)).signature.publicKey).not.toBe(headerOf(path).signature.publicKey);
    expect(ownFingerprint(kit.paul)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('un fichier abîmé de même nom : jamais écrasé ni dit « déjà enregistré » (comportement de F2 conservé)', async () => {
    kit = await signKit();
    const first = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const path = join(kit.reserved, first.fileName);
    const bytes = readFileSync(path);
    const damaged = Buffer.from(bytes);
    damaged[damaged.length - 10] = damaged[damaged.length - 10] === 0x41 ? 0x42 : 0x41;
    plant(kit, first.fileName, damaged);
    const second = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    expect(second.unchanged).toBe(false);
    expect(readFileSync(path).equals(damaged)).toBe(true);
    expect(readdirSync(kit.reserved)).toHaveLength(2);
    expect(split(readFileSync(join(kit.reserved, second.fileName))).header.formatVersion).toBe(2);
  });
});
