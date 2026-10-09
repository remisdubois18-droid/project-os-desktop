/**
 * Fusion à trois points du brouillon partagé d'un compte rendu (R-48, lot L4.6 ; arbitrage
 * `REP-20261009-0910-K-L46.md`) — fonction **pure et déterministe**, appelée seulement au poste qui
 * enregistre, jamais au rejeu (le texte fusionné voyage dans les paramètres de l'opération).
 *
 * La fusion se fait **par section** (clé stable), sur le corps éditable seul : clés, genres et titres
 * ne sont jamais fusionnés (ils viennent du brouillon courant). Pour chaque section :
 * - un seul côté a changé → son texte ;
 * - les deux côtés ont changé sans se recouvrir → fusion `node-diff3` ligne à ligne ;
 * - les deux côtés ont changé la même portion → conflit (rechargement, jamais d'écrasement silencieux).
 * Une section absente de la base ou du côté « mien » est un changement de structure (régénération) :
 * conflit sur cette clé.
 */
import { merge as merge3 } from 'node-diff3';

/** Corps d'une section de brouillon à fusionner : clé stable + texte éditable. */
export interface MinutesMergeSection {
  key: string;
  body: string;
}

/** Conflit de fusion : la même section a été modifiée des deux côtés sur des portions recouvertes. */
export interface MinutesMergeConflict {
  /** Clé de la section en conflit. */
  section: string;
  /** Texte du côté « mien » (l'édition enregistrée). */
  mine: string;
  /** Texte du côté « leur » (le brouillon courant). */
  theirs: string;
}

/**
 * Résultat de `mergeMinutesSections` (forme de l'arbitrage MA48-9) : `{ text }` — les sections
 * fusionnées dans l'ordre du brouillon courant — ou `{ conflict }` — la première section en conflit.
 */
export type MinutesMergeResult = { text: MinutesMergeSection[] } | { conflict: MinutesMergeConflict };

/**
 * Fusionne trois versions d'un même brouillon, section par section. `base` est le texte mémorisé à la
 * révision lue par le poste qui enregistre ; `mine` ses sections complètes (corps proposés, corps de la
 * base pour les clés non envoyées) ; `theirs` le brouillon courant. L'ordre et les clés de `theirs`
 * fixent la structure du résultat ; `base` et `mine` doivent couvrir chaque clé de `theirs` (sinon la
 * section a bougé de structure : conflit). Les trois listes peuvent être dans n'importe quel ordre :
 * le repérage se fait par clé, jamais par position.
 */
export function mergeMinutesSections(
  base: readonly MinutesMergeSection[],
  mine: readonly MinutesMergeSection[],
  theirs: readonly MinutesMergeSection[],
): MinutesMergeResult {
  const baseByKey = new Map(base.map((s) => [s.key, s.body]));
  const mineByKey = new Map(mine.map((s) => [s.key, s.body]));
  const text: MinutesMergeSection[] = [];
  for (const t of theirs) {
    const b = baseByKey.get(t.key);
    const m = mineByKey.get(t.key);
    if (b === undefined || m === undefined) {
      // Structure modifiée d'un côté (régénération) : jamais de choix silencieux.
      return { conflict: { section: t.key, mine: m ?? '', theirs: t.body } };
    }
    if (m === t.body || m === b) {
      // « mien » identique à « leur », ou « mien » inchangé depuis la base : « leur » fait foi.
      text.push({ key: t.key, body: t.body });
      continue;
    }
    if (t.body === b) {
      // « leur » inchangé depuis la base : « mien » fait foi.
      text.push({ key: t.key, body: m });
      continue;
    }
    const r = merge3(m.split('\n'), b.split('\n'), t.body.split('\n'), { excludeFalseConflicts: true });
    if (r.conflict) return { conflict: { section: t.key, mine: m, theirs: t.body } };
    text.push({ key: t.key, body: r.result.join('\n') });
  }
  return { text };
}
