/**
 * Liste des personnes de l'espace (chantier RES-PERS ; UC-18, UC-16, UC-20, UC-36) — noyau pur, sans base ni horloge.
 *
 * Une **personne** a un nom et des **alias** : d'autres écritures de son nom, posées par une fusion
 * **confirmée par une personne** (jamais par un calcul ; renommer ne pose aucun alias). Les éléments ne sont jamais réécrits : ils gardent le nom saisi, et toute
 * lecture qui regroupe par personne (charge du projet, charge partagée) passe par `personResolver`.
 *
 * Comparaison des noms — aucune règle nouvelle, les trois règles existantes seulement :
 *   - **désigner** (un alias désigne sa personne ; unicité d'un nom dans la liste) : `sameName` de `domain/workcal-resolve.ts`
 *     (PD-5 : espaces de bord retirés, rien d'autre — ni casse, ni accents) ;
 *   - **proposer** (écritures voisines, à confirmer) : `normalizeLabel` de `domain/text.ts` (CH-12 : casse, accents, ponctuation,
 *     espaces), puis, mot à mot sur cette même forme, une initiale à la place d'un prénom (« J. Martin » et « Jean Martin »).
 * Une proposition n'est jamais une fusion : rien n'est rapproché sans confirmation.
 *
 * RES-PERS2 — **refus mémorisé** (« ce sont deux personnes différentes ») : une paire de noms pour laquelle la fusion n'est plus proposée.
 * Un refus n'est jamais une fusion (aucun alias, aucun regroupement), sa levée non plus ; il vaut pour ces deux noms **écrits ainsi**
 * (`sameName`, comme un alias — aucune autre règle de comparaison) : un nom renommé ou fusionné sous un autre nom peut être proposé de nouveau.
 */
import { normalizeLabel } from '../domain/text';
import { mixesConfusableScripts, normalizeName, sameName } from '../domain/workcal-resolve';

/** Longueur maximale d'un nom de personne (celle d’un nom de ressource). */
export const PERSON_NAME_MAX = 200;
/** Nombre maximal de personnes de la liste et d'alias d'une personne (bornes de transport, très au-delà de l'usage). */
export const PEOPLE_MAX = 2000;
export const PERSON_ALIASES_MAX = 50;
/** Nombre maximal de refus mémorisés (« deux personnes différentes ») : borne de transport, très au-delà de l'usage. */
export const PEOPLE_DISTINCT_MAX = PEOPLE_MAX;

/** Une personne de la liste. Minimisation : un nom, ses autres écritures ; rien d'autre. */
export interface PersonEntry {
  readonly id: string;
  readonly name: string;
  /** Autres écritures du nom, dans l'ordre où elles ont été fusionnées. */
  readonly aliases: readonly string[];
  /** La fiche marquée « moi » (D-319) ; absent : elle ne l'est pas. */
  readonly me?: true;
  /** Profil à pourvoir (D-728) : la fiche n'est encore personne. */
  readonly profile?: true;
  /**
   * D'où vient chaque autre écriture : '' (son ancien nom, laissé par un renommage), ou le nom de la fiche fusionnée avec laquelle elle est
   * arrivée (ce nom même compris). Une écriture absente ne le dit pas : elle a été posée avant que ce soit noté.
   */
  readonly cameWith?: ReadonlyMap<string, string>;
  /** Fiches fusionnées dans celle-ci (D-539) : ce qui les cite encore est à elle. Absent : aucune. */
  readonly absorbed?: readonly string[];
}

export interface PeopleDirectory {
  readonly people: readonly PersonEntry[];
  /**
   * RES-PERS2 — refus mémorisés : paires de noms dites « deux personnes différentes ». `mergeProposals` ne les propose plus ; elles ne
   * regroupent ni ne séparent rien (`personResolver` ne les lit pas). Absent : aucun refus.
   */
  readonly distinct?: readonly (readonly [string, string])[];
}

/** Ce que la fabrique lit d'un état de la liste (`people.list`) : les personnes, leurs autres écritures, les refus mémorisés. */
export interface PeopleDirectoryInput {
  readonly people: readonly { readonly id: string; readonly name: string; readonly aliases: readonly { readonly name: string }[]; readonly me?: boolean; readonly profile?: true }[];
  readonly distinct?: readonly { readonly names: readonly [string, string] }[];
}

