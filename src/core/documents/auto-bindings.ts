/**
 * Règles pures de reprise et de liaison des correspondances d'un modèle (UC-24, B2). Une seule règle de reprise
 * (`keptBindings`), appelée par le service (copie d'un modèle, nouvelle version ; lecture : génération, aperçu, reprise, écarts) et par l'écran (correction d'un brouillon).
 */
import type { Binding } from '../contracts/api/documents';
// Forme de comparaison de tout le noyau (`normalizeLabel`) : jamais une seconde règle.
import { normalizeLabel, plural, stripAccents } from '../domain/text';
import { isListColumnSource, isRedactionSource } from './sources';

/** Emplacement détecté dans un fichier : nom et nature (valeur simple ou liste). */
export interface SlotShape {
  slot: string;
  kind: string;
}

/** Correspondances reprises pour les emplacements conservés : même nom, même nature. Les autres sont écartées. */
export function keptBindings(previous: readonly Binding[], slots: readonly SlotShape[]): Binding[] {
  return previous.filter((b) => slots.some((s) => s.slot === b.slot && s.kind === b.kind));
}

/* ------------------------------------------------------------------ Liaison par le nom (UC-24) */

export interface AutoBindResult {
  /** Correspondances proposées : les existantes (inchangées) puis les nouvelles. */
  bindings: Binding[];
  linked: { slot: string; source: string; label: string }[];
  /** Plusieurs données portent ce nom : jamais départagées ; les choix sont dits. */
  ambiguous: { slot: string; choices: string[] }[];
  /** Nom que la normalisation abîme ou vide : jamais relié automatiquement. */
  notComparable: string[];
  /** Valeurs simples sans donnée de même nom : à relier à la main. */
  remaining: string[];
  /** Déjà reliées : jamais écrasées. */
  already: string[];
  /** Listes : jamais reliées automatiquement. */
  lists: string[];
}

interface ScalarSource {
  source: string;
  label: string;
  group?: string;
}

/**
 * Un nom est comparable quand sa forme normalisée n'est pas vide et qu'aucune de ses lettres n'a été perdue : `normalizeLabel`
 * ne garde que `a-z` et `0-9` (`идентификатор`, `日本語` donnent une clé vide ; `straße` donne « stra e » ; `øre` donne « re »).
 */
export function comparable(name: string): string | null {
  const folded = stripAccents(name).replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').toLowerCase();
  // Une lettre ou un chiffre que la normalisation perdrait (autre alphabet, ß, ø, ł…) : nom non comparable. La ponctuation, elle, est réduite.
  if (/(?![a-z0-9])[\p{L}\p{N}]/u.test(folded)) return null;
  const norm = normalizeLabel(name);
  return norm === '' ? null : norm;
}

/**
 * Noms sous lesquels une donnée se reconnaît : la clé de son champ ou attribut, et son libellé après « — ». La source « à
 * rédiger dans le document » (Doc-B3) n'en a aucun : elle n'est jamais reliée par le nom, seulement choisie.
 */
function namesOf(source: ScalarSource): string[] {
  if (isRedactionSource(source.source) || isListColumnSource(source.source)) return [];
  const key = source.source.split('.').at(-1) ?? '';
  const part = source.label.includes(' — ') ? source.label.slice(source.label.lastIndexOf(' — ') + 3) : source.label;
  return [key, part].map(comparable).filter((n): n is string => n !== null);
}

/**
 * Relie les valeurs simples de même nom : exactement une donnée qui correspond → reliée ; aucune → laissée ; plusieurs →
 * laissée et dite. Un choix déjà fait n'est jamais écrasé ; les listes sont ignorées. Fonction pure : le résultat est une
 * proposition affichée, rien n'est enregistré ici.
 */
export function autoBind(slots: readonly { slot: string; kind: string }[], existing: readonly Binding[], scalars: readonly ScalarSource[]): AutoBindResult {
  const result: AutoBindResult = { bindings: [...existing], linked: [], ambiguous: [], notComparable: [], remaining: [], already: [], lists: [] };
  const candidates = scalars.map((s) => ({ s, names: namesOf(s) }));
  for (const slot of slots) {
    if (slot.kind === 'list') {
      result.lists.push(slot.slot);
      continue;
    }
    if (existing.some((b) => b.slot === slot.slot)) {
      result.already.push(slot.slot);
      continue;
    }
    const norm = comparable(slot.slot);
    if (norm === null) {
      result.notComparable.push(slot.slot);
      continue;
    }
    const found = candidates.filter((c) => c.names.includes(norm)).map((c) => c.s);
    if (found.length === 1) {
      const only = found[0]!;
      result.bindings.push({ slot: slot.slot, kind: 'scalar', source: only.source, label: only.label } as Binding);
      result.linked.push({ slot: slot.slot, source: only.source, label: only.label });
    } else if (found.length > 1) result.ambiguous.push({ slot: slot.slot, choices: found.map((f) => f.label) });
    else result.remaining.push(slot.slot);
  }
  return result;
}

/** Phrase de résumé de la proposition, en mots simples. */
export function autoBindSummary(r: AutoBindResult): string {
  const parts: string[] = [r.linked.length ? `${plural(r.linked.length, 'champ relié', 'champs reliés')}.` : 'Aucun champ n’a pu être relié.'];
  if (r.ambiguous.length) parts.push(`Plusieurs données portent ce nom, choisissez vous-même : ${r.ambiguous.map((a) => `${a.slot} (${a.choices.join(' ; ')})`).join(', ')}.`);
  if (r.notComparable.length) parts.push(`Ces champs ne peuvent pas être reliés automatiquement : ${r.notComparable.join(', ')}.`);
  if (r.remaining.length) parts.push(`À relier vous-même : ${r.remaining.join(', ')}.`);
  if (r.already.length) parts.push(`${plural(r.already.length, 'champ déjà relié, inchangé', 'champs déjà reliés, inchangés')}.`);
  if (r.lists.length) parts.push('Les listes se relient à la main.');
  return parts.join(' ');
}
