/**
 * Règles communes aux modèles des schémas (carte d'idées, procédure) et du tableau blanc : bornes, couleurs, motifs
 * d'identifiants, aides `zod` et refus. Fichier **interne** de la zone SCHEMAS (créé par passage, TABLEAU-BLANC TB-3,
 * demande TB-D8) : `index.ts` ne le réexporte pas ; `model.ts` réexporte par leur nom `DIAGRAM_LIMITS`, `DIAGRAM_COLORS`
 * (et `DiagramColor`) et `DIAGRAM_ID_PATTERN`, seuls noms publics.
 *
 * Il n'importe aucun autre module du dossier : `model.ts` (qui importe `whiteboard-model.ts`) et `whiteboard-model.ts`
 * s'en servent tous deux sans cycle de chargement (essai `tableau-blanc-3-chargement`).
 *
 * Fonctions pures : aucune entrée-sortie, aucun accès au poste.
 */
import { z } from 'zod';
import { PosError } from '../contracts/errors';

/**
 * Bornes (choix réversibles) : nœuds, liens et longueur des libellés alignés sur l'écrivain `.vsdx` (`VSDX_LIMITS`) ;
 * taille du fichier : 4 Mio (un schéma de 2 000 nœuds aux libellés ordinaires pèse moins de 1 Mio).
 */
export const DIAGRAM_LIMITS = {
  maxBytes: 4 * 1024 * 1024,
  nodes: 2_000,
  edges: 10_000,
  lanes: 50,
  labelChars: 300,
  /** Abscisse et ordonnée d'un nœud : dans [-coord ; coord]. */
  coord: 100_000,
  /** Largeur et hauteur d'un nœud : dans [minSize ; maxSize] (plus strict que la borne des positions). */
  minSize: 20,
  maxSize: 2_000,
} as const;

/** Couleurs : liste fermée de jetons, jamais une chaîne libre (aucune valeur n'entre dans un style). */
export const DIAGRAM_COLORS = ['neutral', 'blue', 'green', 'yellow', 'orange', 'red', 'purple'] as const;
export type DiagramColor = (typeof DIAGRAM_COLORS)[number];

/** Identifiant d'un nœud, d'un lien ou d'un couloir : lettres non accentuées, chiffres, « _ » et « - », 40 signes au plus. */
export const DIAGRAM_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;
/** Identifiant d'une tâche reliée : forme d'un identifiant du produit (borne de `idSchema`, sans caractère de contrôle ni espace). */
export const ITEM_ID_PATTERN = /^[A-Za-z0-9_.:-]{1,64}$/;
/** Caractères de contrôle (sauts de ligne compris) et séparateurs de ligne Unicode : jamais dans un libellé. */
export const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

export const strict = (what: string) => ({
  error: (issue: { code?: string; keys?: readonly string[] }) => {
    if (issue.code === 'unrecognized_keys') return `${what} : champ inconnu « ${(issue.keys ?? []).join(' », « ')} ».`;
    if (issue.code === 'invalid_type') return `${what} : forme inattendue.`;
    return undefined;
  },
});

export const id = (what: string) => z.string({ error: `${what} : identifiant attendu.` }).regex(DIAGRAM_ID_PATTERN, `${what} : identifiant invalide (lettres sans accent, chiffres, « _ » ou « - », 40 signes au plus).`);
export const coord = (what: string) =>
  z
    .number({ error: `${what} : nombre attendu.` })
    .refine((v) => Number.isFinite(v) && Math.abs(v) <= DIAGRAM_LIMITS.coord, `${what} : position hors des bornes (entre -${DIAGRAM_LIMITS.coord} et ${DIAGRAM_LIMITS.coord}).`);
export const size = (what: string) =>
  z
    .number({ error: `${what} : nombre attendu.` })
    .refine((v) => Number.isFinite(v) && v >= DIAGRAM_LIMITS.minSize && v <= DIAGRAM_LIMITS.maxSize, `${what} : taille hors des bornes (entre ${DIAGRAM_LIMITS.minSize} et ${DIAGRAM_LIMITS.maxSize}).`);

/**
 * La seule règle d'un libellé sur une ligne (nœud, lien, couloir, forme, texte et flèche du tableau blanc) : premier défaut,
 * ou `null`. Longueur comptée **en signes** (`Array.from`, comme l'écrivain SVG : un caractère hors du plan de base compte
 * pour un, pas pour deux unités UTF-16) ; ni saut de ligne ni caractère de contrôle. Un texte de `labelChars` unités au plus
 * porte `labelChars` signes au plus, un texte de plus de `2 × labelChars` unités en porte toujours trop : seul l'intervalle
 * entre les deux est compté signe à signe (un libellé géant est refusé à sa longueur, sans être parcouru).
 */
export function labelProblem(what: string, text: string): string | null {
  const max = DIAGRAM_LIMITS.labelChars;
  if (text.length > max && (text.length > 2 * max || Array.from(text).length > max)) return `${what} : libellé de plus de ${max} caractères.`;
  if (CONTROL.test(text)) return `${what} : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.`;
  return null;
}

export const refusal = (detail: string, issues?: { path: string; message: string }[]) => new PosError('VALIDATION', `Schéma refusé : ${detail}`, issues ? { issues } : undefined);

export const tooBig = () => refusal(`le fichier dépasse ${DIAGRAM_LIMITS.maxBytes / 1024 / 1024} Mio.`);

/**
 * Format plus récent que `latest`, la version la plus récente que ce poste lit **pour la sorte présentée** (carte, procédure
 * ou sorte inconnue : 1 ; tableau blanc : 2) : la version annoncée, ou `null`. Le refus le dit et porte
 * `details.newerFormat` : l'écran ouvre alors la dernière version lisible **en lecture seule** et n'enregistre rien
 * (enregistrer depuis une version ancienne masquerait le travail de l'autre poste). Contrôlé avant la forme stricte : un
 * format futur peut porter des champs que ce poste ne connaît pas.
 */
export function newerFormatIn(value: unknown, latest: number): number | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const v = (value as { schemaVersion?: unknown }).schemaVersion;
  return typeof v === 'number' && Number.isInteger(v) && v > latest ? v : null;
}