/**
 * **Seule fabrique** de la liste lue par les calculs (propositions, charge, règles d'écriture), côté serveur comme côté écran : tout ce
 * qu'un calcul doit lire de la liste passe ici, pour qu'aucun appelant n'oublie les refus mémorisés.
 */
export function directoryOf(state: PeopleDirectoryInput): PeopleDirectory {
  return {
    people: state.people.map((p) => ({ id: p.id, name: p.name, aliases: p.aliases.map((a) => a.name), ...(p.me ? { me: true as const } : {}), ...(p.profile ? { profile: true as const } : {}) })),
    distinct: (state.distinct ?? []).map((d) => [d.names[0], d.names[1]] as const),
  };
}

export const EMPTY_PEOPLE: PeopleDirectory = { people: [] };

/** La fiche « moi » (D-319) : celle marquée, sinon celle qui porte le nom exact du profil. `null` : aucune, rien n'est créé. */
export function selfEntryOf<T extends { readonly name: string; readonly me?: boolean; readonly profile?: true }>(people: readonly T[], profileName: string | null | undefined): T | null {
  return people.find((p) => p.me === true) ?? people.find((p) => !p.profile && sameName(p.name, profileName)) ?? null;
}

/**
 * Lecteur de la liste pour les modules qui regroupent par personne (charge du projet, charge partagée) : le module `people` l'inscrit
 * à l'ouverture de l'espace sous cette clé (`session.service`) ; un consommateur le retrouve par la même clé, sans importer le module.
 * Sans module `people` : `NO_PEOPLE_SOURCE` (aucun regroupement, comme avant le chantier).
 */
export const PEOPLE_DIRECTORY_SERVICE = 'people.directory';
export interface PeopleDirectorySource {
  directory(): PeopleDirectory;
}
export const NO_PEOPLE_SOURCE: PeopleDirectorySource = { directory: () => EMPTY_PEOPLE };

/** Résolution d'un nom saisi vers sa personne, à l'écriture exacte (`sameName`). */
export interface PersonResolver {
  /** Nom de la personne dont `name` est le nom ou un alias ; sinon `name`, espaces de bord retirés. */
  canonical(name: string): string;
  /** Le nom de la personne puis ses alias ; pour un nom hors liste : lui seul. */
  namesOf(name: string): readonly string[];
  /**
   * Les mêmes noms, rangés par fiche d'origine : d'abord la personne et ses anciens noms (le plus récent d'abord), puis les écritures sans origine
   * connue, une à une, puis chaque fiche fusionnée avec ses anciens noms. Ce qui se choisit par nom se cherche dans cet ordre.
   */
  groupsOf(name: string): readonly (readonly string[])[];
  /** Vrai si la liste porte au moins un alias (sinon rien ne peut être regroupé). */
  readonly hasAliases: boolean;
}

export function personResolver(dir: PeopleDirectory | null | undefined): PersonResolver {
  const byName = new Map<string, PersonEntry>();
  let hasAliases = false;
  for (const p of dir?.people ?? []) {
    // Le nom d'une personne passe avant l'alias d'une autre (une liste incohérente ne change jamais le nom d'une personne).
    byName.set(normalizeName(p.name), p);
  }
  for (const p of dir?.people ?? []) {
    for (const a of p.aliases) {
      const key = normalizeName(a);
      if (key === '' || byName.has(key)) continue;
      byName.set(key, p);
      hasAliases = true;
    }
  }
  const namesOf = (name: string): string[] => {
    const key = normalizeName(name);
    const p = byName.get(key);
    return p ? [normalizeName(p.name), ...p.aliases.map(normalizeName).filter((a) => a !== '' && byName.get(a) === p && a !== normalizeName(p.name))] : [key];
  };
  return {
    hasAliases,
    canonical(name) {
      const key = normalizeName(name);
      const p = byName.get(key);
      return p ? normalizeName(p.name) : key;
    },
    namesOf,
    groupsOf(name) {
      const [today, ...others] = namesOf(name);
      const cameWith = byName.get(normalizeName(name))?.cameWith;
      const from = (origin: string | undefined): string[] => others.filter((a) => cameWith?.get(a) === origin).reverse();
      const merged = [...new Set(others.map((a) => cameWith?.get(a)))].filter((o) => o !== undefined && o !== '');
      return [[today!, ...from('')], ...from(undefined).map((a) => [a]), ...merged.map((o) => from(o).sort((a, b) => Number(b === o) - Number(a === o)))];
    },
  };
}

