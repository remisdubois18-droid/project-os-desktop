/** V2-4 (D-12 d'AUD-5) : un don ou un retour qui trouve un autre fichier à son nom ne parle pas d'« enregistrement ». Un temporaire resté ne bloque plus rien. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { giveProject, handBackProject } from '../../src/backend/modules/projectfile/relay';
import { PosError } from '../../src/core/contracts/errors';
import { call, relayKit, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const plantOther = (target: string) => {
  mkdirSync(join(target, '..'), { recursive: true });
  writeFileSync(`${target}.project-os-tmp`, 'resté d’une fabrication interrompue');
  writeFileSync(target, 'le fichier de quelqu’un d’autre');
};

describe('V2-4 : refus d’un don et d’un retour', () => {
  it('don : « donné », jamais « enregistrement »', async () => {
    kit = await relayKit({ lea: true });
    const erreur = await giveProject(
      { session: kit.paul.app.requireSession(), modules: kit.paul.app.modules, profile: kit.paul.app.profile(), projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14', secrets: kit.paul.secrets },
      { beforeWrite: plantOther },
    ).then(() => null, (e: unknown) => e);
    expect(PosError.is(erreur)).toBe(true);
    expect((erreur as PosError).code).toBe('CONFLICT');
    expect((erreur as PosError).message).toMatch(/^Ce projet n’a pas été donné : un autre fichier porte déjà ce nom .* il n’a pas été remplacé\./);
    expect((erreur as PosError).message).not.toContain('enregistrement');
  });

  it('retour : « rendu », jamais « enregistrement »', async () => {
    kit = await relayKit({ lea: true });
    const g = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: join(kit.reserved, g.fileName) });
    await call(kit.marie.app, 'projectfile.take', { filePath: join(kit.reserved, g.fileName), expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint } });
    const erreur = await handBackProject(
      { session: kit.marie.app.requireSession(), modules: kit.marie.app.modules, profile: kit.marie.app.profile(), projectId: kit.seed.projectId, plain: true, secrets: kit.marie.secrets },
      { beforeWrite: plantOther },
    ).then(() => null, (e: unknown) => e);
    expect(PosError.is(erreur)).toBe(true);
    expect((erreur as PosError).message).toMatch(/^Ce projet n’a pas été rendu : un autre fichier porte déjà ce nom .* il n’a pas été remplacé\./);
    expect((erreur as PosError).message).not.toContain('enregistrement');
  });
});
