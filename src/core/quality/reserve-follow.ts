/**
 * Réserves d'une décision « Validé avec réserves » suivies une à une (mandat D-288, tranche CH-RD ; décision D-293, Q27) — noyau
 * pur, sans base ni horloge.
 *
 * - `followTypes` : la méthode peut-elle suivre les réserves (type réserve avec un champ de description, type d'action affiché au
 *   tableau) ? Sinon, le motif, dit tel quel à l'écran.
 * - `reserveLines` : le texte libre des réserves découpé en lignes (puces et numéros retirés, doublons écartés, 20 au plus).
 * - `decisionOrigin` : phrase de provenance écrite dans la description de la réserve et de son action. Sa partie clé
 *   (`originKey` : nature, date et heure à la seconde, auteur) ne vient que des champs immuables de la décision ; le libellé du
 *   jalon, qui peut changer avec une version de la méthode, n'en fait pas partie.
 * - `followedFrom` : **la seule règle** qui retrouve les réserves suivies d'une décision (réserves non supprimées du type réserve
 *   dont la description contient la clé), employée par l'onglet des étapes, la clôture, la recette et la fenêtre.
 * - `reserveFollowDraft`, `actionFollowDraft` : brouillons `items.create`. Aucun état choisi (état initial, jamais « Bloquante »
 *   d'office), ni personne ni échéance.
 *
 * Aucun contrat ni migration : le lien décision → réserve est la phrase de provenance (choix de la coordination, à confirmer) ;
 * réserve ↔ action est le lien simple existant (`CHAIN_LINK_KIND`), posé par l'écran.
 */
import type { Item, MilestoneDecision } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { findType, roleValue } from '../domain/method-model';
import { boundedTitle, describeInto, type ItemDraft } from '../raid/treatments';
import { reserveStatus, type ReserveStatus } from './campaigns';
import { resolveQualityConfig } from './config';

/** Seule nature de décision dont les réserves se suivent une à une. */
export const FOLLOWED_KIND = 'approved_with_reserves';
/** Mots de cette nature, à l'écran et dans la phrase de provenance (l'historique des décisions les reprend). */
export const RESERVES_DECISION_LABEL = 'Validé avec réserves';
/** Nombre de lignes proposées au plus. */
export const MAX_RESERVE_LINES = 20;

export const NO_RESERVE_TYPE = 'La méthode de ce projet n’a pas de type de réserve suivie (Studio, « Recette et qualité ») : les réserves restent en texte.';
export const NO_DESCRIPTION_FIELD =
  'Le type « Réserve » n’a pas de champ de description : Project OS n’aurait pas où écrire de quelle décision vient la réserve.';
export const NO_ACTION_TYPE = 'La méthode n’a pas de type d’action affiché au tableau.';

export type FollowTypes = { ok: true; reserveType: ObjectTypeDef; actionTypes: ObjectTypeDef[] } | { ok: false; reason: string };

/** Champ de description utilisable : la règle de `describeInto` (rôle `description`, texte ou texte long, non calculé), sans seconde copie. */
const describable = (type: ObjectTypeDef | undefined): boolean => Object.keys(describeInto(type, ['x'])).length > 0;

/**
 * Éligibilité de la méthode : un type réserve (bloc « Recette et qualité » valide), avec un champ de description ; un type
 * d'action (trait `action`) présent dans une vue `kanban`, autre que le type réserve, dans l'ordre de la méthode. Le motif est
 * celui du premier élément manquant.
 */
export function followTypes(def: MethodDefinition): FollowTypes {
  const key = resolveQualityConfig(def).config?.reserves?.typeKey;
  const reserveType = key ? findType(def, key) : undefined;
  if (!reserveType) return { ok: false, reason: NO_RESERVE_TYPE };
  if (!describable(reserveType)) {
    const label = reserveType.label;
    return { ok: false, reason: label === 'Réserve' ? NO_DESCRIPTION_FIELD : NO_DESCRIPTION_FIELD.replace('« Réserve »', `« ${label} »`) };
  }
  const onBoard = new Set((def.views ?? []).filter((v) => v.kind === 'kanban').flatMap((v) => v.typeKeys));
  const actionTypes = def.objectTypes.filter((t) => t.key !== reserveType.key && t.traits.includes('action') && onBoard.has(t.key));
  if (actionTypes.length === 0) return { ok: false, reason: NO_ACTION_TYPE };
  return { ok: true, reserveType, actionTypes };
}

