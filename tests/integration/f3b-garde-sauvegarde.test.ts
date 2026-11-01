/**
 * F3B — sauvegarde et restauration pendant un prêt (cas « Copie de l'espace / restauration d'une sauvegarde »). La table de relais se
 * sauvegarde avec le projet (F3) : restaurée, le garde y joue comme dans l'original ; une sauvegarde faite AVANT le don n'a pas de
 * ligne, donc pas de confirmation (limite écrite). Écrit dans la même passe que le garde.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const PASSWORD = 'Mot-de-passe-solide-1';
const REASON = 'lent_confirmation_required';
const tryEdit = async (app: any, id: string, title: string): Promise<any> => {
  const item = await call(app, 'items.get', { id });
  return call(app, 'items.update', { id, rev: item.rev, title }).catch((e: any) => e);
};

describe('F3B — sauvegarde et restauration', () => {
  it('sauvegardé pendant un prêt, restauré à l’identique : le garde joue comme dans l’original', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const archive = join(kit.env.root, 'sauvegarde.posbackup');
    await call(kit.paul.app, 'backup.create', { destination: archive, password: PASSWORD });
    // La copie (nouvel identifiant) est refusée par l'application quand des documents sont rangés dans le Dossier partagé :
    // seule la restauration à l'identique est essayée ici (limite écrite).
    for (const [name, copy] of [['identique', undefined]] as const) {
      const directory = join(kit.env.root, `restauree-${name}`);
      await call(kit.paul.app, 'backup.restore', { path: archive, directory, password: PASSWORD, ...(copy ? { copy } : {}) });
      await call(kit.paul.app, 'workspace.close');
      await call(kit.paul.app, 'workspace.open', { directory });
      const err = await tryEdit(kit.paul.app, kit.seed.items.a1, `Restauré ${name}`);
      expect(err.details?.reason, name).toBe(REASON);
      expect(err.details.counterpartName).toBe('Marie');
    }
  });

  it('sauvegarde faite avant le don : aucune ligne de relais, donc aucune confirmation (limite écrite)', async () => {
    kit = await relayKit();
    const archive = join(kit.env.root, 'avant.posbackup');
    await call(kit.paul.app, 'backup.create', { destination: archive, password: PASSWORD });
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const directory = join(kit.env.root, 'restauree-avant');
    await call(kit.paul.app, 'backup.restore', { path: archive, directory, password: PASSWORD });
    await call(kit.paul.app, 'workspace.close');
    await call(kit.paul.app, 'workspace.open', { directory });
    const ok = await tryEdit(kit.paul.app, kit.seed.items.a1, 'Libre');
    expect(ok.details?.reason).not.toBe(REASON);
    expect(ok.title).toBe('Libre');
  });
});
