/**
 * D228-PORT-0 — dossier temporaire propre à chaque processus d'essai (`tests/setup-tmpdir.ts`) : options de son retrait en fin
 * de processus. (La forme canonique du dossier sous Windows a été retirée par décision d'ORCH, D-229 : le dossier garde la
 * forme rendue par `os.tmpdir()`.)
 */
import { describe, expect, it } from 'vitest';
import { OPTIONS_RETRAIT_TEMPORAIRE } from '../helpers/dossier-essai';

describe('D228-PORT-0 : retrait du dossier d’essai en fin de processus', () => {
  it('reprises bornées pour un verrou passager (EBUSY, EPERM, ENOTEMPTY : antivirus, indexation) en plus du retrait récursif forcé', () => {
    expect(OPTIONS_RETRAIT_TEMPORAIRE).toMatchObject({ recursive: true, force: true });
    expect(OPTIONS_RETRAIT_TEMPORAIRE.maxRetries).toBeGreaterThanOrEqual(3);
    expect(OPTIONS_RETRAIT_TEMPORAIRE.retryDelay).toBeGreaterThanOrEqual(50);
  });
});
