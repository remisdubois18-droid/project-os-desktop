/**
 * D228-PORT-0 — `testEnv().cleanup()` (`tests/helpers/backend.ts`, employé par près de 600 fichiers d'essai) retire le dossier
 * d'essai après l'arrêt de l'application. Sous Windows, un verrou passager (antivirus, indexation) sur les fichiers SQLite
 * tout juste fermés dépasse les 0,6 s de reprises d'avant ; l'échec du retrait fait échouer l'essai. Les reprises y sont donc
 * plus longues ; ailleurs, elles restent celles d'avant (4 essais, 100 ms, 200 ms, 300 ms).
 */
import { describe, expect, it } from 'vitest';
import { retirerAvecReprises } from '../helpers/backend';

function banc(echecs: number) {
  const pauses: number[] = [];
  let essais = 0;
  return {
    pauses,
    essais: () => essais,
    options: (plateforme: NodeJS.Platform) => ({
      plateforme,
      retirer: () => {
        essais++;
        if (essais <= echecs) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      },
      attendre: (ms: number) => void pauses.push(ms),
    }),
  };
}

describe('D228-PORT-0 : reprises du retrait de l’espace d’essai', () => {
  it('hors Windows : quatre essais, pauses 100, 200, 300 ms, puis l’erreur d’origine (comportement d’avant)', () => {
    const b = banc(99);
    expect(() => retirerAvecReprises('/x', b.options('linux'))).toThrow('EBUSY');
    expect(b.essais()).toBe(4);
    expect(b.pauses).toEqual([100, 200, 300]);
  });

  it('hors Windows : un verrou qui cède au troisième essai est passé', () => {
    const b = banc(2);
    retirerAvecReprises('/x', b.options('darwin'));
    expect(b.essais()).toBe(3);
  });

  it('sous Windows : un verrou qui cède au septième essai est passé (hors Windows, il aurait fait échouer l’essai)', () => {
    const b = banc(6);
    retirerAvecReprises('C:\\x', b.options('win32'));
    expect(b.essais()).toBe(7);
    expect(b.pauses).toEqual([100, 200, 300, 400, 500, 600]);
  });

  it('sous Windows : bornées à huit essais, puis l’erreur d’origine', () => {
    const b = banc(99);
    expect(() => retirerAvecReprises('C:\\x', b.options('win32'))).toThrow('EBUSY');
    expect(b.essais()).toBe(8);
  });

  it('un retrait réussi du premier coup n’attend jamais', () => {
    const b = banc(0);
    retirerAvecReprises('/x', b.options('win32'));
    expect(b.pauses).toEqual([]);
  });
});
