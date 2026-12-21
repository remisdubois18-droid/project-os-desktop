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
import { EMPTY_SECTION, SURVEYS_SECTION_KEY as SURVEYS_KEY } from './minutes';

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

/* ------------------------------------------------------------------ Régénération (mandat D-288, r1-regen, RD-3g) */

/** Section en conflit à la régénération : `theirs` vaut `null` quand la nouvelle génération ne la produit plus (« Garder / Retirer »). */
export interface MinutesRegenerationConflict {
  key: string;
  /** Brouillon courant (corrections enregistrées). */
  mine: string;
  /** Nouvelle génération ; `null` : section absente de la nouvelle génération. */
  theirs: string | null;
  /** Texte de la génération précédente ; `''` : section absente de cette génération. */
  base: string;
}

/** Résultat de `mergeRegeneratedSections` : toutes les sections, et tous les conflits. */
export interface MinutesRegenerationMerge<T extends MinutesMergeSection> {
  /**
   * Sections dans l'ordre de « leur », puis les sections gardées (ordre de « mien »). Une section en conflit y figure à sa
   * place avec le texte de « mien » : **rien ne s'écrit tant que `conflicts` n'est pas vide** (la personne tranche).
   */
  sections: T[];
  conflicts: MinutesRegenerationConflict[];
}

/**
 * Fusion de **régénération** du brouillon (RD-3g), fonction pure et déterministe. Par section (clé) : `base` = texte de la
 * dernière génération, `mine` = brouillon courant, `theirs` = nouvelle génération.
 * - section qui a une base : règle de `mergeMinutesSections` (MA48-9), appelée telle quelle — mien = base → leur ; leur = base →
 *   mien ; mien = leur → ce texte ; changements sans recouvrement → fusion `node-diff3` ; recouvrement → conflit ;
 * - section corrigée sans base : mien = leur → ce texte, sinon conflit ;
 * - section nouvelle dans leur → ajoutée ;
 * - section absente de leur : mien = base → retirée ; mien corrigé → conflit « Garder / Retirer ».
 * Toutes les sections et tous les conflits sont rendus. Ordre et titres : ceux de « leur », puis les sections gardées.
 * `_sondages` n'entre pas dans la fusion. `mergeMinutesSections` (MA48-9) reste la règle de l'enregistrement.
 */
/** Vrai si le texte ne porte que des sous-titres de points (« 1. Budget ») : aucune note, aucune ligne de suite (NOV-07). */
export function onlyAgendaTitles(body: string): boolean {
  const lines = body.split('\n').filter((l) => l.trim() !== '');
  return lines.length > 0 && lines.every((l) => /^\d+\. \S/u.test(l));
}

export function mergeRegeneratedSections<T extends MinutesMergeSection>(
  base: readonly MinutesMergeSection[],
  mine: readonly T[],
  theirs: readonly T[],
): MinutesRegenerationMerge<T> {
  const baseByKey = new Map(base.filter((s) => s.key !== SURVEYS_KEY).map((s) => [s.key, s.body]));
  const mineByKey = new Map(mine.filter((s) => s.key !== SURVEYS_KEY).map((s) => [s.key, s]));
  const theirsKeys = new Set(theirs.map((s) => s.key));
  const sections: T[] = [];
  const conflicts: MinutesRegenerationConflict[] = [];
  for (const t of theirs) {
    if (t.key === SURVEYS_KEY) continue;
    const m = mineByKey.get(t.key);
    if (m === undefined) {
      // Section nouvelle (ou absente du brouillon) : ajoutée.
      sections.push({ ...t });
      continue;
    }
    const b = baseByKey.get(t.key);
    if (b === undefined) {
      // Seule règle propre à la régénération : section corrigée absente de la génération d'alors (sans base).
      if (m.body === t.body) {
        sections.push({ ...t });
        continue;
      }
    } else if (b === EMPTY_SECTION && m.body !== b && onlyAgendaTitles(t.body)) {
      // Audit du 21/12/2026 (NOV-07) : la génération reprend désormais les points de l'ordre du jour sans note. Un brouillon
      // d'avant, rempli par la personne sur « Aucun élément. », ne gagnerait que ces sous-titres : son texte est gardé, sans conflit.
      sections.push({ ...t, body: m.body });
      continue;
    } else {
      // Règle de fusion du brouillon (MA48-9, CH-12) : réutilisée telle quelle, section par section.
      const r = mergeMinutesSections([{ key: t.key, body: b }], [{ key: t.key, body: m.body }], [{ key: t.key, body: t.body }]);
      if ('text' in r) {
        sections.push({ ...t, body: r.text[0]!.body });
        continue;
      }
    }
    conflicts.push({ key: t.key, mine: m.body, theirs: t.body, base: b ?? '' });
    sections.push({ ...t, body: m.body });
  }
  for (const m of mine) {
    if (m.key === SURVEYS_KEY || theirsKeys.has(m.key)) continue;
    const b = baseByKey.get(m.key);
    if (m.body === b) continue; // non corrigée : retirée
    conflicts.push({ key: m.key, mine: m.body, theirs: null, base: b ?? '' });
    sections.push({ ...m });
  }
  return { sections, conflicts };
}
