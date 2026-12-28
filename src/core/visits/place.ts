/**
 * Endroit d'une réserve sur son plan (D-792). Il est écrit en toutes lettres dans un champ texte : « Page 2, 45,2 % depuis la gauche, 30,1 %
 * depuis le haut (DOC-4, version 3) ». La phrase se lit dans une fiche, un tableau ou un fichier, et l'écran y retrouve le repère. Une phrase
 * écrite autrement par une personne reste telle quelle : elle ne donne simplement pas de repère.
 */
import { COMMENT_PLACE_SCALE } from '../domain/card-notes';

export interface PlanSpot {
  /** Référence du document où le repère a été posé : sur un autre plan, il ne vaut rien. */
  plan: string;
  page: number;
  /** Dix-millièmes de la page, comme les commentaires posés sur un document. */
  x: number;
  y: number;
  /** Version du document sur laquelle le repère a été posé. */
  version: number;
}

const PAGE_MAX = 99_999;
/** Un dixième de pour cent : assez fin pour un plan, et lisible. */
const STEP = COMMENT_PLACE_SCALE / 1000;
const words = (n: number): string => String(Math.round(n / STEP) / 10).replace('.', ',');

export const planSpotText = (s: PlanSpot): string => `Page ${s.page}, ${words(s.x)} % depuis la gauche, ${words(s.y)} % depuis le haut (${s.plan}, version ${s.version})`;

const SPOT = /^Page (\d{1,5}), (\d{1,3}(?:,\d)?) % depuis la gauche, (\d{1,3}(?:,\d)?) % depuis le haut \(([^\s,()]{1,60}), version (\d{1,6})\)$/;

export function readPlanSpot(value: unknown): PlanSpot | null {
  const m = typeof value === 'string' ? SPOT.exec(value.replace(/[\u00a0\u202f]/g, ' ').trim()) : null;
  if (!m) return null;
  const share = (v: string) => Math.round((Number(v.replace(',', '.')) * COMMENT_PLACE_SCALE) / 100);
  const spot = { plan: m[4]!, page: Number(m[1]), x: share(m[2]!), y: share(m[3]!), version: Number(m[5]) };
  return spot.page >= 1 && spot.page <= PAGE_MAX && spot.version >= 1 && spot.x <= COMMENT_PLACE_SCALE && spot.y <= COMMENT_PLACE_SCALE ? spot : null;
}
