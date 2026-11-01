/**
 * F1B étape 4 — la lecture en deux temps : l'en-tête est lu et jugé ; le corps n'est lu (longueur, code de contrôle, analyse du
 * JSON) que pour un fichier de ce poste ou d'une personne reconnue. Preuve par un compteur de blocs lus (crochet `afterBlock`).
 * Écrit dans la même passe que le code.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { judgeOf } from './f1a-montage';
import { call, failure, headerOf, plant, rewriteHeader, signKit, type SignKit } from './f1b-montage';

let kit: SignKit;
let good = '';
beforeAll(async () => {
  kit = await signKit({ lea: true });
  good = join(kit.reserved, (await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true })).fileName);
}, 240_000);
afterAll(() => kit?.env.cleanup());

async function blocksRead(path: string, as: { app: typeof kit.paul.app; secrets: any }): Promise<{ blocks: number; reason: string | null }> {
  let blocks = 0;
  const e = await readProjectFile(path, judgeOf(as), undefined, { afterBlock: () => blocks++ }).then(() => null, (x) => x);
  return { blocks, reason: e?.details?.reason ?? null };
}

describe('F1B — aucun bloc du corps n’est lu avant que la signature soit reconnue', () => {
  it('signataire inconnu : aucun bloc lu, « signer_unknown »', async () => {
    expect(await blocksRead(good, { app: kit.marie.app, secrets: kit.marie.vault })).toEqual({ blocks: 0, reason: 'signer_unknown' });
  });
  it('sans signature, signature fausse : aucun bloc lu', async () => {
    const old = plant(kit, '20261001-v1-aaaaaaaa.posprojet', readFileSync(good));
    rewriteHeader(old, ({ signature: _s, ...h }) => ({ ...h, formatVersion: 1 }), null);
    expect(await blocksRead(old, { app: kit.paul.app, secrets: kit.paul.vault })).toEqual({ blocks: 0, reason: 'unsigned' });
    const fake = plant(kit, '20261001-faux-bbbbbbbb.posprojet', readFileSync(good));
    rewriteHeader(fake, (h) => ({ ...h, createdAt: '2026-01-01T00:00:00.000Z' }), null);
    expect(await blocksRead(fake, { app: kit.paul.app, secrets: kit.paul.vault })).toEqual({ blocks: 0, reason: 'signature_invalid' });
  });
  it('personne retirée : aucun bloc lu, « signer_retired »', async () => {
    await call(kit.marie.app, 'projectfile.recognize', { filePath: good, name: 'Paul' });
    await call(kit.marie.app, 'projectfile.retire', { fingerprint: headerOf(good) && (await call(kit.marie.app, 'projectfile.signers', {}))[0].fingerprint });
    expect(await blocksRead(good, { app: kit.marie.app, secrets: kit.marie.vault })).toEqual({ blocks: 0, reason: 'signer_retired' });
  });
  it('fichier de ce poste, ou de personne reconnue : le corps est lu comme avant', async () => {
    expect(await blocksRead(good, { app: kit.paul.app, secrets: kit.paul.vault })).toEqual({ blocks: 1, reason: null });
    await call(kit.lea!.app, 'projectfile.recognize', { filePath: good, name: 'Paul' });
    expect(await blocksRead(good, { app: kit.lea!.app, secrets: kit.lea!.vault })).toEqual({ blocks: 1, reason: null });
  });
  it('un corps coupé derrière un en-tête reconnu est regardé (« truncated ») ; derrière une personne retirée, il ne l’est jamais', async () => {
    const cut = plant(kit, '20261001-coupe-cccccccc.posprojet', readFileSync(good));
    const bytes = readFileSync(good);
    plant(kit, '20261001-coupe-cccccccc.posprojet', bytes.subarray(0, bytes.indexOf(10) + 50));
    expect((await blocksRead(cut, { app: kit.paul.app, secrets: kit.paul.vault })).reason).toBe('truncated');
    expect(await blocksRead(cut, { app: kit.marie.app, secrets: kit.marie.vault })).toEqual({ blocks: 0, reason: 'signer_retired' });
    const e = await failure(call(kit.paul.app, 'projectfile.apply', { filePath: cut, expected: { bodySha256: headerOf(good).body.sha256, signerFingerprint: '0'.repeat(64) } }));
    expect(e.details.reason).toBe('truncated');
  });
});
