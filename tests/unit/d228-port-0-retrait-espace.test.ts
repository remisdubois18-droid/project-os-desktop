/**
 * D228-PORT-0 — `testEnv().cleanup()` (`tests/helpers/backend.ts`, employé par près de 600 fichiers d'essai) retire le dossier
 * d'essai après l'arrêt de l'application. Sous Windows, un verrou passager (antivirus, indexation) sur les fichiers SQLite
 * tout juste fermés dépasse les 0,6 s de reprises d'avant ; l'échec du retrait fait échouer l'essai. Les reprises y sont donc
 * plus longues ; ailleurs, elles restent celles d'avant (4 essais, 100 ms, 200 ms, 300 ms).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { retirerAvecReprises } from '../helpers/backend';

/** Lignes écrites sur la sortie d'erreur pendant l'appel (rien n'est réellement écrit). */
function sortieErreur(): { lignes: () => string[] } {
  const espion = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  return { lignes: () => espion.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith('[essai] retrait')) };
}
afterEach(() => vi.restoreAllMocks());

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
    // Sortie d'erreur espionnée : la ligne « [essai] retrait de l'espace après 7 essais » de cet essai simulé ne doit pas
    // entrer dans le journal de la recette, où elle passerait pour un vrai signal (contre-vérification de D-229).
    const sortie = sortieErreur();
    const b = banc(6);
    retirerAvecReprises('C:\\x', b.options('win32'));
    expect(b.essais()).toBe(7);
    expect(b.pauses).toEqual([100, 200, 300, 400, 500, 600]);
    expect(sortie.lignes()).toHaveLength(1);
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

describe('D-229 : un retrait qui n’a réussi qu’au-delà de quatre essais est écrit au journal (les reprises de Windows servent-elles ?)', () => {
  it('sous Windows, verrou cédé au septième essai : une ligne sur la sortie d’erreur, avec le nombre d’essais, le dossier et le dernier refus', () => {
    const sortie = sortieErreur();
    const b = banc(6);
    retirerAvecReprises('C:\\x', b.options('win32'));
    expect(sortie.lignes()).toEqual(["[essai] retrait de l'espace après 7 essais (C:\\x ; dernier refus : EBUSY)\n"]);
  });

  it('sous Windows, verrou cédé au cinquième essai (premier essai au-delà des quatre d’avant) : ligne écrite', () => {
    const sortie = sortieErreur();
    retirerAvecReprises('C:\\x', banc(4).options('win32'));
    expect(sortie.lignes()).toEqual(["[essai] retrait de l'espace après 5 essais (C:\\x ; dernier refus : EBUSY)\n"]);
  });

  it('quatre essais ou moins (sous Windows comme ailleurs) : rien n’est écrit', () => {
    const sortie = sortieErreur();
    retirerAvecReprises('C:\\x', banc(3).options('win32'));
    retirerAvecReprises('C:\\x', banc(0).options('win32'));
    retirerAvecReprises('/x', banc(3).options('linux'));
    expect(sortie.lignes()).toEqual([]);
  });

  it('échec après huit essais : l’erreur d’origine remonte, aucune ligne de réussite n’est écrite', () => {
    const sortie = sortieErreur();
    expect(() => retirerAvecReprises('C:\\x', banc(99).options('win32'))).toThrow('EBUSY');
    expect(sortie.lignes()).toEqual([]);
  });
});
