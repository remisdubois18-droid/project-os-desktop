/**
 * Personnes proposées dans les champs « personne » (tranche PIL-P, décision REV-PI-3 : liste des comptes de l'équipe + saisie
 * libre). En équipe : comptes actifs lus par `access.status.selectableAccounts` (capacité `always`, aucune trace) ; en mode
 * individuel : le nom du profil. La valeur enregistrée reste le nom (champ `person` en texte, `core/contracts/method.ts`) :
 * choisir dans la liste garantit le nom exact du compte, une saisie libre reste permise (prestataire sans compte).
 *
 * Le contexte est posé par le cadre de l'espace (`WorkspaceLayout`) autour des écrans des projets, de « Mon travail » et des
 * réunions seulement ; le Studio ne le reçoit pas : aucun nom de compte réel n'entre dans une définition de méthode
 * (D-PIL-13). Sans contexte, un champ « personne » reste une simple saisie de texte.
 */
import { createContext, useContext } from 'react';
import type { AccessStatus } from '../../core/contracts/api/access';
import { normalizeLabel } from '../../core/domain/text';

/** Personne proposée : nom à enregistrer, compte de l'équipe (`null` hors équipe). */
export interface PersonChoice {
  name: string;
  accountId: string | null;
}

export const PeopleContext = createContext<readonly PersonChoice[] | null>(null);

/** Personnes proposées à l'écran courant ; `null` hors du contexte (Studio, écran non prévu). */
export function usePeople(): readonly PersonChoice[] | null {
  return useContext(PeopleContext);
}

/**
 * Liste proposée : comptes actifs de l'équipe, triés par nom, ou le nom du profil hors équipe. `null` tant que l'état des
 * comptes n'est pas lu (rien n'est proposé plutôt qu'une liste fausse).
 */
export function peopleFrom(
  access: Pick<AccessStatus, 'team' | 'selectableAccounts'> | null | undefined,
  profileName: string | null | undefined,
): readonly PersonChoice[] | null {
  if (!access) return null;
  if (access.team) {
    return access.selectableAccounts
      .filter((a) => a.name.trim() !== '')
      .map((a) => ({ name: a.name, accountId: a.id }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }
  const name = profileName?.trim();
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
 * ponctuation ou les espaces (`normalizeLabel`, règle commune CH-12) ; `null` si la saisie est vide, déjà exacte, ou
 * proche de plusieurs noms. Rien n'est corrigé sans clic.
 */
export function closeChoice(value: string, choices: readonly PersonChoice[]): PersonChoice | null {
  const v = value.trim();
  if (!v || choices.some((c) => c.name === v)) return null;
  const folded = normalizeLabel(v);
  if (!folded) return null;
  const near = choices.filter((c) => normalizeLabel(c.name) === folded);
  return near.length === 1 ? near[0]! : null;
}
