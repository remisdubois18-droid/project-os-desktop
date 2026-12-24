/**
 * Score pondéré — aide pure et **générique** (lignes × critères), titulaire unique dans le produit (BAO-17, décision de
 * la coordination D-259 ; BAO-22 l'importe pour sa matrice de décision). Aucune notion de portefeuille ni de projet ici.
 *
 * Un score est une **aide**, jamais une décision : cette fonction ne fait que calculer.
 *
 * Formule (UC-21, reproductible : même entrée → même résultat) :
 * - valeur d'une note = (note − min) / (max − min) ; critère « plus haut = moins bien » (`higher_worse`) : 1 − valeur ;
 * - score = Σ poids × valeur / Σ poids × 100 (pour cent du score maximal) ; part d'un critère = poids × valeur / Σ poids × 100.
 * Tout ce qui pourrait être un choix est un **paramètre** (`WeightedScoreOptions`), jamais codé en dur : bornes des notes
 * et des poids, traitement d'une note manquante (`incomplete` : ni score ni rang — jamais 0 ; `ignore` : score sur les
 * seuls critères notés), égalités (`competition` : 1, 2, 2, 4 ; `dense` : 1, 2, 2, 3 ; tolérance `epsilon`).
 * Tolérance des égalités (`epsilon`) : elle **s'enchaîne d'une ligne à la suivante** dans l'ordre du classement. Chaque score
 * est comparé au précédent, pas au premier du groupe : A, B, C à 0,8 point d'écart chacun avec `epsilon` = 1 partagent le même
 * rang, bien que A et C diffèrent de 1,6 point. Choisir `epsilon` très petit (arrondi de calcul) plutôt qu'un seuil d'écart.
 * Une note ou un poids hors bornes, des bornes vides ou inversées : refus (`RangeError`), jamais une valeur inventée.
 */

export type WeightedDirection = 'higher_better' | 'higher_worse';

export interface WeightedCriterion {
  key: string;
  weight: number;
  direction: WeightedDirection;
}

export interface WeightedRow {
  key: string;
  /** Note par clé de critère ; absente ou `null` : non notée. */
  scores: Readonly<Record<string, number | null | undefined>>;
  /** Critères qui ne comptent pas pour cette ligne. */
  without?: ReadonlySet<string> | undefined;
}

export interface WeightedBounds {
  min: number;
  max: number;
}

export interface WeightedScoreOptions {
  scoreBounds: WeightedBounds;
  weightBounds: WeightedBounds;
  /** Note manquante sur un critère : `incomplete` (ni score ni rang) ou `ignore` (score sur les critères notés). */
  missing: 'incomplete' | 'ignore';
  /** Égalités : rang de compétition (1, 2, 2, 4) ou dense (1, 2, 2, 3) ; deux scores à moins de `epsilon` sont égaux. */
  ties: { mode: 'competition' | 'dense'; epsilon: number };
}

export interface WeightedDetail {
  criterion: string;
  score: number | null;
  weight: number;
  /** Valeur ramenée entre 0 et 1, sens compris ; null si non notée. */
  value: number | null;
  /** Part du score (pour cent du maximum) ; null si non notée ou si la ligne n'a pas de score. */
  contribution: number | null;
}

export type WeightedStatus = 'complete' | 'incomplete' | 'no_criteria' | 'no_weight';

export interface WeightedRowResult {
  key: string;
  /** `complete` : toutes les notes ; `incomplete` : au moins une manque ; `no_criteria` : aucun critère ; `no_weight` : poids nuls. */
  status: WeightedStatus;
  /** Score en pour cent du maximum (0 à 100) ; null si aucun score (incomplet, sans critère, sans poids). */
  score: number | null;
  rated: number;
  total: number;
  detail: WeightedDetail[];
  /** Rang proposé (1 = meilleur) ; null sans score. */
  rank: number | null;
  /** Rang partagé avec au moins une autre ligne (« ex aequo »). */
  tied: boolean;
}

