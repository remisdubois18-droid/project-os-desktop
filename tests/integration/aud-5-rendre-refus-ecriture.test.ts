/** AUD-5 : un retour de prêt qui échoue à l'écriture dit « rendu », jamais « donné ». */
import { afterEach, describe, expect, it } from 'vitest';
import { handBackProject } from '../../src/backend/modules/projectfile/relay';
import { PosError } from '../../src/core/contracts/errors';
import { call, relayKit, type RelayKit } from './f3-montage';
import { join } from 'node:path';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

describe('AUD-5 : texte du refus d’écriture au retour', () => {
  it('le message parle de « rendre » et non de « donner »', async () => {
    kit = await relayKit({ lea: true });
    const g = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: join(kit.reserved, g.fileName) });
    await call(kit.marie.app, 'projectfile.take', { filePath: join(kit.reserved, g.fileName), expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint } });
    const s = kit.marie.app.requireSession();
    let erreur: unknown = null;
    try {
      await handBackProject(
        { session: s, modules: kit.marie.app.modules, profile: kit.marie.app.profile(), projectId: kit.seed.projectId, plain: true, secrets: kit.marie.secrets },
        {
          beforeWrite: () => {
            throw Object.assign(new Error('refus'), { code: 'EACCES' });
          },
        },
      );
    } catch (e) {
      erreur = e;
    }
    expect(PosError.is(erreur)).toBe(true);
    const message = (erreur as PosError).message;
    expect(message).not.toContain('donné');
    expect(message).toContain('rendu');
  });
});
