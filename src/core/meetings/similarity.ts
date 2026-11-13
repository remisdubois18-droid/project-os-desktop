/**
 * Similarité de libellés pour signaler doublons et contradictions (UC-34).
 * Heuristique déterministe et explicable, sans IA : mots significatifs normalisés
 * (casse, accents, pluriels simples, mots vides) comparés par coefficient de Dice,
 * relevé quand un libellé est presque entièrement contenu dans l'autre.
 * Le résultat produit des ALERTES à arbitrer, jamais une décision automatique.
 */
import type { ProposalAlert } from '../contracts/api/meetings';
import type { Item, Proposal } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { findType, stateCategory } from '../domain/method-model';
import { foldText, plural } from '../domain/text';

/** Seuil à partir duquel deux libellés sont signalés comme semblables. */
export const SIMILARITY_THRESHOLD = 0.6;

const STOPWORDS = new Set([
  'le', 'la', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'et', 'ou', 'a', 'au', 'aux', 'en', 'pour', 'par', 'sur',
  'dans', 'avec', 'sans', 'que', 'qui', 'quoi', 'ce', 'cet', 'cette', 'ces', 'est', 'sont', 'se', 'sa', 'son', 'ses',
  'leur', 'leurs', 'ne', 'pas', 'plus', 'y', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles', 'notre', 'nos', 'votre',
  'vos', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'the', 'of', 'to', 'and',
]);

/** Forme historique (lettres a-z et chiffres seulement), figée par `tests/unit/text-normalisation.test.ts` : la comparaison des réunions utilise `comparisonTokens`. */
export function tokens(label: string): Set<string> {
  const words = foldText(label)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0 && !STOPWORDS.has(w))
    .map((w) => (w.length > 3 && /[sx]$/.test(w) ? w.slice(0, -1) : w));
  return new Set(words);
}

/**
 * Mots significatifs d'un libellé pour la comparaison des propositions : comme `tokens`, mais les lettres et chiffres de **toutes** les
 * écritures sont gardés (cyrillique, grec, arabe…), sans quoi tout libellé non latin devenait vide et ne levait jamais d'alerte (AUD-4-D3).
 */
export function comparisonTokens(label: string): Set<string> {
  const words = foldText(label.normalize('NFC'))
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter((w) => w.length > 0 && !STOPWORDS.has(w))
    .map((w) => (w.length > 3 && /[sx]$/.test(w) ? w.slice(0, -1) : w));
  return new Set(words);
}

/** Similarité entre 0 et 1. */
export function similarity(a: string, b: string): number {
  const ta = comparisonTokens(a);
  const tb = comparisonTokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  const dice = (2 * common) / (ta.size + tb.size);
  const smaller = Math.min(ta.size, tb.size);
  const containment = smaller >= 2 ? (common / smaller) * 0.9 : 0;
  return Math.round(Math.max(dice, containment) * 100) / 100;
}

/**
 * Libellés des alertes : toujours « possible ». Un rapprochement lexical ne prouve ni un doublon
 * ni une contradiction ; il signale un point que l'humain doit vérifier avant de valider.
 */
export const ALERT_LABELS = {
  duplicate_item: 'Doublon possible',
  duplicate_proposal: 'Doublon possible',
  already_decided: 'Contradiction possible',
} as const;

const percent = (score: number) => `${Math.round(score * 100)} %`;

export interface AlertInput {
  method: MethodDefinition;
  targetTypeKey: string;
  title: string;
  /** Objets non supprimés du projet. */
  items: Item[];
  /** Propositions en attente du projet. */
  pendingProposals: Proposal[];
  /** Proposition examinée (exclue des comparaisons). */
  selfProposalId?: string | undefined;
  threshold?: number;
}

/**
 * Alertes pour une proposition :
 * - `already_decided` : proposition de décision proche d'une décision déjà prise (catégorie « terminé ») ;
 * - `duplicate_item` : proche d'un objet ouvert du même type ;
 * - `duplicate_proposal` : proche d'une autre proposition en attente du même type.
 */
export function proposalAlerts(input: AlertInput): ProposalAlert[] {
  const threshold = input.threshold ?? SIMILARITY_THRESHOLD;
  const type = findType(input.method, input.targetTypeKey);
  const isDecision = !!type?.traits.includes('decision');
  const alerts: ProposalAlert[] = [];

  for (const item of input.items) {
    if (item.typeKey !== input.targetTypeKey || item.deletedAt) continue;
    const score = similarity(input.title, item.title);
    if (score < threshold) continue;
    const category = stateCategory(input.method, item.typeKey, item.state);
    if (category === 'cancelled') continue;
    if (category === 'done') {
      if (!isDecision) continue;
      alerts.push({
        kind: 'already_decided',
        message: `${ALERT_LABELS.already_decided} avec ${item.ref} « ${item.title} », décision déjà prise : intitulés proches (similarité ${percent(score)}). Rien n’est prouvé ; vérifiez avant de valider.`,
        targetId: item.id,
        targetRef: item.ref,
        targetTitle: item.title,
        score,
      });
    } else {
      alerts.push({
        kind: 'duplicate_item',
        message: `${ALERT_LABELS.duplicate_item} de ${item.ref} « ${item.title} », encore ouvert : intitulés proches (similarité ${percent(score)}). À vérifier avant de valider.`,
        targetId: item.id,
        targetRef: item.ref,
        targetTitle: item.title,
        score,
      });
    }
  }

  for (const p of input.pendingProposals) {
    if (p.id === input.selfProposalId || p.status !== 'pending' || p.targetTypeKey !== input.targetTypeKey) continue;
    // Seule une proposition de création peut faire doublon : une modification ou une transition porte le titre de
    // l'objet qu'elle vise (revue P3-6, P36-8).
    if (p.kind !== undefined && p.kind !== 'create') continue;
    const score = similarity(input.title, p.payload.title);
    if (score < threshold) continue;
    alerts.push({
      kind: 'duplicate_proposal',
      message: `${ALERT_LABELS.duplicate_proposal} avec une autre proposition en attente, « ${p.payload.title} » : intitulés proches (similarité ${percent(score)}). À vérifier avant de valider.`,
      targetId: p.id,
      targetRef: null,
      targetTitle: p.payload.title,
      score,
    });
  }

  const order = { already_decided: 0, duplicate_item: 1, duplicate_proposal: 2 } as const;
  return alerts.sort((a, b) => order[a.kind] - order[b.kind] || b.score - a.score);
}

/**
 * Fin du résumé « Proposition acceptée … » quand des alertes subsistaient à la décision : texte **unique**, produit par le module des
 * réunions et relu par l'historique (`access/service.ts`, `backup/audit.ts`) qui ramène le nombre aux alertes lisibles (V2-3).
 */
export function acceptedAlertsSuffix(n: number): string {
  return n > 0 ? ` malgré ${plural(n, 'alerte', 'alertes')} à vérifier` : '';
}

/** Résumé sans sa fin d'alertes écrite pour `n` alertes (ancien libellé « alerte(s) » compris, déjà inscrit à l'historique) ; `null` si la fin n'y est pas. */
export function withoutAcceptedAlertsSuffix(summary: string, n: number): string | null {
  const legacy = n > 0 ? ` malgré ${n} ${'alerte' + '(s)'} à vérifier` : ''; // ancien libellé, relu seulement (jamais produit)
  for (const suffix of [acceptedAlertsSuffix(n), legacy]) {
    if (suffix === '') return summary; // aucune alerte : rien à retirer
    if (summary.endsWith(suffix)) return summary.slice(0, -suffix.length);
  }
  return null;
}