/** Puce ou numéro de tête : `–`, `—`, `•`, `·` ; `-`, `*`, `1.`, `1)`, `(1)`, `a)` suivis d'un espace (« -5 % » reste entier). */
const BULLET = /^\s*(?:[–—•·]+\s*|(?:[-*]+|\d{1,3}[.)]|\(\d{1,3}\)|\(?[a-zA-Z]\))(?:\s+|$))/;
const norm = (s: string) => s.toLocaleLowerCase('fr').replace(/\s+/g, ' ').trim();

/** Ligne nettoyée : puce ou numéro de tête, espaces et « ; » final retirés. */
function cleanLine(raw: string): string {
  return raw
    .replace(BULLET, '')
    .trim()
    .replace(/\s*;+\s*$/, '')
    .trim();
}

/**
 * Lignes d'un texte de réserves : découpé sur les sauts de ligne ; une seule ligne non vide qui contient « ; » est découpée sur
 * « ; ». Jamais sur la virgule ni le point. Lignes vides et doublons (sans tenir compte de la casse ni des espaces) écartés ;
 * `MAX_RESERVE_LINES` au plus, `dropped` dit combien sont laissées de côté. Le texte de chaque ligne est entier (le titre est
 * borné au brouillon).
 */
export function reserveLines(text: string): { lines: string[]; dropped: number } {
  let parts = text.replace(/\r\n?/g, '\n').split('\n');
  const filled = parts.filter((p) => p.trim() !== '');
  if (filled.length === 1 && filled[0]!.includes(';')) parts = filled[0]!.split(';');
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const p of parts) {
    const line = cleanLine(p);
    if (!line) continue;
    const k = norm(line);
    if (seen.has(k)) continue;
    seen.add(k);
    lines.push(line);
  }
  return { lines: lines.slice(0, MAX_RESERVE_LINES), dropped: Math.max(0, lines.length - MAX_RESERVE_LINES) };
}

const two = (n: number) => String(n).padStart(2, '0');

/**
 * Partie clé de la provenance : « décision « Validé avec réserves » du 08/12/2026 à 14:32:05 (Claire Martin) ». Date et heure
 * locales du poste, à la seconde (deux décisions de la même personne dans la même minute restent distinctes).
 */
export function originKey(decision: Pick<MilestoneDecision, 'decidedAt' | 'decidedBy'>): string {
  const d = new Date(decision.decidedAt);
  const date = `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
  const time = `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
  return `décision « ${RESERVES_DECISION_LABEL} » du ${date} à ${time} (${decision.decidedBy})`;
}

/** Phrase de provenance : la clé, puis le jalon pour la lecture (« point « Go MEP » de l’étape « Recette » »). */
export function decisionOrigin(decision: Pick<MilestoneDecision, 'decidedAt' | 'decidedBy'>, milestoneLabel: string): string {
  return `Réserve de la ${originKey(decision)}${milestoneLabel ? `, ${milestoneLabel}` : ''}.`;
}

/**
 * Jalon d'une décision, en mots (historique des décisions et provenance) : « point « X » de l’étape « Y » », « jalon « Y » »,
 * « clôture du projet ». Libellés de la méthode du projet (une version plus récente peut les avoir changés : la clé n'en dépend pas).
 */
export function decisionPlace(def: MethodDefinition, d: Pick<MilestoneDecision, 'phaseKey' | 'pointKey'>): string {
  if (d.phaseKey === null) return 'clôture du projet';
  const phase = (def.phases ?? []).find((p) => p.key === d.phaseKey)?.label ?? d.phaseKey;
  if (!d.pointKey) return `jalon « ${phase} »`;
  const point = (def.phases ?? []).flatMap((p) => p.points ?? []).find((x) => x.id === d.pointKey)?.label ?? 'point de validation';
  return `point « ${point} » de l’étape « ${phase} »`;
}