/** Nom d'une personne tel que l'écrit la liste, pour une autre écriture lue dans un fichier ou un outil ; tout autre nom reste tel que lu. */
export function currentName(people: PersonResolver | undefined): ((name: string) => string) | undefined {
  if (!people?.hasAliases) return undefined;
  return (name) => (sameName(people.canonical(name), name) ? name : people.canonical(name));
}

/** Pourquoi deux écritures sont voisines : la seule écriture (casse, accents, ponctuation, espaces), ou une initiale pour un prénom. */
export type CloseReason = 'writing' | 'initial';

/**
 * Deux noms sont-ils des écritures voisines ? `null` : non (ou le même nom exact). Sert à **proposer** une fusion, jamais à regrouper.
 * « initial » : même nombre de mots, chaque mot égal ou réduit à l'initiale de l'autre, et au moins un mot entier commun (le nom de
 * famille) : « J. Martin » et « Jean Martin » ; jamais « Jean Martin » et « Jacques Martin », ni des initiales seules.
 */
export function closeNames(a: string, b: string): CloseReason | null {
  if (normalizeName(a) === '' || normalizeName(b) === '' || sameName(a, b)) return null;
  const x = normalizeLabel(a);
  const y = normalizeLabel(b);
  if (x === '' || y === '') return null;
  if (x === y) return 'writing';
  const xs = x.split(' ');
  const ys = y.split(' ');
  if (xs.length !== ys.length || xs.length < 2) return null;
  let whole = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const s = xs[i]!;
    const t = ys[i]!;
    if (s === t) {
      if (s.length > 1) whole += 1;
      continue;
    }
    const initial = (s.length === 1 && t.length > 1 && t.startsWith(s)) || (t.length === 1 && s.length > 1 && s.startsWith(t));
    if (!initial) return null;
  }
  return whole > 0 ? 'initial' : null;
}

/** Deux écritures à rapprocher, si une personne le confirme. `names` : dans l'ordre alphabétique (français). */
export interface MergeProposal {
  names: [string, string];
  reason: CloseReason;
}

/**
 * Paires d'écritures voisines parmi des noms (valeurs de champs, noms de la liste) : une paire par couple de **personnes** distinctes,
 * après résolution par la liste — deux écritures déjà fusionnées ne se proposent plus. Jamais un groupe : une initiale ambiguë
 * (« J. Martin », « Jean Martin », « Jacques Martin ») propose chaque paire, la personne choisit.
 */
export function mergeProposals(names: readonly string[], dir: PeopleDirectory | null | undefined): MergeProposal[] {
  const resolver = personResolver(dir);
  const unique = [...new Set(names.map((n) => resolver.canonical(n)).filter((n) => n !== ''))].sort(byProposalOrder);
  const out: MergeProposal[] = [];
  for (let i = 0; i < unique.length; i += 1) {
    for (let j = i + 1; j < unique.length; j += 1) {
      const reason = closeNames(unique[i]!, unique[j]!);
      // RES-PERS2 : une paire dite « deux personnes différentes » ne se propose plus (refus mémorisé, écriture exacte).
      if (reason && !isDistinctPair(dir, unique[i]!, unique[j]!)) out.push({ names: [unique[i]!, unique[j]!], reason });
    }
  }
  return out;
}

/** Ordre des deux noms d'une proposition (et d'un refus mémorisé) : alphabétique français, puis ordre des signes. */
const byProposalOrder = (a: string, b: string): number => a.localeCompare(b, 'fr') || (a < b ? -1 : a > b ? 1 : 0);

/** RES-PERS2 — ces deux noms, écrits ainsi (`sameName`), sont-ils une paire refusée ? Sans ordre. */
export function isDistinctPair(dir: PeopleDirectory | null | undefined, a: string, b: string): boolean {
  return (dir?.distinct ?? []).some(([x, y]) => (sameName(x, a) && sameName(y, b)) || (sameName(x, b) && sameName(y, a)));
}

export type DistinctPlan = { ok: true; names: [string, string] } | { ok: false; message: string };

