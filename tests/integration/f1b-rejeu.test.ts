/**
 * F1B étape 4 — rejeu et limites : un fichier valide rejoué après son usage est refusé pour la bonne raison ; une offre changée à la
 * main invalide la signature ; et la limite écrite (D-94, point 11) : un collègue reconnu peut rendre un projet qui ne lui a pas été
 * prêté. Écrit dans la même passe que le code.
 */
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, failure, headerOf, ownFingerprint, rewriteHeader, signKit, takeFile, type SignKit } from './f1b-montage';

let kit: SignKit;
let giftPath = '';
let backPath = '';
beforeAll(async () => {
  kit = await signKit({ lea: true });
  const g = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
  giftPath = join(kit.reserved, g.fileName);
  await call(kit.marie.app, 'projectfile.recognize', { filePath: giftPath, name: 'Paul' });
  await takeFile(kit.marie, giftPath);
  kit.marie.clock.set('2026-11-04T10:00:00.000Z');
  const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: kit.seed.projectId, plain: true });
  backPath = join(kit.reserved, back.fileName);
}, 240_000);
afterAll(() => kit?.env.cleanup());

describe('F1B — rejeu', () => {
  it('un don valide et reconnu, déjà repris, rejoué : « already_taken » — jamais « signature fausse »', async () => {
    const e = await failure(takeFile(kit.marie, giftPath));
    expect(e.details.reason).toBe('already_taken');
    expect(e.message).not.toMatch(/signature/i);
  });
  it('un retour réadressé ou prolongé à la main : « signature_invalid »', async () => {
    for (const change of [
      (h: any) => ({ ...h, relay: { ...h.relay, to: { name: 'Léa' } } }),
      (h: any) => ({ ...h, relay: { ...h.relay, until: '2030-01-01' } }),
      (h: any) => ({ ...h, relay: { ...h.relay, inReplyTo: '44444444-4444-4444-8444-444444444444' } }),
    ]) {
      const p = join(kit.reserved, `retouche-${Math.random().toString(16).slice(2, 8)}.posprojet`);
      copyFileSync(backPath, p);
      rewriteHeader(p, change, null);
      const e = await failure(call(kit.paul.app, 'projectfile.inspect', { filePath: p }));
      expect(e.details.reason).toBe('signature_invalid');
    }
  });
});

describe('F1B — limite écrite (D-94) : qui peut rendre un prêt', () => {
  it('Léa, reconnue de Paul, signe un « retour » du projet prêté à Marie : le poste de Paul l’accepte (limite écrite au guide)', async () => {
    // Léa lit l'identifiant de l'offre dans le dossier partagé et signe, avec son propre sceau, une copie du retour de Marie.
    await call(kit.lea!.app, 'projectfile.createSigner', {});
    const forged = join(kit.reserved, 'retour-de-lea.posprojet');
    copyFileSync(backPath, forged);
    const lea = kit.lea!;
    rewriteHeader(forged, (h) => ({ ...h, createdBy: { id: lea.app.profile().id, name: 'Léa' }, relay: { ...h.relay, from: { id: lea.app.profile().id, name: 'Léa' } } }), lea);
    expect(headerOf(forged).relay.inReplyTo).toBe(headerOf(giftPath).relay.relayId);
    await call(kit.paul.app, 'projectfile.recognize', { filePath: forged, name: 'Léa' });
    const insp = await call(kit.paul.app, 'projectfile.inspect', { filePath: forged });
    // Comportement réel consigné : la signature lie le fichier à son AUTEUR, pas à la personne à qui le projet a été prêté.
    expect(insp.signature).toMatchObject({ state: 'recognized', name: 'Léa' });
    expect(insp.relay.offer).toMatchObject({ kind: 'return' });
    expect(insp.signature.fingerprint).not.toBe(ownFingerprint(kit.marie));
    expect(readFileSync(forged).length).toBeGreaterThan(0);
  });
});
