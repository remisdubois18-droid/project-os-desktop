/**
 * D-288, tranche b3-editeur (L2bis-B1) — ordre des diapositives d'une présentation modifiée dans Project OS : réordonner,
 * dupliquer, retirer. Logique pure (aucun paquet lu ici) : la demande est la **liste finale** des diapositives, chacune nommée par
 * sa partie (`ppt/slides/slide3.xml`) ; une partie absente est retirée, une partie répétée est dupliquée (la première occurrence
 * est l'original, les suivantes des copies placées à leur rang). L'application au paquet (relations, types, notes, médias
 * partagés) est faite par l'adaptateur PPTX (`backend/modules/documents/pptx.ts`, `restructureSlides`).
 *
 * Règle « sans perte ou verrouillé » (Doc-A, choix 10), pour la duplication : une diapositive se recopie si chacune de ses
 * relations est d'un type que Project OS sait recopier sans perte — disposition, notes de l'orateur (recopiées avec la
 * diapositive), image incorporée (partagée), lien hypertexte, lien vers une autre diapositive ; sinon elle est « verrouillée pour
 * la duplication » avec son motif (média lié, contrôle, graphique, SmartArt, objet incorporé, commentaires, partie inconnue). Le
 * réordonnancement et le retrait ne recopient rien : ils restent possibles pour toute diapositive.
 */

/** Relation d'une diapositive, telle que lue dans sa partie `_rels`. */
export interface SlideRelation {
  type: string;
  external: boolean;
}

/** Fin de l'URI du type de relation (`…/relationships/image` → `image`). */
const typeName = (type: string) => type.slice(type.lastIndexOf('/') + 1);

/** Types recopiés sans perte : la disposition et les images sont partagées, les notes sont recopiées avec la diapositive. */
const COPYABLE = new Set(['slideLayout', 'notesSlide', 'image', 'hyperlink', 'slide']);

export const COPY_LOCK_LINKED_MEDIA = 'média lié (fichier hors de la présentation)';
export const COPY_LOCK_MEDIA = 'vidéo ou son';
export const COPY_LOCK_CONTROL = 'contrôle (ActiveX)';
export const COPY_LOCK_CHART = 'graphique (partie propre à la diapositive)';
export const COPY_LOCK_DIAGRAM = 'SmartArt';
export const COPY_LOCK_OBJECT = 'objet incorporé';
export const COPY_LOCK_COMMENTS = 'commentaires de relecture';

/** Motif d'une relation que la duplication ne sait pas recopier sans perte ; `null` : recopiable. */
function relationLock(r: SlideRelation): string | null {
  const t = typeName(r.type);
  if (r.external && t !== 'hyperlink') return COPY_LOCK_LINKED_MEDIA;
  if (COPYABLE.has(t)) return null;
  if (t === 'video' || t === 'audio' || t === 'media') return COPY_LOCK_MEDIA;
  if (t === 'control' || t === 'activeXControl' || t === 'activeXControlBinary') return COPY_LOCK_CONTROL;
  if (t === 'chart' || t === 'chartUserShapes') return COPY_LOCK_CHART;
  if (t.startsWith('diagram')) return COPY_LOCK_DIAGRAM;
  if (t === 'oleObject' || t === 'package') return COPY_LOCK_OBJECT;
  if (t === 'comments') return COPY_LOCK_COMMENTS;
  return `partie inconnue (${t})`;
}

/** Motif du verrouillage de la duplication d'une diapositive (premier motif, motifs distincts réunis) ; `null` : recopiable. */
export function slideCopyLock(relations: readonly SlideRelation[]): string | null {
  const motifs = [...new Set(relations.map(relationLock).filter((m): m is string => m !== null))];
  return motifs.length === 0 ? null : motifs.join(', ');
}

/** Refus d'une demande d'ordre : rien n'est modifié. */
export class SlideOrderError extends Error {}

export interface SlideOrderPlan {
  /** Ordre final : partie d'origine et, pour une copie, son rang de copie (1, 2…) ; `copy: 0` pour l'original. */
  order: { part: string; copy: number }[];
  /** Parties retirées (absentes de la liste finale), dans l'ordre de départ. */
  removed: string[];
  /** Vrai si l'ordre final est l'ordre de départ, sans retrait ni copie. */
  unchanged: boolean;
}

/**
 * Contrôle une demande d'ordre contre les diapositives de la présentation (`current`, ordre de départ, avec leur motif de
 * verrouillage de duplication) : partie inconnue, présentation vidée, duplication d'une diapositive verrouillée ou nombre de
 * diapositives au-delà de `max` font refuser la demande entière (`SlideOrderError`).
 */
export function planSlideOrder(current: readonly { part: string; label: string; copyLock: string | null }[], order: readonly string[], max = 500): SlideOrderPlan {
  const known = new Map(current.map((s) => [s.part, s]));
  if (order.length === 0) throw new SlideOrderError('une présentation garde au moins une diapositive');
  if (order.length > max) throw new SlideOrderError(`une présentation compte au plus ${max} diapositives ici`);
  const seen = new Map<string, number>();
  const out: SlideOrderPlan['order'] = [];
  for (const part of order) {
    const s = known.get(part);
    if (!s) throw new SlideOrderError(`la partie ${part} n’est pas une diapositive de cette présentation`);
    const n = seen.get(part) ?? 0;
    if (n > 0 && s.copyLock !== null) throw new SlideOrderError(`la ${s.label} ne se duplique pas dans Project OS (${s.copyLock})`);
    seen.set(part, n + 1);
    out.push({ part, copy: n });
  }
  const removed = current.filter((s) => !seen.has(s.part)).map((s) => s.part);
  const unchanged = removed.length === 0 && out.length === current.length && out.every((o, i) => o.copy === 0 && o.part === current[i]!.part);
  return { order: out, removed, unchanged };
}
