/**
 * Personnes proposées dans les champs « personne » (tranche PIL-P) : le nom du profil, complété par la liste des personnes
 * (`withPeopleList`) ; aucune saisie libre (D-319) : on choisit une personne ou on en ajoute une (`PersonInput`). La V1 est individuelle (D-313) : aucun compte d'équipe. La valeur
 * enregistrée reste le nom (champ `person` en texte, `core/contracts/method.ts`).
 *
 * Le contexte est posé par le cadre de l'espace (`WorkspaceLayout`) autour des écrans des projets, de « Mon travail » et des
 * réunions seulement ; le Studio ne le reçoit pas : aucun nom de compte réel n'entre dans une définition de méthode
 * (D-PIL-13). Sans contexte, un champ « personne » reste une simple saisie de texte.
 */
import { createContext, createElement, useContext, useEffect, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import type { PeopleState } from '../../core/contracts/api/people';
import { sameName } from '../../core/domain/workcal-resolve';
import { closeNames, type PeopleDirectory } from '../../core/people';

/**
 * Personne proposée : nom à enregistrer, compte de l'équipe (`null` : personne sans compte, ou hors équipe). RES-PERS : `aliases`, les
 * autres écritures de la personne dans la liste des personnes (fusion confirmée) — jamais proposées à la saisie, seulement reconnues.
 */
export interface PersonChoice {
  name: string;
  accountId: string | null;
  aliases?: readonly string[];
}

export const PeopleContext = createContext<readonly PersonChoice[] | null>(null);

/**
 * U2 (audit du 18/12/2026, PAR-03) : nom de la personne de l'écran (profil), posé par le cadre de l'espace avec la liste. Un champ
 * « personne » le propose en premier, sous la forme « Moi (Léa Durand) » ; la valeur enregistrée reste le nom. `null` : inconnu.
 */
export const MyNameContext = createContext<string | null>(null);

/** Personnes proposées à l'écran courant ; `null` hors du contexte (Studio, écran non prévu). */
export function usePeople(): readonly PersonChoice[] | null {
  return useContext(PeopleContext);
}

/** Liste proposée : le nom du profil ; `null` tant que le profil n'est pas lu (rien n'est proposé plutôt qu'une liste fausse). */
export function peopleFrom(profile: { name: string | null | undefined } | null | undefined): readonly PersonChoice[] | null {
  if (!profile) return null;
  const name = profile.name?.trim();
  return name ? [{ name, accountId: null }] : [];
}

/** Compte désigné exactement par ce nom ; `null` si aucun, ou si deux comptes portent ce nom (ambigu). */
export function choiceNamed(value: string, choices: readonly PersonChoice[]): PersonChoice | null {
  const v = value.trim();
  const same = choices.filter((c) => c.name === v);
  return same.length === 1 ? same[0]! : null;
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
 * RES-PERS : la liste proposée dans tout champ « personne » — les personnes d'avant (comptes actifs de l'équipe, ou le nom du profil)
 * **plus** les personnes de la liste des personnes. Une personne de la liste liée à un compte proposé, ou de même nom qu'une personne
 * proposée, ne fait pas de doublon : elle lui apporte ses autres écritures. `null` tant que la liste d'avant n'est pas lue ; une liste
 * des personnes non lue (ou refusée) laisse la liste d'avant telle quelle.
 */
export function withPeopleList(base: readonly PersonChoice[] | null, list: PeopleState | null | undefined): readonly PersonChoice[] | null {
  if (!base) return null;
  if (!list || list.people.length === 0) return base;
  const out: PersonChoice[] = base.map((c) => ({ ...c }));
  for (const p of list.people) {
    const aliases = p.aliases.map((a) => a.name);
    const known = (p.accountId ? out.find((c) => c.accountId === p.accountId) : undefined) ?? out.find((c) => sameName(c.name, p.name));
    if (known) {
      // Le nom du compte fait foi : si la personne liée porte encore un autre nom, il est reconnu comme une autre écriture.
      const extra = sameName(known.name, p.name) ? aliases : [p.name, ...aliases];
      known.aliases = [...(known.aliases ?? []), ...extra];
    } else if (p.name.trim() !== '') {
      out.push({ name: p.name, accountId: null, aliases });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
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

/* ------------------------------------------------------------------------------------- D-319 : inscription d'une nouvelle fiche */
/**
 * Inscripteur d'une nouvelle fiche, posé par le module d'interface des personnes à son chargement (`features/people/index.ts`) : ce fichier
 * n'appelle aucune méthode lui-même. Sans inscripteur, le nom choisi est inscrit par le noyau à l'enregistrement du champ.
 */
let personAdder: ((name: string) => Promise<void>) | null = null;
export function registerPersonAdder(adder: ((name: string) => Promise<void>) | null): void {
  personAdder = adder;
}
/** Inscrit `name` comme nouvelle fiche (erreur lisible si la liste le refuse). */
export async function addPerson(name: string): Promise<void> {
  if (personAdder) await personAdder(name);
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

/* ------------------------------------------------------------------------------- Audit du 18/12/2026 (TRV-06) : éléments d'une personne */
/**
 * Emplacement de la fenêtre « Éléments ouverts de … » ouverte depuis un nom de la « Liste des personnes ». Le module « people » n'importe
 * pas « Mon travail », qui porte la liste et son chargement : le cadre de l'espace inscrit la fenêtre ici (`registerPersonWork`,
 * `shell/WorkspaceLayout.tsx`). Sans fenêtre inscrite, les noms restent du texte.
 */
export interface PersonWorkProps {
  name: string;
  /** Liste des personnes (autres écritures du nom) ; `null` : illisible, le nom exact seul. */
  directory: PeopleDirectory | null;
  onClose: () => void;
  /** Un élément est ouvert dans son projet : la fenêtre qui porte la liste (charge du projet, charge partagée) se ferme aussi. */
  onLeave?: () => void;
}
let personWorkDialog: ComponentType<PersonWorkProps> | null = null;
const personWorkListeners = new Set<() => void>();
export function registerPersonWork(dialog: ComponentType<PersonWorkProps> | null): void {
  personWorkDialog = dialog;
  for (const l of [...personWorkListeners]) l();
}
const subscribePersonWork = (l: () => void) => {
  personWorkListeners.add(l);
  return () => {
    personWorkListeners.delete(l);
  };
};
/** La fenêtre inscrite, ou `null`. */
export function usePersonWorkDialog(): ComponentType<PersonWorkProps> | null {
  return useSyncExternalStore(subscribePersonWork, () => personWorkDialog, () => personWorkDialog);
}
