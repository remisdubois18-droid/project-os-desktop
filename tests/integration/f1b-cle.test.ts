/**
 * F1B étape 2 — le sceau de ce poste : créé au dernier moment, une seule fois, identique après réouverture, présent dans le seul
 * coffre (jamais dans l'espace, une sauvegarde, un export, l'historique), jamais créé en lisant (UC-02). Coffre verrouillé ou inutilisable.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { call, ownFingerprint, signKit, spaceFingerprint, vaultDump, SIGNING_KEY, type SignKit } from './f1b-montage';

let kit: SignKit;
beforeAll(async () => {
  kit = await signKit();
}, 240_000);
afterAll(() => kit?.env.cleanup());

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

describe('F1B — le sceau est créé au dernier moment (UC-02)', () => {
  it('un espace neuf, un projet, la lecture du sceau, la liste et les personnes reconnues ne créent aucune clé et n’écrivent rien dans le coffre', async () => {
    expect(ownFingerprint(kit.paul)).toBeNull();
    await call(kit.paul.app, 'projectfile.signer', {});
    await call(kit.paul.app, 'projectfile.signers', {});
    await call(kit.paul.app, 'projectfile.list', {});
    await call(kit.paul.app, 'projectfile.relays', {});
    await call(kit.paul.app, 'projectfile.givePreview', { projectId: kit.seed.projectId });
    expect(kit.paul.vault.writes).toBe(0);
    expect(kit.paul.vault.inner.keys()).toEqual([]);
    expect(await call(kit.paul.app, 'projectfile.signer', {})).toEqual({ state: 'none', fingerprint: null, short: null, name: 'Paul' });
  });
  it('« createSigner » (le geste) crée le sceau une seule fois ; deux appels, une clé, même identité', async () => {
    const a = await call(kit.paul.app, 'projectfile.createSigner', {});
    const writes = kit.paul.vault.writes;
    const b = await call(kit.paul.app, 'projectfile.createSigner', {});
    expect(a.state).toBe('ready');
    expect(a.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(a.short).toMatch(/^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{4}$/);
    expect(b).toEqual(a);
    expect(kit.paul.vault.writes).toBe(writes);
    expect(kit.paul.vault.inner.keys()).toEqual([SIGNING_KEY]);
    expect(ownFingerprint(kit.paul)).toBe(a.fingerprint);
    expect(await call(kit.paul.app, 'projectfile.signer', {})).toEqual(a);
  });
  it('identique après réouverture de l’application (même coffre, nouvelle application)', async () => {
    const before = ownFingerprint(kit.paul);
    // L'espace est fermé puis rouvert (même processus, même coffre) : le sceau est celui du coffre, pas celui d'une session.
    await call(kit.paul.app, 'workspace.close');
    await call(kit.paul.app, 'workspace.open', { directory: kit.paul.directory });
    const s = await call(kit.paul.app, 'projectfile.signer', {});
    expect(s.fingerprint).toBe(before);
  });
  it('deux postes ont deux sceaux différents', async () => {
    await call(kit.marie.app, 'projectfile.createSigner', {});
    expect(ownFingerprint(kit.marie)).not.toBe(ownFingerprint(kit.paul));
  });
});

describe('F1B — la clé n’est que dans le coffre', () => {
  it('ni dans l’espace, ni dans une sauvegarde, ni dans un export, ni dans l’historique, ni dans une réponse d’API', async () => {
    const dump = JSON.parse(vaultDump(kit.paul)) as [string, string][];
    const secretText = dump[0]![1];
    const pkcs8 = (JSON.parse(secretText) as { pkcs8: string }).pkcs8;
    const bytes = Buffer.from(pkcs8, 'base64');
    // La partie secrète (32 derniers octets du PKCS#8) en base64, en hexadécimal et en base64url.
    const seed = bytes.subarray(bytes.length - 32);
    const needles = [pkcs8, seed.toString('base64'), seed.toString('hex'), seed.toString('base64url'), seed.toString('base64').replace(/=+$/, '')];
    const out = join(kit.env.root, 'sorties');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(out, { recursive: true });
    const PW = 'Mot-de-passe-solide-1';
    await kit.paul.app.call('backup.create', { destination: join(out, 'sauvegarde.posbackup'), password: PW });
    await kit.paul.app.call('backup.exportData', { destination: join(out, 'export.json'), plain: true });
    // La sauvegarde est chiffrée : on cherche la clé dans son contenu **déchiffré**, pas dans ses octets bruts.
    const decrypted = (await decryptPayload(join(out, 'sauvegarde.posbackup'), { password: PW })).plain;
    for (const n of needles) expect(decrypted.includes(Buffer.from(n)), 'la sauvegarde déchiffrée contient la clé').toBe(false);
    expect(decrypted.includes(seed)).toBe(false);
    const outputs: string[] = [JSON.stringify(await call(kit.paul.app, 'projectfile.signer', {})), JSON.stringify(await call(kit.paul.app, 'projectfile.signers', {}))];
    outputs.push(JSON.stringify(await call(kit.paul.app, 'history.list', { limit: 500 })));
    outputs.push(JSON.stringify(await call(kit.paul.app, 'backup.auditQuery', {})));
    for (const f of [...walk(kit.paul.directory), ...walk(out)]) {
      const raw = readFileSync(f);
      for (const n of needles) expect(raw.includes(Buffer.from(n)), `${f} contient la clé`).toBe(false);
      expect(raw.includes(seed), `${f} contient les octets de la clé`).toBe(false);
    }
    for (const o of outputs) for (const n of needles) expect(o.includes(n)).toBe(false);
  });
});

describe('F1B — coffre verrouillé ou inutilisable', () => {
  it('verrouillé : la lecture rend « locked » sans déverrouillage ; la création remonte l’erreur du coffre et n’écrit rien', async () => {
    const lea = kit.lea ?? kit.marie; // Marie a déjà un sceau : on essaie sur Léa ci-dessous
    void lea;
    const { signStation } = await import('./f1b-montage');
    const x = await signStation(kit.env, 'Zoé', '2026-10-30T09:00:00.000Z');
    x.vault.locked = true;
    expect(await call(x.app, 'projectfile.signer', {})).toEqual({ state: 'locked', fingerprint: null, short: null, name: 'Zoé' });
    const before = spaceFingerprint(x.app.requireSession().db);
    await expect(x.app.call('projectfile.createSigner', {})).rejects.toMatchObject({ code: 'VALIDATION', details: { vaultLocked: true } });
    expect(x.vault.writes).toBe(0);
    expect(spaceFingerprint(x.app.requireSession().db)).toBe(before);
    x.vault.locked = false;
    expect((await call(x.app, 'projectfile.createSigner', {})).state).toBe('ready');
  });
  it('inutilisable : « signing_unavailable » avec la phrase du coffre, rien d’écrit ; lecture « unavailable »', async () => {
    const { signStation } = await import('./f1b-montage');
    const x = await signStation(kit.env, 'Yann', '2026-10-30T09:00:00.000Z');
    x.vault.usable = false;
    expect((await call(x.app, 'projectfile.signer', {})).state).toBe('unavailable');
    const before = spaceFingerprint(x.app.requireSession().db);
    await expect(x.app.call('projectfile.createSigner', {})).rejects.toMatchObject({ code: 'VALIDATION', details: { reason: 'signing_unavailable' }, message: expect.stringContaining('coffre') });
    expect(x.vault.inner.keys()).toEqual([]);
    expect(spaceFingerprint(x.app.requireSession().db)).toBe(before);
  });
  it('une valeur illisible dans le coffre n’est jamais réécrite : « signing_unavailable », la valeur reste', async () => {
    const { signStation } = await import('./f1b-montage');
    const x = await signStation(kit.env, 'Ugo', '2026-10-30T09:00:00.000Z');
    x.vault.inner.set(SIGNING_KEY, 'pas du json');
    expect((await call(x.app, 'projectfile.signer', {})).state).toBe('unavailable');
    await expect(x.app.call('projectfile.createSigner', {})).rejects.toMatchObject({ details: { reason: 'signing_unavailable' } });
    expect(x.vault.inner.get(SIGNING_KEY)).toBe('pas du json');
  });
  it('coffre vidé puis nouvelle clé : nouvelle identité (les anciens fichiers du poste ne lui seront plus « mine »)', async () => {
    const { signStation } = await import('./f1b-montage');
    const x = await signStation(kit.env, 'Eve', '2026-10-30T09:00:00.000Z');
    const first = (await call(x.app, 'projectfile.createSigner', {})).fingerprint;
    x.vault.inner.delete(SIGNING_KEY);
    expect((await call(x.app, 'projectfile.signer', {})).state).toBe('none');
    const second = (await call(x.app, 'projectfile.createSigner', {})).fingerprint;
    expect(second).not.toBe(first);
  });
});
