/**
 * F1B étape 4 — reprendre : « C'est bien cette personne » puis « Reprendre » ; le signataire vu à l'aperçu est redonné à la reprise
 * (`expected.signerFingerprint`) ; remplaçant d'une personne injoignable (D-94) : clic puis reprise avec un motif écrit.
 * Écrit dans la même passe que le code.
 */
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, failure, headerOf, ownFingerprint, rewriteHeader, signKit, stationState, takeFile, type SignKit } from './f1b-montage';

let kit: SignKit;
beforeAll(async () => {
  kit = await signKit({ lea: true });
}, 240_000);
afterAll(() => kit?.env.cleanup());

describe('F1B — du refus à la reprise', () => {
  it('un fichier d’un inconnu est refusé, une fois reconnu il se reprend : même geste, même fichier', async () => {
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const path = join(kit.reserved, dep.fileName);
    const before = stationState(kit, kit.marie);
    const e = await failure(takeFile(kit.marie, path, 'je reprends ce projet'));
    expect(e.details.reason).toBe('signer_unknown');
    expect(stationState(kit, kit.marie)).toBe(before);
    const recognized = await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' });
    expect(recognized.signer.fingerprint).toBe(ownFingerprint(kit.paul));
    const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
    expect(taken.projectId).toBe(kit.seed.projectId);
    expect(kit.marie.app.requireSession().db.get('SELECT 1 AS x FROM projects WHERE id = ?', kit.seed.projectId)).toBeTruthy();
  });

  it('un autre fichier reconnu mis à la place entre l’aperçu et la reprise : « offer_changed », rien d’écrit', async () => {
    // Léa a l’identité d’un collègue reconnu de Marie. Elle remplace le fichier de Paul par le même corps signé par elle.
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const path = join(kit.reserved, dep.fileName);
    const other = join(kit.reserved, 'remplace.posprojet');
    copyFileSync(path, other);
    await call(kit.lea!.app, 'projectfile.createSigner', {});
    rewriteHeader(other, (h) => h, kit.lea!);
    await call(kit.marie.app, 'projectfile.recognize', { filePath: other, name: 'Léa' });
    // Marie voit le fichier de Paul (aperçu), puis le fichier est remplacé par celui de Léa : même corps, autre signataire.
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    copyFileSync(other, path);
    const before = stationState(kit, kit.marie);
    const e = await failure(call(kit.marie.app, 'projectfile.apply', { filePath: path, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } }));
    expect(e.details.reason).toBe('offer_changed');
    expect(stationState(kit, kit.marie)).toBe(before);
    expect(headerOf(path).signature.publicKey).toBe(headerOf(other).signature.publicKey);
    expect(readFileSync(path).length).toBeGreaterThan(0);
  });

  it('la reconnaissance n’est pas une reprise : reconnaître une personne n’écrit aucun projet', async () => {
    const dep = await call(kit.lea!.app, 'projects.create', { name: 'Autre', code: 'AUT', methodKey: 'exemple.demenagement' });
    const out = join(kit.reserved, 'autre.posprojet');
    await call(kit.lea!.app, 'projectfile.build', { projectId: dep.id, filePath: out, plain: true });
    const projects = (await call(kit.paul.app, 'projects.list', {})).length;
    await call(kit.paul.app, 'projectfile.recognize', { filePath: out, name: 'Léa' });
    expect((await call(kit.paul.app, 'projects.list', {})).length).toBe(projects);
  });
});
