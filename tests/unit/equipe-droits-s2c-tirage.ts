/**
 * EQUIPE-DROITS, S2c — tirage, **depuis le code**, des écritures qu'un profil peut obtenir par la seule Modification
 * (règle commune, point 1). Aucune liste écrite à la main : le catalogue (`buildRules`), la place (`profilePlaceOf`) et le
 * droit exigé (`profileRightOf`) décident. Noyau pur : rien n'est branché.
 */
import { profilePlaceOf, profileRightOf, type ProfilePlace } from '../../src/core/access';
import { RULES } from './equipe-droits-s2b-monde';

/** Places où un profil obtient une écriture (les autres : lecture, hors rubriques, non classée). */
export const OPEN_PLACES: ReadonlySet<ProfilePlace['kind']> = new Set(['rubric', 'element', 'all-elements', 'own-time', 'people-list', 'workspace']);

/** Clé lisible d'une place : la rubrique pour une méthode de module, sinon le genre de place. */
export const placeKey = (p: ProfilePlace): string => (p.kind === 'rubric' ? `rubrique ${p.rubric}` : p.kind === 'outside' ? `hors rubriques (${p.reason})` : p.kind);

export interface OpenWrite {
  method: string;
  place: string;
}

/** Toutes les écritures du catalogue ouvertes par la Modification, triées par nom. */
export function editOpenedWrites(): OpenWrite[] {
  const out: OpenWrite[] = [];
  for (const rule of RULES.values()) {
    if (rule.nature !== 'write') continue;
    const place = profilePlaceOf(rule.method, rule);
    if (!OPEN_PLACES.has(place.kind)) continue;
    if (profileRightOf(rule.method) !== 'edit') continue;
    out.push({ method: rule.method, place: placeKey(place) });
  }
  return out.sort((a, b) => (a.method < b.method ? -1 : a.method > b.method ? 1 : 0));
}

export function countByPlace(writes: readonly OpenWrite[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const w of writes) counts[w.place] = (counts[w.place] ?? 0) + 1;
  return counts;
}

/** Les trois places relues par S2c-1 ; le reste revient à S2c-2. */
export const S2C1_PLACES: ReadonlySet<string> = new Set(['element', 'all-elements', 'rubrique pilotage']);
