/**
 * METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-264, D-265) — une version nouvelle de chacune des dix méthodes de la bibliothèque,
 * recopiée de la version la plus récente à deux champs près : `version` et le libellé de la vue `documents`
 * (« Registre des documents »). Clé de la vue, format et tout le reste inchangés ; idée reprise de l'entrée source.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import * as lib from '../../src/core/methods/library';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

/** [clé, version source (la plus récente avant ce lot), version nouvelle, export source, export nouveau]. */
const PAIRES = [
  ['pret.etapes', '2.0.0', '2.1.0', 'etapes_2_0_0', 'etapes_2_1_0'],
  ['pret.cinq_temps', '2.0.0', '2.1.0', 'cinqTemps_2_0_0', 'cinqTemps_2_1_0'],
  ['pret.iterations_courtes', '2.0.0', '2.1.0', 'iterationsCourtes_2_0_0', 'iterationsCourtes_2_1_0'],
  ['pret.flux', '2.0.0', '2.1.0', 'flux_2_0_0', 'flux_2_1_0'],
  ['pret.cycle_v', '2.0.0', '2.1.0', 'cycleV_2_0_0', 'cycleV_2_1_0'],
  ['pret.services', '2.0.0', '2.1.0', 'services_2_0_0', 'services_2_1_0'],
  ['pret.agile', '1.0.0', '1.1.0', 'agile_1_0_0', 'agile_1_1_0'],
  ['pret.agilepm', '1.0.0', '1.1.0', 'agilepm_1_0_0', 'agilepm_1_1_0'],
  ['pret.safe', '1.0.0', '1.1.0', 'safe_1_0_0', 'safe_1_1_0'],
  ['pret.hybride', '1.0.0', '1.1.0', 'hybride_1_0_0', 'hybride_1_1_0'],
] as const;

const entree = (key: string, version: string) => METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version);
const exporte = (nom: string) => (lib as unknown as Record<string, MethodDefinition | undefined>)[nom];
/** Version la plus récente d'une clé avant ce lot (comparaison semver simple, numéros entiers). */
const comparer = (a: string, b: string) => {
  const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)];
  return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]!;
};
// D-271 : « plus récente » s'entend parmi les versions plus anciennes que la nouvelle (une 2.2.0 et une 1.2.0 existent depuis).
const plusRecente = (key: string, nouvelle: string) =>
  METHOD_LIBRARY.map((e) => e.definition)
    .filter((d) => d.key === key && comparer(d.version, nouvelle) < 0)
    .map((d) => d.version)
    .sort(comparer)
    .at(-1);

describe('METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS : dix versions nouvelles, vue « Registre des documents »', () => {
  it('chaque clé de la bibliothèque a exactement une version nouvelle de ce lot ; 93 entrées en tout (D-1497 : une ; D-1376 et D-1377 : deux ; D-1343 : une ; D-1231 et D-1232 : trois ; D-1110 à D-1116 : quatre ; D-271, D-294 et suite de STU-08 : dix de plus chacune ; D-709 et D-803 : trois chacune ; D-809 et D-811 : cinq chacune ; D-870 à D-873 : dix)', () => {
    const cles = [...new Set(METHOD_LIBRARY.filter((e) => !e.projectType).map((e) => e.definition.key))].sort();
    expect(cles).toEqual(PAIRES.map((p) => p[0]).sort());
    expect(METHOD_LIBRARY).toHaveLength(93);
    // Les dix de ce lot, dans l'ordre de la fiche, avant les trente de D-271, D-294 et de la suite de STU-08, puis les trois de D-709, les trois de D-803 et les dix de D-809 et D-811 et les dix de D-870 à D-873, les quatre de D-1110 à D-1116 et les trois de D-1231 et D-1232.
    expect(METHOD_LIBRARY.slice(-77, -67).map((e) => `${e.definition.key}@${e.definition.version}`)).toEqual(PAIRES.map(([k, , v]) => `${k}@${v}`));
  });

  for (const [key, vSource, vNouvelle, expSource, expNouvelle] of PAIRES) {
    describe(`${key}@${vNouvelle}`, () => {
      it('exportée, inscrite à la bibliothèque, idée reprise de l’entrée source', () => {
        const e = entree(key, vNouvelle);
        expect(e, 'entrée de la bibliothèque').toBeDefined();
        expect(exporte(expNouvelle)).toBe(e!.definition);
        expect(e!.idea).toBe(entree(key, vSource)!.idea);
      });

      it('recopiée de la version la plus récente', () => {
        expect(plusRecente(key, vNouvelle)).toBe(vSource);
        expect(exporte(expSource)).toBe(entree(key, vSource)!.definition);
      });

      it('identique à la source à deux champs près : version et libellé de la vue `documents`', () => {
        const source = entree(key, vSource)!.definition;
        const nouvelle = entree(key, vNouvelle)!.definition;
        expect(nouvelle.version).toBe(vNouvelle);
        expect(nouvelle.formatVersion).toBe(source.formatVersion);
        const vue = nouvelle.views.find((v) => v.key === 'documents');
        expect(vue?.label).toBe('Registre des documents');
        expect(source.views.find((v) => v.key === 'documents')?.label).toBe('Documents');
        const remise = structuredClone(nouvelle) as MethodDefinition;
        remise.version = source.version;
        remise.views.find((v) => v.key === 'documents')!.label = 'Documents';
        expect(remise).toEqual(source);
      });

      it('aucune vue ne s’appelle « Documents » ; méthode valide sans problème', () => {
        const nouvelle = entree(key, vNouvelle)!.definition;
        expect(nouvelle.views.filter((v) => v.label === 'Documents')).toEqual([]);
        expect(validateMethodDefinition(nouvelle).issues).toEqual([]);
      });
    });
  }

  it('les versions sources restent intactes (libellé « Documents » gardé)', () => {
    for (const d of METHOD_LIBRARY.slice(0, 16).map((e) => e.definition)) {
      expect(d.views.find((v) => v.key === 'documents')?.label, `${d.key}@${d.version}`).toBe('Documents');
    }
  });
});
