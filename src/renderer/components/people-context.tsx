/**
 * Personnes proposées dans les champs « personne » (tranche PIL-P) : le nom du profil, complété par la liste des personnes
 * (`withPeopleList`) ; aucune saisie libre (D-319) : on choisit une personne ou on en ajoute une (`PersonInput`). La valeur
 * enregistrée reste le nom (champ `person` en texte, `core/contracts/method.ts`).
 *
 * Le contexte est posé par le cadre de l'espace (`WorkspaceLayout`) autour des écrans des projets, de « Mon travail », des
 * réunions et des rubriques de `PEOPLE_SECTIONS` ; du Studio, seuls les modèles de projet le reçoivent, pour la création d'un projet (D-696) : aucun nom réel n'entre dans une définition de méthode
 * (D-PIL-13). Sans contexte, un champ « personne » reste une simple saisie de texte.
 */
import { createContext, createElement, useContext, useEffect, useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import type { PeopleState } from '../../core/contracts/api/people';
import { sameName } from '../../core/domain/workcal-resolve';
import { closeNames, selfEntryOf } from '../../core/people';

/**
 * Personne proposée : nom à enregistrer. RES-PERS : `aliases`, les autres écritures de la personne dans la liste des personnes
 * (fusion confirmée) — jamais proposées à la saisie, seulement reconnues.
 */
export interface PersonChoice {
  name: string;
  aliases?: readonly string[];
  /** La personne qui utilise l'application (sa fiche « moi », sinon le nom du profil) : montrée « Moi (nom) » en tête de liste (NOV-10, audit du 21/12/2026). */
  self?: true;
  /** Montrée, mais pas à choisir ici, avec cette raison : « Bo Lambert (déjà dans l’équipe) ». Un nom presque pareil la propose quand même. */
  off?: string;
  /** Profil à pourvoir (D-728) : se choisit comme une personne, et se confie plus tard à quelqu'un. */
  profile?: true;
}

export const PeopleContext = createContext<readonly PersonChoice[] | null>(null);

/** Personnes proposées à l'écran courant ; `null` hors du contexte (Studio, écran non prévu). */
export function usePeople(): readonly PersonChoice[] | null {
  return useContext(PeopleContext);
}

/** Liste proposée : le nom du profil ; `null` tant que le profil n'est pas lu (rien n'est proposé plutôt qu'une liste fausse). */
export function peopleFrom(profile: { name: string | null | undefined } | null | undefined): readonly PersonChoice[] | null {
  if (!profile) return null;
  const name = profile.name?.trim();
  return name ? [{ name, self: true }] : [];
}

/**
 * Aide « Vouliez-vous dire » : la personne proposée dont le nom ne diffère de la saisie que par la casse, les accents, la
 * ponctuation ou les espaces (`normalizeLabel`, règle commune CH-12), ou par une initiale à la place d'un prénom (RES-PERS,
 * `closeNames` : la même règle que les propositions de fusion) ; `null` si la saisie est vide, déjà exacte, déjà une autre écriture
 * reconnue (`aliasChoice`), ou proche de plusieurs noms. Rien n'est corrigé sans clic.
 */
export function closeChoice(value: string, choices: readonly PersonChoice[]): PersonChoice | null {
  const v = value.trim();
  if (!v || choices.some((c) => c.name === v) || aliasChoice(v, choices)) return null;
  const near = choices.filter((c) => closeNames(c.name, v) !== null);
  return near.length === 1 ? near[0]! : null;
}

/**
 * RES-PERS : la personne dont la saisie est une **autre écriture** reconnue (alias de la liste des personnes, écriture exacte) ;
 * `null` sinon, ou si la saisie est déjà le nom d'une personne proposée. L'écran le dit et propose le nom de la personne ; la saisie
 * reste permise (elle est comptée avec la personne).
 */
export function aliasChoice(value: string, choices: readonly PersonChoice[]): PersonChoice | null {
  const v = value.trim();
  if (!v || choices.some((c) => c.name === v)) return null;
  return choices.find((c) => c.aliases?.some((a) => sameName(a, v))) ?? null;
}

/**
 * RES-PERS : la liste proposée dans tout champ « personne » — le nom du profil
 * **plus** les personnes de la liste des personnes. Une personne de la liste de même nom qu'une personne
 * proposée, ne fait pas de doublon : elle lui apporte ses autres écritures. `null` tant que la liste d'avant n'est pas lue ; une liste
 * des personnes non lue laisse la liste d'avant telle quelle. « Moi » est la fiche (`selfEntryOf`) : le nom du profil n'est alors plus
 * proposé à côté, il inscrirait une seconde fiche de la même personne.
 */
export function withPeopleList(base: readonly PersonChoice[] | null, list: PeopleState | null | undefined): readonly PersonChoice[] | null {
  if (!base) return null;
  if (!list || list.people.length === 0) return base;
  const me = selfEntryOf(list.people, base.find((c) => c.self)?.name);
  const out: PersonChoice[] = base.filter((c) => !me || !c.self || sameName(c.name, me.name)).map((c) => ({ ...c }));
  for (const p of list.people) {
    const aliases = p.aliases.map((a) => a.name);
    const known = out.find((c) => sameName(c.name, p.name));
    if (known) {
      known.aliases = [...(known.aliases ?? []), ...aliases];
      if (p === me) known.self = true;
    } else if (p.name.trim() !== '') {
      out.push({ name: p.name, aliases, ...(p === me ? { self: true as const } : {}), ...(p.profile ? { profile: true as const } : {}) });
    }
  }
  return out.sort((a, b) => Number(!!b.self) - Number(!!a.self) || a.name.localeCompare(b.name, 'fr'));
}

/* Changement de la liste des personnes : le module `people` n'écrit aucun événement (liste propre au poste), l'écran qui écrit prévient donc
   lui-même les lectures qui en dépendent (champs « personne », charge du projet, charge partagée). */
const peopleListeners = new Set<() => void>();
export function notifyPeopleChanged(): void {
  for (const l of [...peopleListeners]) l();
}
/** Rappelle `onChange` à chaque écriture de la liste des personnes faite par cet écran. */
export function usePeopleChanged(onChange: () => void): void {
  useEffect(() => {
    peopleListeners.add(onChange);
    return () => {
      peopleListeners.delete(onChange);
    };
  }, [onChange]);
}

/** Ce nom est-il celui d'un profil à pourvoir (D-728) ? */
export function useProfileNames(): ReadonlySet<string> {
  const people = usePeople();
  return useMemo(() => new Set((people ?? []).filter((p) => p.profile).map((p) => p.name)), [people]);
}

/* ------------------------------------------------------------------------------------- D-319 : inscription d'une nouvelle fiche */
/**
 * Inscripteur d'une nouvelle fiche, posé par le module d'interface des personnes à son chargement (`features/people/index.ts`) : ce fichier
 * n'appelle aucune méthode lui-même. Sans inscripteur, le nom choisi est inscrit par le noyau à l'enregistrement du champ.
 */
type PersonAdder = (name: string, profile?: boolean) => Promise<void>;
let personAdder: PersonAdder | null = null;
export function registerPersonAdder(adder: PersonAdder | null): void {
  personAdder = adder;
}
/** Inscrit `name` comme nouvelle fiche, personne ou profil à pourvoir (erreur lisible si la liste le refuse). */
export async function addPerson(name: string, profile = false): Promise<void> {
  if (personAdder) await personAdder(name, profile);
}

/* ------------------------------------------------------------------------------------------------ RES-PERS : propositions de fusion */
/**
 * Emplacement des propositions de fusion (écritures voisines parmi des noms affichés), posé par la charge du projet et la charge partagée
 * au-dessus de leur tableau. Ces deux modules d'interface n'importent pas le module « people » : celui-ci inscrit son bloc ici à son
 * chargement (`registerMergeProposals`, `features/people/index.tsx`). Ce fichier ne lit rien lui-même (aucun client d'API) : sans bloc
 * inscrit, l'emplacement ne rend rien.
 */
export interface MergeProposalsProps {
  /** Noms affichés (ressources de la charge). */
  names: readonly string[];
  /** Relire l'écran après une fusion confirmée. */
  onMerged?: () => void;
}
let mergeProposalsBlock: ComponentType<MergeProposalsProps> | null = null;
const blockListeners = new Set<() => void>();
export function registerMergeProposals(block: ComponentType<MergeProposalsProps> | null): void {
  mergeProposalsBlock = block;
  for (const l of [...blockListeners]) l();
}
const subscribeBlock = (l: () => void) => {
  blockListeners.add(l);
  return () => {
    blockListeners.delete(l);
  };
};
export function MergeProposals(props: MergeProposalsProps): ReactNode {
  const Block = useSyncExternalStore(subscribeBlock, () => mergeProposalsBlock, () => mergeProposalsBlock);
  return Block ? createElement(Block, props) : null;
}
