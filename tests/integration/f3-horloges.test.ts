/**
 * F3 étape 4 — horloges différentes d’un poste à l’autre (vraies applications, horloge injectée par poste) : un fichier dont les
 * événements sont datés de plus d’un jour au-delà de l’horloge du receveur est refusé par la raison propre `clock_ahead` (jamais
 * « données non valides ou pas sûres »), la tolérance d’un jour de F1A est conservée, un petit écart donne un avertissement.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PROJECT_FILE_PHRASES } from '../../src/core/contracts/project-file';
import { call, relayKit, spaceFingerprint, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const T = Date.parse('2026-10-30T09:00:00.000Z');
const at = (ms: number): string => new Date(T + ms).toISOString();
const H = 3_600_000;
const D = 24 * H;

async function giveThenInspect(marieOffsetMs: number) {
  kit = await relayKit();
  const g = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
  kit.marie.clock.set(at(marieOffsetMs));
  const filePath = join(kit.reserved, g.fileName);
  return { filePath, run: () => call(kit.marie.app, 'projectfile.inspect', { filePath }) };
}

describe('F3 — horloges décalées', () => {
  it('l’autre poste est en avance de 12 h (Marie en retard) : accepté, projet repris', async () => {
    const { filePath, run } = await giveThenInspect(-12 * H);
    const insp = await run();
    expect(insp.canApply).toBe(true);
    const r = await call(kit.marie.app, 'projectfile.take', { filePath, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer.relayId, motiveRequired: false, signerFingerprint: insp.signature.fingerprint } });
    expect(r.projectId).toBe(kit.seed.projectId);
  });

  it('l’autre poste est en avance de 2 jours : refus clock_ahead avec sa phrase, et non « hostile » ; rien n’est modifié', async () => {
    const { filePath, run } = await giveThenInspect(-2 * D);
    const before = spaceFingerprint(kit.marie.app.requireSession().db);
    await expect(run()).rejects.toMatchObject({ message: PROJECT_FILE_PHRASES.clock_ahead, details: { reason: 'clock_ahead' } });
    await expect(call(kit.marie.app, 'projectfile.take', { filePath, expected: { bodySha256: '0'.repeat(64), offerId: null, motiveRequired: true, signerFingerprint: '0'.repeat(64) }, motive: 'motif de test' })).rejects.toMatchObject({ details: { reason: expect.stringMatching(/clock_ahead|altered/) } });
    expect(spaceFingerprint(kit.marie.app.requireSession().db)).toBe(before);
    // La tolérance d’un jour n’est pas assouplie : 23 h d’avance passent, 25 h ne passent pas.
    kit.marie.clock.set(at(-23 * H));
    expect((await run()).canApply).toBe(true);
    kit.marie.clock.set(at(-25 * H));
    await expect(run()).rejects.toMatchObject({ details: { reason: 'clock_ahead' } });
  });

  it('l’autre poste est en avance de 10 minutes : avertissement, jamais un refus', async () => {
    const { run } = await giveThenInspect(-10 * 60_000);
    const insp = await run();
    expect(insp.canApply).toBe(true);
    expect(insp.warnings.join(' ')).toMatch(/date et l’heure des deux postes/);
  });

  it('un écart de moins de 5 minutes ne donne aucun avertissement d’horloge', async () => {
    const { run } = await giveThenInspect(-2 * 60_000);
    expect((await run()).warnings.join(' ')).not.toMatch(/date et l’heure/);
  });

  it('l’autre poste est en retard de 3 jours (Marie en avance) : accepté', async () => {
    const { filePath, run } = await giveThenInspect(3 * D);
    const insp = await run();
    expect(insp.canApply).toBe(true);
    expect(insp.warnings.join(' ')).not.toMatch(/date et l’heure/);
    const r = await call(kit.marie.app, 'projectfile.take', { filePath, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer.relayId, motiveRequired: false, signerFingerprint: insp.signature.fingerprint } });
    expect(r.kind).toBe('lend');
  });
});
