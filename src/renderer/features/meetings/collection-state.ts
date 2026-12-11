/**
 * État de la collecte montré à la salle (mandat D-288 point 4, D-296 ; RD-4b partie V1, UC-30) : règle pure, sans
 * appel ni état. Seule la capture du micro **la plus récente** de la réunion compte : en cours, en pause ou interrompue ;
 * tout autre statut (terminée, abandonnée, non conservée, reprise) ou aucune capture : rien n'est montré.
 * Panne du micro (r1-panne, RD-4b) : un intervalle `panne` resté ouvert (`gaps`, `to: null`) sur cette capture en cours ou
 * en pause donne « interrompue », même si son statut est encore `active` (l'arrêt du périphérique est enregistré comme une
 * pause de cause `device`). Une capture ancienne sans relevé (`gaps` nul) suit son statut seul.
 * Trois phrases seulement : ni nom, ni heure, ni titre de réunion.
 */
import type { CaptureSummary } from '../../../core/contracts/api/recordings';

/** Valeur relayée à la fenêtre publique (`PublicState.collecte`, `src/main/public-screen.ts`). */
export type CollectionState = 'active' | 'suspendue' | 'interrompue';

export const COLLECTION_LABELS: Record<CollectionState, string> = {
  active: 'Enregistrement en cours',
  suspendue: 'Enregistrement suspendu',
  interrompue: 'Enregistrement interrompu',
};

const BY_STATUS: Partial<Record<CaptureSummary['status'], CollectionState>> = {
  active: 'active',
  paused: 'suspendue',
  interrupted: 'interrompue',
};

/** État de la collecte d'après les captures de la réunion ; `null` : rien à montrer. */
export function collectionState(captures: readonly Pick<CaptureSummary, 'status' | 'startedAt' | 'gaps'>[] | null | undefined): CollectionState | null {
  if (!captures || captures.length === 0) return null;
  // La plus récente par heure de début ; à égalité, la dernière de la liste (ordre du noyau : début, puis création).
  let latest = captures[0]!;
  for (const c of captures) if (c.startedAt >= latest.startedAt) latest = c;
  const shown = BY_STATUS[latest.status] ?? null;
  if (shown !== null && latest.gaps?.some((g) => g.kind === 'panne' && g.to === null)) return 'interrompue';
  return shown;
}

/**
 * Bandeau de la page publique : changement à appliquer, ou `null` quand l'état montré ne change pas (le texte n'est alors
 * pas réécrit : un lecteur d'écran n'annonce pas de nouveau la même phrase). Valeur inconnue : aucun bandeau.
 */
export function bannerChange(shown: CollectionState | null, next: unknown): { etat: CollectionState | null; text: string } | null {
  const etat = typeof next === 'string' && Object.hasOwn(COLLECTION_LABELS, next) ? (next as CollectionState) : null;
  if (etat === shown) return null;
  return { etat, text: etat ? COLLECTION_LABELS[etat] : '' };
}
