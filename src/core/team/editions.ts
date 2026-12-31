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

/** Édition de cette version. 2 (D-1207, D-1208) : annuaire des fournisseurs donné par un administrateur, lignes du Journal jugées sur le geste qu'elles racontent.
 * 3 : une création se juge comme une première tant que l'équipe n'en a retenu aucune. 4 (D-1482, D-1483, D-1484) : les jours d'une personne écrits par elle ou un
 * administrateur, tout nom d'auteur contrôlé, jours d'un projet et demi-journées lisibles. */
export const RULES = { edition: 4 };

const STARTS: ReadonlyMap<number, string> = new Map([
  [2, '0ed17000-0000-4000-8000-000000000002'],
  [3, '0ed17000-0000-4000-8000-000000000003'],
  [4, '0ed17000-0000-4000-8000-000000000004'],
]);
const RESERVED: ReadonlySet<string> = new Set(STARTS.values());

export const startIdOf = (edition: number): string => STARTS.get(edition)!;
/** Ce « profil » est le départ d'une édition : aucun écran ne le montre. */
export const isRulesStart = (profileId: string): boolean => RESERVED.has(profileId);

/** Éditions de cette version ; la première n'a pas de départ. */
export const startedEditions = (): number[] => [...STARTS.keys()].filter((edition) => edition <= RULES.edition);
/** Départ de ces éditions. Une équipe neuve les a toutes : un ordinateur d'une version d'avant ne connaît que les siennes. */
export const rulesStart = (cut: TeamCut, editions: readonly number[] = startedEditions()): TeamAct[] =>
  editions.map((edition) => ({ kind: 'profile-set', profile: { id: startIdOf(edition), name: `Règles de l’équipe, édition ${edition}`, cells: {} }, cut }));

/**
 * Droit « Fournisseurs » d'une personne (D-1207) : un profil qui porte son identifiant de membre. Une version d'avant le montre comme un profil sans emploi,
 * et ne s'en sert pas.
 */
const SUPPLIERS: TeamProfileCells = { budget: 'edit' };
export const givesSuppliers = (cells: TeamProfileCells): boolean => cells.budget !== undefined;
export const suppliersAct = (member: { id: string; name: string }, given: boolean): TeamAct =>
  given ? { kind: 'profile-set', profile: { id: member.id, name: `Fournisseurs : ${member.name}`.slice(0, 200), cells: SUPPLIERS }, cut: {} } : { kind: 'profile-remove', profileId: member.id, cut: {} };
