/** AUD-5 : coffre verrouillé, un fichier de ce poste n'est pas « reconnu » comme une autre personne (aucune ligne pour la clé du poste). */
import { afterEach, describe, expect, it } from 'vitest';
import { vaultLockedError } from '../../src/backend/app/secrets';
import { PosError } from '../../src/core/contracts/errors';
import { hostileKit, type Kit } from './f1a-montage';

let kit: Kit;
afterEach(() => kit?.env.cleanup());

describe('AUD-5 : reconnaître son propre fichier avec le coffre verrouillé', () => {
  it('l’erreur « coffre verrouillé » remonte et project_signers est inchangée', async () => {
    kit = await hostileKit();
    const avant = kit.a.requireSession().db.all('SELECT * FROM project_signers');
    const secrets = kit.aSecrets as { get: (k: string) => string | null };
    secrets.get = () => {
      throw vaultLockedError();
    };
    let erreur: unknown = null;
    try {
      await kit.a.call('projectfile.recognize', { filePath: kit.goodPath, name: 'Moi-même' });
    } catch (e) {
      erreur = e;
    }
    expect(PosError.is(erreur)).toBe(true);
    expect((erreur as PosError).details).toMatchObject({ vaultLocked: true });
    expect(kit.a.requireSession().db.all('SELECT * FROM project_signers')).toEqual(avant);
  }, 60_000);
});
