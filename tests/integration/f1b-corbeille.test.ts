/**
 * F1B étape 4 — ordre des raisons avec la corbeille, la clôture et la restauration : en-tête → signature → état du projet.
 * Écrit dans la même passe que le code.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, failure, signKit, takeFile, type SignKit } from './f1b-montage';

let kit: SignKit;
beforeAll(async () => {
  kit = await signKit({ lea: true });
}, 240_000);
afterAll(() => kit?.env.cleanup());

const rev = async (s: typeof kit.marie, id: string): Promise<number> => (await call(s.app, 'projects.get', { id })).project.rev;

describe('F1B — corbeille, clôture, restauration', () => {
  it('fichier d’un inconnu pour un projet supprimé ici : la phrase est celle de la signature', async () => {
    const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    const path = join(kit.reserved, dep.fileName);
    await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' });
    await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
    await call(kit.marie.app, 'projects.delete', { id: kit.seed.projectId, rev: await rev(kit.marie, kit.seed.projectId) });
    // Marie retire Paul de ses personnes reconnues : le fichier est d’une personne qu’elle ne reconnaît plus.
    await call(kit.marie.app, 'projectfile.retire', { fingerprint: (await call(kit.marie.app, 'projectfile.signers', {}))[0].fingerprint });
    const e = await failure(call(kit.marie.app, 'projectfile.inspect', { filePath: path }));
    expect(e.details.reason).toBe('signer_retired');
    // Une autre personne, inconnue : la phrase est celle de la signature, pas celle de la corbeille.
    const other = await failure(call(kit.lea!.app, 'projectfile.inspect', { filePath: path }));
    expect(other.details.reason).toBe('signer_unknown');
  });

  it('reconnu puis projet supprimé : « dans la corbeille » ; après restauration, la reprise est possible', async () => {
    const path = join(kit.reserved, (await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true })).fileName);
    await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' });
    const e = await failure(takeFile(kit.marie, path, 'Paul est absent, je reprends son projet'));
    expect(e.details.reason).toBe('in_trash');
    await call(kit.marie.app, 'projects.restore', { id: kit.seed.projectId, rev: await rev(kit.marie, kit.seed.projectId) });
    // Le projet existe de nouveau ici : le fichier de Paul est jugé pour une mise à jour, plus pour la corbeille.
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.signature.state).toBe('recognized');
  });

  it('projet clos fabriqué puis repris par un autre poste : la signature ne change rien à la clôture', async () => {
    const closed = await call(kit.paul.app, 'projects.create', { name: 'Chantier clos', code: 'CLO', methodKey: 'exemple.demenagement' });
    await call(kit.paul.app, 'projects.close', { id: closed.id, rev: closed.rev, kind: 'approved', comment: 'Fini' });
    const path = join(kit.reserved, (await call(kit.paul.app, 'projectfile.deposit', { projectId: closed.id, plain: true })).fileName);
    await call(kit.lea!.app, 'projectfile.recognize', { filePath: path, name: 'Paul' });
    const taken = await takeFile(kit.lea!, path, 'je reprends ce chantier clos');
    expect((await call(kit.lea!.app, 'projects.get', { id: taken.projectId })).project.status).toBe('closed');
  });
});