/** Réserve créée par la fenêtre : titre = la ligne (bornée) ; description = provenance, puis la ligne entière si elle est coupée. */
export function reserveFollowDraft(type: ObjectTypeDef, line: string, origin: string, source?: string | null): ItemDraft {
  const title = boundedTitle(line);
  return {
    typeKey: type.key,
    title,
    fields: describeInto(type, [origin, source && norm(source) !== norm(line) ? sourcePhrase(source) : '', title === line ? '' : line]),
  };
}

/**
 * Ligne de la décision reprise par une réserve dont la personne a modifié le texte dans la fenêtre : écrite dans sa description pour
 * que la ligne d'origine soit reconnue « déjà suivie ».
 */
export const sourcePhrase = (line: string): string => `Texte de la décision : « ${line} ».`;

/** Action qui lève la réserve `reserveRef` : « Lever la réserve : … » ; description = l'objet de l'action, puis la provenance. */
export function actionFollowDraft(type: ObjectTypeDef, reserveRef: string, line: string, origin: string): ItemDraft {
  return {
    typeKey: type.key,
    title: boundedTitle(`Lever la réserve : ${line}`),
    fields: describeInto(type, [`Action pour lever la réserve ${reserveRef} « ${line} ».`, origin]),
  };
}

export interface FollowedReserve {
  item: Item;
  status: ReserveStatus;
  /** Description lue (provenance comprise). */
  description: string;
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

/**
 * Réserves suivies d'une décision (règle unique) : éléments non supprimés du type réserve de la méthode (copie lue comprise),
 * dont la description contient la clé de provenance de la décision ; par référence.
 */
export function followedFrom(def: MethodDefinition, decision: Pick<MilestoneDecision, 'decidedAt' | 'decidedBy'>, items: readonly Item[]): FollowedReserve[] {
  const key = resolveQualityConfig(def).config?.reserves?.typeKey;
  const type = key ? findType(def, key) : undefined;
  if (!type) return [];
  const needle = originKey(decision);
  return items
    .filter((i) => i.typeKey === type.key && !i.deletedAt)
    .filter((i) => {
      const v = roleValue(type, 'description', i.fields);
      return typeof v === 'string' && v.includes(needle);
    })
    .sort((a, b) => REF_ORDER.compare(a.ref, b.ref))
    .map((item) => ({ item, status: reserveStatus(def, item), description: String(roleValue(type, 'description', item.fields)) }));
}

export interface FollowLine {
  text: string;
  /** Réserve déjà suivie pour cette ligne (même titre, ou ligne d'origine écrite dans sa description) : décochée, non modifiable. */
  followed: Item | null;
}

/** Lignes proposées pour une décision : `reserveLines`, chacune marquée si une réserve suivie porte déjà son titre. */
export function followLines(text: string, followed: readonly FollowedReserve[]): { lines: FollowLine[]; dropped: number } {
  const { lines, dropped } = reserveLines(text);
  return {
    lines: lines.map((t) => ({
      text: t,
      followed: followed.find((f) => norm(f.item.title) === norm(boundedTitle(t)) || f.description.includes(sourcePhrase(t)))?.item ?? null,
    })),
    dropped,
  };
}

/** Vrai si la décision porte des réserves dont au moins une ligne n'est pas encore suivie. */
export function hasUnfollowed(decision: Pick<MilestoneDecision, 'kind' | 'reserves'>, followed: readonly FollowedReserve[]): boolean {
  if (decision.kind !== FOLLOWED_KIND || !decision.reserves) return false;
  return followLines(decision.reserves, followed).lines.some((l) => !l.followed);
}

/**
 * Décision qu'on vient d'enregistrer : la plus récente (par `decidedAt`, puis par l'ordre rendu par le noyau, le plus récent
 * d'abord) qui correspond à l'étape, au point (absent : sortie de l'étape) et à la nature.
 */
export function latestDecision(
  decisions: readonly MilestoneDecision[],
  at: { phaseKey: string | null; pointKey?: string | null; kind?: MilestoneDecision['kind'] },
): MilestoneDecision | null {
  let best: MilestoneDecision | null = null;
  for (const d of decisions) {
    if (d.phaseKey !== at.phaseKey || (d.pointKey ?? null) !== (at.pointKey ?? null)) continue;
    if (at.kind && d.kind !== at.kind) continue;
    if (!best || d.decidedAt > best.decidedAt) best = d;
  }
  return best;
}