export interface WeightedScoreResult {
  /** Une entrée par ligne, dans l'ordre d'entrée. */
  rows: WeightedRowResult[];
  /** Clés des lignes classées, du meilleur au moins bon ; égalités dans l'ordre d'entrée ; lignes sans score exclues. */
  ranking: string[];
}

function checkBounds(b: WeightedBounds, what: string): void {
  if (!Number.isFinite(b.min) || !Number.isFinite(b.max) || b.min >= b.max) throw new RangeError(`Bornes ${what} invalides : le minimum doit être inférieur au maximum.`);
}

function inside(v: number, b: WeightedBounds): boolean {
  return Number.isFinite(v) && v >= b.min && v <= b.max;
}

export function weightedScores(input: { criteria: readonly WeightedCriterion[]; rows: readonly WeightedRow[] }, options: WeightedScoreOptions): WeightedScoreResult {
  const { scoreBounds: sb, weightBounds: wb } = options;
  checkBounds(sb, 'des notes');
  checkBounds(wb, 'des poids');
  if (!Number.isFinite(options.ties.epsilon) || options.ties.epsilon < 0) throw new RangeError('Tolérance des égalités invalide.');
  for (const c of input.criteria) if (!inside(c.weight, wb)) throw new RangeError(`Poids hors bornes pour « ${c.key} » : ${c.weight} (attendu de ${wb.min} à ${wb.max}).`);
  const span = sb.max - sb.min;

  const rows: WeightedRowResult[] = input.rows.map((row) => {
    const criteria = row.without ? input.criteria.filter((c) => !row.without!.has(c.key)) : input.criteria;
    const total = criteria.length;
    let rated = 0;
    let weightSum = 0;
    let weighted = 0;
    const partial = criteria.map((c) => {
      const raw = row.scores[c.key];
      if (raw === null || raw === undefined) return { criterion: c.key, score: null, weight: c.weight, value: null };
      if (!inside(raw, sb)) throw new RangeError(`Note hors bornes pour « ${row.key} » / « ${c.key} » : ${raw} (attendu de ${sb.min} à ${sb.max}).`);
      const base = (raw - sb.min) / span;
      const value = c.direction === 'higher_worse' ? 1 - base : base;
      rated += 1;
      weightSum += c.weight;
      weighted += c.weight * value;
      return { criterion: c.key, score: raw, weight: c.weight, value };
    });
    let status: WeightedStatus = total === 0 ? 'no_criteria' : rated < total ? 'incomplete' : 'complete';
    const scorable = total > 0 && rated > 0 && (rated === total || options.missing === 'ignore');
    if (scorable && weightSum === 0) status = 'no_weight';
    const score = scorable && weightSum > 0 ? (weighted / weightSum) * 100 : null;
    const detail: WeightedDetail[] = partial.map((d) => ({ ...d, contribution: score !== null && d.value !== null ? ((d.weight * d.value) / weightSum) * 100 : null }));
    return { key: row.key, status, score, rated, total, detail, rank: null, tied: false };
  });

  // Classement : score décroissant, ordre d'entrée pour départager l'affichage des égalités (tri stable).
  const order = rows.map((r, i) => ({ r, i })).filter((x) => x.r.score !== null);
  order.sort((a, b) => b.r.score! - a.r.score! || a.i - b.i);
  const same = (a: number, b: number) => Math.abs(a - b) <= options.ties.epsilon;
  let rank = 0;
  let distinct = 0;
  for (let k = 0; k < order.length; k++) {
    const cur = order[k]!.r;
    const prev = k > 0 ? order[k - 1]!.r : null;
    if (prev && same(prev.score!, cur.score!)) {
      cur.rank = prev.rank;
    } else {
      distinct += 1;
      rank = options.ties.mode === 'dense' ? distinct : k + 1;
      cur.rank = rank;
    }
  }
  for (const x of order) x.r.tied = order.some((y) => y.r !== x.r && y.r.rank === x.r.rank);
  return { rows, ranking: order.map((x) => x.r.key) };
}