/** Les deux noms d'un refus, espaces de bord retirés, dans l'ordre des propositions ; `null` : une écriture vide ou hors borne. */
export function distinctPairOf(aRaw: string, bRaw: string): [string, string] | null {
  const a = normalizeName(aRaw);
  const b = normalizeName(bRaw);
  if (a === '' || b === '' || a.length > PERSON_NAME_MAX || b.length > PERSON_NAME_MAX) return null;
  return byProposalOrder(a, b) <= 0 ? [a, b] : [b, a];
}

/**
 * RES-PERS2 — règles d'un refus (« ce sont deux personnes différentes »), sans rien écrire. La paire doit être une proposition possible :
 * deux écritures **voisines** (`closeNames`), qui ne sont pas déjà la même personne, et dont aucune n'est l'alias d'une personne (les
 * propositions portent sur le nom de la personne). Refuser n'écrit ni alias ni personne.
 */
export function planDistinct(dir: PeopleDirectory, aRaw: string, bRaw: string): DistinctPlan {
  const names = distinctPairOf(aRaw, bRaw);
  if (!names) {
    return { ok: false, message: normalizeName(aRaw) === '' || normalizeName(bRaw) === '' ? 'Indiquez les deux écritures à distinguer.' : `Le nom d’une personne tient en ${PERSON_NAME_MAX} signes au plus.` };
  }
  const [a, b] = names;
  if (a === b) return { ok: false, message: `« ${a} » : c’est la même écriture, il n’y a rien à distinguer.` };
  const resolver = personResolver(dir);
  const [pa, pb] = [resolver.canonical(a), resolver.canonical(b)];
  if (pa === pb) {
    const [alias, name] = pa === a ? [b, a] : [a, pa];
    return { ok: false, message: `« ${alias} » est déjà une autre écriture de « ${name} » : pour les distinguer, défaites d’abord cette fusion dans la liste des personnes.` };
  }
  for (const [name, person] of [[a, pa], [b, pb]] as const) {
    if (person !== name) return { ok: false, message: `« ${name} » est une autre écriture de « ${person} » : la proposition de fusion porte sur le nom « ${person} ».` };
  }
  if (closeNames(a, b) === null) {
    return { ok: false, message: `« ${a} » et « ${b} » ne sont pas des écritures voisines : aucune fusion n’est proposée pour elles, il n’y a rien à refuser.` };
  }
  return { ok: true, names };
}

export type NameCheck = { ok: true; name: string } | { ok: false; message: string };

/**
 * Nom d'une personne à inscrire ou à renommer : non vide, borné, et libre dans la liste (ni le nom d'une autre personne, ni l'alias
 * d'une autre). `selfId` : la personne qu'on modifie (son nom actuel et ses propres alias restent permis).
 */
export function validatePersonName(raw: string, dir: PeopleDirectory, selfId?: string): NameCheck {
  const name = normalizeName(raw);
  if (name === '') return { ok: false, message: 'Le nom de la personne est obligatoire.' };
  if (/\p{Surrogate}/u.test(name)) return { ok: false, message: 'Ce nom contient un signe qui ne se lit pas : donnez un autre nom.' };
  if (mixesConfusableScripts(name)) return { ok: false, message: 'Ce nom mêle plusieurs alphabets qui se ressemblent (latin, cyrillique, grec) : écrivez-le dans un seul.' };
  if (name.length > PERSON_NAME_MAX) return { ok: false, message: `Le nom d’une personne tient en ${PERSON_NAME_MAX} signes au plus.` };
  for (const p of dir.people) {
    if (p.id === selfId) continue;
    if (sameName(p.name, name)) return { ok: false, message: `Une personne de la liste s’appelle déjà « ${name} ».` };
    if (p.aliases.some((a) => sameName(a, name))) return { ok: false, message: `« ${name} » est déjà une autre écriture de « ${p.name} ».` };
  }
  return { ok: true, name };
}

/** Identifiant écrit → personne de la liste : celle qui a absorbé cette fiche, sinon la fiche elle-même, listée ou non. */
export function keeperOf(dir: PeopleDirectory): (id: string) => string {
  const kept = new Map(dir.people.flatMap((p) => (p.absorbed ?? []).map((id) => [id, p.id] as const)));
  return (id) => kept.get(id) ?? id;
}

