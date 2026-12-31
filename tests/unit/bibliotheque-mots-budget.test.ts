/**
 * METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-271) — une version nouvelle de chacune des dix méthodes de la bibliothèque,
 * recopiée de la version la plus récente d'avant ce lot à `version` et aux cinq textes du budget près (« Montant commandé »,
 * « Montant payé »). Aucune clé changée ; les versions sources restent intactes ; idée reprise de l'entrée source.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import * as lib from '../../src/core/methods/library';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

/** Table commune des mots (D-271, identique mot pour mot à celle de la fiche BAO-8) : [n°, texte ancien, texte nouveau]. */
const TABLE = [
  [1, 'Montant engagé', 'Montant commandé'],
  [2, 'Montant réalisé', 'Montant payé'],
  [3, 'engagée puis réalisée', 'commandée puis payée'],
  [4, 'le montant engagé', 'le montant commandé'],
  [5, 'le montant réalisé', 'le montant payé'],
  [6, 'Reste à engager', 'Reste à commander'],
  [7, '− montant engagé', '− montant commandé'],
  [8, 'restent à engager', 'restent à commander'],
] as const;

/** [clé, version source, version nouvelle, export source, export nouveau]. */
const PAIRES = [
  ['pret.etapes', '2.1.0', '2.2.0', 'etapes_2_1_0', 'etapes_2_2_0'],
  ['pret.cinq_temps', '2.1.0', '2.2.0', 'cinqTemps_2_1_0', 'cinqTemps_2_2_0'],
  ['pret.iterations_courtes', '2.1.0', '2.2.0', 'iterationsCourtes_2_1_0', 'iterationsCourtes_2_2_0'],
  ['pret.flux', '2.1.0', '2.2.0', 'flux_2_1_0', 'flux_2_2_0'],
  ['pret.cycle_v', '2.1.0', '2.2.0', 'cycleV_2_1_0', 'cycleV_2_2_0'],
  ['pret.services', '2.1.0', '2.2.0', 'services_2_1_0', 'services_2_2_0'],
  ['pret.agile', '1.1.0', '1.2.0', 'agile_1_1_0', 'agile_1_2_0'],
  ['pret.agilepm', '1.1.0', '1.2.0', 'agilepm_1_1_0', 'agilepm_1_2_0'],
  ['pret.safe', '1.1.0', '1.2.0', 'safe_1_1_0', 'safe_1_2_0'],
  ['pret.hybride', '1.1.0', '1.2.0', 'hybride_1_1_0', 'hybride_1_2_0'],
] as const;

const entree = (key: string, version: string) => METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version);
const exporte = (nom: string) => (lib as unknown as Record<string, MethodDefinition | undefined>)[nom];
/** Version la plus récente d'une clé avant ce lot (comparaison semver simple). */
const comparer = (a: string, b: string) => {
  const [x, y] = [a.split('.').map(Number), b.split('.').map(Number)];
  return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]!;
};
// D-294 : « plus récente » s'entend parmi les versions plus anciennes que la nouvelle (une 2.3.0 et une 1.3.0 existent depuis).
const plusRecente = (key: string, nouvelle: string) =>
  METHOD_LIBRARY.map((e) => e.definition)
    .filter((d) => d.key === key && comparer(d.version, nouvelle) < 0)
    .map((d) => d.version)
    .sort(comparer)
    .at(-1);

/** Applique la table (remplacement exact, sensible à la casse) à toutes les chaînes d'une définition ; compte les remplacements. */
function appliquer(d: MethodDefinition): { definition: MethodDefinition; remplacements: number } {
  let remplacements = 0;
  const visite = (v: unknown): unknown => {
    if (typeof v === 'string') {
      let s = v;
      for (const [, ancien, nouveau] of TABLE) {
        const morceaux = s.split(ancien);
        remplacements += morceaux.length - 1;
        s = morceaux.join(nouveau);
      }
      return s;
    }
    if (Array.isArray(v)) return v.map(visite);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, visite(x)]));
    return v;
  };
  return { definition: visite(d) as MethodDefinition, remplacements };
}

/** Toutes les chaînes d'une définition. */
function chaines(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => chaines(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => chaines(x, out));
  return out;
}

/** Clés de tout ce qui porte une clé (types, champs, vues, états, transitions, conditions) : sert à prouver qu'aucune clé ne change. */
function cles(d: MethodDefinition): unknown {
  return JSON.parse(JSON.stringify(d), (k, v) => (k === 'label' || k === 'message' || k === 'description' ? undefined : v));
}

