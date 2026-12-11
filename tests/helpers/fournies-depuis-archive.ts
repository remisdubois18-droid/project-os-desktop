/**
 * Versions fournies d'office ajoutées depuis l'espace de référence « avant Studio » (archive figée de SM-02, `tests/fixtures/espace-reference`).
 * À l'ouverture d'un espace, `installBuiltins` installe les versions fournies d'office qui manquent, sans jamais toucher une version déjà là.
 * Les essais qui comparent l'archive avant et après son ouverture attendent donc les lignes de l'archive, plus ces versions-là, et rien d'autre.
 * Première version concernée : `builtin.phases` 1.4.0 (tranche ch-rd-m, D-294 ; passage de la coordination, CH-342). L'archive et
 * `contenu.json` ne changent pas.
 */
import { checksumOf } from '../../src/backend/util/hash';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { ContenuEspace } from '../fixtures/espace-reference/construire';

type Methode = ContenuEspace['methodes'][number];

const cleVersion = (key: string, version: string): string => `${key}@${version}`;

/** Versions fournies d'office absentes de la liste donnée (`clé@version`). */
export function fourniesAbsentes(presentes: Iterable<string>): MethodDefinition[] {
  const vues = new Set(presentes);
  return BUILTIN_METHODS.filter((d) => !vues.has(cleVersion(d.key, d.version)));
}

/** Méthodes attendues après l'ouverture de l'archive : celles de `contenu.json`, plus les versions fournies d'office ajoutées depuis, triées comme `contenu.json`. */
export function methodesAttendues(c: ContenuEspace): Methode[] {
  const ajoutees: Methode[] = fourniesAbsentes(c.methodes.map((m) => cleVersion(m.cle, m.version))).map((d) => ({
    cle: d.key,
    version: d.version,
    statut: 'published',
    origine: 'builtin',
    empreinte: checksumOf(d),
  }));
  return [...c.methodes, ...ajoutees].sort((a, b) => cleVersion(a.cle, a.version).localeCompare(cleVersion(b.cle, b.version)));
}

/** Lignes `method_versions` lues après l'ouverture, sans les versions fournies d'office absentes des lignes d'avant (celles-là seulement). */
export function sansFourniesAjoutees<T extends { method_key: unknown; version: unknown }>(apres: readonly T[], avant: readonly T[]): T[] {
  const ajoutees = new Set(fourniesAbsentes(avant.map((r) => cleVersion(String(r.method_key), String(r.version)))).map((d) => cleVersion(d.key, d.version)));
  return apres.filter((r) => !ajoutees.has(cleVersion(String(r.method_key), String(r.version))));
}