/** Ce qu'une fusion confirmée écrit : la personne gardée (créée si elle n'est pas dans la liste), l'écriture absorbée, et celles qui la suivent. */
export type MergePlan =
  | {
      ok: true;
      keep: { id: string | null; name: string };
      create: boolean;
      /** L'écriture qui devient un alias de la personne gardée : celle que la fenêtre de confirmation a citée. */
      alias: string;
      /** Autres écritures de la personne absorbée (anciens noms, fusions) : elles la suivent, et la fenêtre les cite. */
      follow: string[];
      /** Personne absorbée (inscrite), retirée de la liste ; `null` si l'écriture absorbée n'était pas une personne. */
      removePersonId: string | null;
    }
  | { ok: false; message: string };

/**
 * Règles d'une fusion, sans rien écrire. **Une fusion ne déplace que ce que la fenêtre cite** : `keep` est le nom d'une personne ou un nom
 * hors liste (la personne est alors créée), `absorb` un nom hors liste ou le nom d'une personne inscrite, dont les autres écritures suivent
 * (un renommage en laisse toujours une, D-319). Refus : écriture vide, même écriture, un alias en `keep` ou en `absorb` (il désigne une autre
 * personne que celle que la fenêtre cite), trop d'écritures pour une seule personne.
 */
export function planMerge(dir: PeopleDirectory, keepRaw: string, absorbRaw: string): MergePlan {
  const keepName = normalizeName(keepRaw);
  const absorbName = normalizeName(absorbRaw);
  if (keepName === '' || absorbName === '') return { ok: false, message: 'Indiquez les deux écritures à fusionner.' };
  if (keepName.length > PERSON_NAME_MAX || absorbName.length > PERSON_NAME_MAX) return { ok: false, message: `Le nom d’une personne tient en ${PERSON_NAME_MAX} signes au plus.` };
  if (keepName === absorbName) return { ok: false, message: `« ${keepName} » : c’est la même écriture, il n’y a rien à fusionner.` };
  const named = (name: string) => dir.people.find((p) => sameName(p.name, name)) ?? null;
  const bearer = (name: string) => dir.people.find((p) => p.aliases.some((a) => sameName(a, name))) ?? null;
  const keep = named(keepName);
  const absorb = named(absorbName);
  const keepBearer = keep ? null : bearer(keepName);
  const absorbBearer = absorb ? null : bearer(absorbName);
  if (absorbBearer && keep && absorbBearer.id === keep.id) return { ok: false, message: `« ${absorbName} » est déjà une autre écriture de « ${keep.name} ».` };
  if (keepBearer && absorb && keepBearer.id === absorb.id) return { ok: false, message: `« ${keepName} » est déjà une autre écriture de « ${absorb.name} ».` };
  if (keepBearer) return { ok: false, message: `« ${keepName} » est une autre écriture de « ${keepBearer.name} » : pour fusionner avec cette personne, gardez le nom « ${keepBearer.name} ».` };
  if (absorbBearer) return { ok: false, message: `« ${absorbName} » est déjà une autre écriture de « ${absorbBearer.name} » : défaites d’abord cette fusion dans la liste des personnes.` };
  const follow = absorb?.aliases.map(normalizeName) ?? [];
  if ((keep?.aliases.length ?? 0) + 1 + follow.length > PERSON_ALIASES_MAX) return { ok: false, message: `Une personne garde ${PERSON_ALIASES_MAX} écritures au plus.` };
  return {
    ok: true,
    keep: { id: keep?.id ?? null, name: keep ? normalizeName(keep.name) : keepName },
    create: !keep,
    alias: absorbName,
    follow,
    removePersonId: absorb?.id ?? null,
  };
}

/** « une initiale à la place d'un prénom » ou « casse, accents, ponctuation ou espaces » : la raison dite à l'écran. */
export function closeReasonText(reason: CloseReason): string {
  return reason === 'initial' ? 'une initiale à la place d’un prénom' : 'casse, accents, ponctuation ou espaces';
}

/** Phrase de la charge : un alias compté avec sa personne (dite seulement quand le regroupement a réellement eu lieu). */
export function groupedText(alias: string, name: string): string {
  return `Liste des personnes : « ${alias} » est comptée avec « ${name} » (fusion confirmée dans la liste des personnes ; les éléments gardent le nom saisi).`;
}