describe('METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-271) : dix versions nouvelles, mots du budget', () => {
  it('la table recopiée est celle de la fiche (huit lignes, mot pour mot)', () => {
    expect(TABLE.map((l) => l.slice(1))).toEqual([
      ['Montant engagé', 'Montant commandé'],
      ['Montant réalisé', 'Montant payé'],
      ['engagée puis réalisée', 'commandée puis payée'],
      ['le montant engagé', 'le montant commandé'],
      ['le montant réalisé', 'le montant payé'],
      ['Reste à engager', 'Reste à commander'],
      ['− montant engagé', '− montant commandé'],
      ['restent à engager', 'restent à commander'],
    ]);
  });

  it('chaque clé a exactement une version nouvelle de ce lot ; 93 entrées en tout (D-1497 : une ; D-1376 et D-1377 : deux ; D-1343 : une ; D-1231 et D-1232 : trois ; D-1110 à D-1116 : quatre ; D-294 et suite de STU-08 : dix de plus chacune ; D-709 et D-803 : trois chacune ; D-809 et D-811 : cinq chacune ; D-870 à D-873 : dix), les dix de ce lot avant ces quarante-sept', () => {
    const toutes = [...new Set(METHOD_LIBRARY.filter((e) => !e.projectType).map((e) => e.definition.key))].sort();
    expect(toutes).toEqual(PAIRES.map((p) => p[0]).sort());
    expect(METHOD_LIBRARY).toHaveLength(93);
    expect(METHOD_LIBRARY.slice(-67, -57).map((e) => `${e.definition.key}@${e.definition.version}`)).toEqual(PAIRES.map(([k, , v]) => `${k}@${v}`));
  });

  for (const [key, vSource, vNouvelle, expSource, expNouvelle] of PAIRES) {
    describe(`${key}@${vNouvelle}`, () => {
      it('exportée, inscrite à la bibliothèque, idée reprise de l’entrée source', () => {
        const e = entree(key, vNouvelle);
        expect(e, 'entrée de la bibliothèque').toBeDefined();
        expect(exporte(expNouvelle)).toBe(e!.definition);
        expect(e!.idea).toBe(entree(key, vSource)!.idea);
      });

      it('recopiée de la version la plus récente d’avant ce lot', () => {
        expect(plusRecente(key, vNouvelle)).toBe(vSource);
        expect(exporte(expSource)).toBe(entree(key, vSource)!.definition);
      });

      it('égale à la source à laquelle on applique la table : exactement cinq remplacements, version remise', () => {
        const source = entree(key, vSource)!.definition;
        const nouvelle = entree(key, vNouvelle)!.definition;
        expect(nouvelle.version).toBe(vNouvelle);
        expect(nouvelle.formatVersion).toBe(source.formatVersion);
        const { definition, remplacements } = appliquer(source);
        expect(remplacements).toBe(5);
        definition.version = vNouvelle;
        expect(nouvelle).toEqual(definition);
      });

      it('aucun texte ancien de la table ne reste ; les mots nouveaux y sont ; la source garde les anciens', () => {
        const nouvelle = entree(key, vNouvelle)!.definition;
        const textes = chaines(nouvelle).join('\n');
        for (const [, ancien] of TABLE) expect(textes, `ancien « ${ancien} »`).not.toContain(ancien);
        expect(textes).toContain('Montant commandé');
        expect(textes).toContain('Montant payé');
        expect(textes).toContain('commandée puis payée');
        expect(textes).toContain('Renseignez le montant commandé.');
        expect(textes).toContain('Renseignez le montant payé.');
        expect(chaines(entree(key, vSource)!.definition).join('\n')).toContain('Montant engagé');
      });

      it('aucune clé changée (champs, types, vues, états, conditions) ; module finance inchangé ; méthode valide', () => {
        const source = entree(key, vSource)!.definition;
        const nouvelle = entree(key, vNouvelle)!.definition;
        expect(cles({ ...nouvelle, version: vSource })).toEqual(cles(source));
        const champs = nouvelle.objectTypes.find((t) => t.key === 'ligne_budgetaire')!.fields;
        expect(champs.find((f) => f.key === 'montant_engage')?.label).toBe('Montant commandé');
        expect(champs.find((f) => f.key === 'montant_realise')?.label).toBe('Montant payé');
        expect(validateMethodDefinition(nouvelle).issues).toEqual([]);
      });
    });
  }
});
