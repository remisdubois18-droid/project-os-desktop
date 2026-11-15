/**
 * D228-PORT-0 — dossier temporaire propre à chaque processus d'essai (`tests/setup-tmpdir.ts`) : forme canonique sous
 * Windows et retrait. Les deux plates-formes sont fixées sans Windows : plate-forme et résolution natives injectées.
 *
 * Règle de Windows : `%TEMP%` d'un poste hébergé est écrit en nom court 8.3 (`C:\Users\RUNNER~1\AppData\Local\Temp`) ;
 * `os.tmpdir()` le rend tel quel, alors que `fs.realpathSync.native` (GetFinalPathNameByHandle) rend le nom long. Un essai qui
 * compare le dossier qu'il a créé à un chemin que le produit a résolu (`realPathOf`, `realpathSync.native`) voit deux chaînes
 * différentes pour le même dossier. Hors Windows, le chemin reste celui d'avant, à l'identique.
 */
import { describe, expect, it, vi } from 'vitest';
import { OPTIONS_RETRAIT_TEMPORAIRE, cheminCanonique } from '../helpers/dossier-essai';

const COURT = 'C:\\Users\\RUNNER~1\\AppData\\Local\\Temp\\pos-vitest-1-abc123';
const LONG = 'C:\\Users\\runneradmin\\AppData\\Local\\Temp\\pos-vitest-1-abc123';

describe('D228-PORT-0 : chemin canonique du dossier d’essai', () => {
  it('sous Windows, le nom court 8.3 est remplacé par le nom long rendu par la résolution native', () => {
    const natif = vi.fn((p: string) => p.replace('RUNNER~1', 'runneradmin'));
    expect(cheminCanonique(COURT, { plateforme: 'win32', natif })).toBe(LONG);
    expect(natif).toHaveBeenCalledExactlyOnceWith(COURT);
  });

  it.each(['linux', 'darwin'] as const)('sous %s, le chemin reste celui d’avant et la résolution n’est jamais appelée', (plateforme) => {
    const natif = vi.fn((p: string) => `${p}-resolu`);
    expect(cheminCanonique('/tmp/pos-vitest-1-abc123', { plateforme, natif })).toBe('/tmp/pos-vitest-1-abc123');
    expect(natif).not.toHaveBeenCalled();
  });

  it('sous Windows, une résolution qui échoue laisse le chemin tel quel (jamais un essai qui ne démarre pas)', () => {
    const natif = (): string => {
      throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
    };
    expect(cheminCanonique(COURT, { plateforme: 'win32', natif })).toBe(COURT);
  });

  it('sans option, sur ce poste : un dossier réel garde son identité (même dossier, quelle que soit la plate-forme)', () => {
    const chemin = cheminCanonique(process.cwd());
    expect(chemin.toLowerCase()).toBe(process.cwd().toLowerCase());
  });
});

describe('D228-PORT-0 : retrait du dossier d’essai en fin de processus', () => {
  it('reprises bornées pour un verrou passager (EBUSY, EPERM, ENOTEMPTY : antivirus, indexation) en plus du retrait récursif forcé', () => {
    expect(OPTIONS_RETRAIT_TEMPORAIRE).toMatchObject({ recursive: true, force: true });
    expect(OPTIONS_RETRAIT_TEMPORAIRE.maxRetries).toBeGreaterThanOrEqual(3);
    expect(OPTIONS_RETRAIT_TEMPORAIRE.retryDelay).toBeGreaterThanOrEqual(50);
  });
});
