/**
 * Éditions des règles de l'équipe (D-1206). Quand une règle devient plus stricte, elle ne vaut que pour la suite : un administrateur signe son départ, qui
 * dit jusqu'où chaque ordinateur avait écrit. Ce qui précède garde la règle d'alors, et tous les ordinateurs, même entrés plus tard, jugent pareil.
 *
 * Le départ est un acte que les versions d'avant savent lire : un profil sans aucun droit, sous un identifiant réservé. L'ordinateur d'un administrateur le
 * signe de lui-même.
 *
 * Durcir une règle : monter `RULES`, réserver un identifiant dans `STARTS`, et laisser l'ancienne règle à `author.edition` plus petit.
 */
import type { TeamAct, TeamCut } from '../contracts/team';
import type { TeamProfileCells } from './profiles';

/** Édition de cette version. 2 (D-1207, D-1208) : annuaire des fournisseurs donné par un administrateur, lignes du Journal jugées sur le geste qu'elles racontent. */
export const RULES = { edition: 2 };

const STARTS: ReadonlyMap<number, string> = new Map([[2, '0ed17000-0000-4000-8000-000000000002']]);
const RESERVED: ReadonlySet<string> = new Set(STARTS.values());

export const startIdOf = (edition: number): string => STARTS.get(edition)!;
/** Ce « profil » est le départ d'une édition : aucun écran ne le montre. */
export const isRulesStart = (profileId: string): boolean => RESERVED.has(profileId);

/** Départ des règles de cette version ; vide : la première édition n'en a pas. */
export const rulesStart = (cut: TeamCut): TeamAct[] => (STARTS.has(RULES.edition) ? [{ kind: 'profile-set', profile: { id: startIdOf(RULES.edition), name: `Règles de l’équipe, édition ${RULES.edition}`, cells: {} }, cut }] : []);

/**
 * Droit « Fournisseurs » d'une personne (D-1207) : un profil qui porte son identifiant de membre. Une version d'avant le montre comme un profil sans emploi,
 * et ne s'en sert pas.
 */
const SUPPLIERS: TeamProfileCells = { budget: 'edit' };
export const givesSuppliers = (cells: TeamProfileCells): boolean => cells.budget !== undefined;
export const suppliersAct = (member: { id: string; name: string }, given: boolean): TeamAct =>
  given ? { kind: 'profile-set', profile: { id: member.id, name: `Fournisseurs : ${member.name}`.slice(0, 200), cells: SUPPLIERS }, cut: {} } : { kind: 'profile-remove', profileId: member.id, cut: {} };
