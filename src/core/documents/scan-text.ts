/**
 * Texte reconnu sur une image ou un PDF sans texte (scan), pour la recherche (D-1084). Ce fichier ne contient que ce qui se calcule sans
 * moteur : fichiers concernés, bornes, redressement d'une page posée de travers, tri des mots reconnus, contrôle du résultat. La
 * reconnaissance se fait dans une page en bac à sable (`src/renderer/components/viewer/scan-text-page.ts`).
 */

/**
 * - `maxPages` : pages lues par fichier, au-delà le début seulement ;
 * - `budgetMs` : la page s'arrête d'elle-même et rend ce qu'elle a lu ; `timeoutMs` : elle est arrêtée ;
 * - `maxPixels` : image refusée au-delà (une petite image compressée peut en décrire une immense) ;
 * - `minSide` : une image plus petite est une icône ; `maxSide` : une image plus grande est réduite.
 */
export const SCAN_LIMITS = { maxPages: 30, maxChars: 500_000, budgetMs: 120_000, timeoutMs: 240_000, maxBytes: 50 * 1024 * 1024, maxPixels: 100_000_000, minSide: 200, maxSide: 3000, pdfDpi: 200 } as const;

export type ScanKind = 'image' | 'pdf';

const IMAGES = ['.png', '.jpg', '.jpeg', '.webp', '.bmp'] as const;

/** Sorte de scan que peut être ce fichier, d'après son nom ; `null` : jamais relu. */
export function scanKindOf(fileName: string): ScanKind | null {
  const name = fileName.toLowerCase();
  if (name.endsWith('.pdf')) return 'pdf';
  return IMAGES.some((e) => name.endsWith(e)) ? 'image' : null;
}

/** Ce que reçoit la page : le fichier et les composants de l'application (moteur, modèle français, décodeurs d'images des PDF). */
export interface ScanPageInput {
  kind: ScanKind;
  bytes: Uint8Array;
  engine: Uint8Array;
  model: Uint8Array;
  /** Décodeurs de pdf.js, par nom de fichier : les scanners emploient JBIG2 et JPEG 2000. */
  decoders: Record<string, Uint8Array>;
}

/** `stopped` : lecture coupée (application qui se ferme), à refaire ; `unreadable` : ce fichier ne se lit pas. */
export type ScanResult = { ok: true; pages: string[]; cut: boolean } | { ok: false; error: 'stopped' | 'unreadable' };

/** Résultat d'une page, vérifié (forme et bornes) ; `null` s'il est inutilisable. */
export function checkScanResult(value: unknown): ScanResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const { ok, pages, cut, error } = value as { ok?: unknown; pages?: unknown; cut?: unknown; error?: unknown };
  if (ok === false) return error === 'stopped' || error === 'unreadable' ? { ok, error } : null;
  if (ok !== true || typeof cut !== 'boolean' || !Array.isArray(pages) || pages.length > SCAN_LIMITS.maxPages) return null;
  if (!pages.every((p): p is string => typeof p === 'string') || pages.reduce((n, p) => n + p.length, 0) > SCAN_LIMITS.maxChars) return null;
  return { ok, pages, cut };
}

/** Mot rendu par le moteur ; `confidence` de 0 à 1. */
export interface ScanWord {
  text: string;
  confidence: number;
  endOfLine: boolean;
}

const MIN_CONFIDENCE = 0.5;

/**
 * Texte d'une page : les mots peu sûrs sont laissés, et une page où presque rien n'est sûr (photo, plan, tache) ne rend rien, pour que la
 * recherche ne trouve pas un mot inventé.
 */
export function textOfWords(words: readonly ScanWord[]): string {
  const real = words.filter((w) => /[\p{L}\p{N}]/u.test(w.text));
  const sure = real.filter((w) => w.confidence >= MIN_CONFIDENCE);
  if (sure.length === 0 || sure.length < real.length / 3) return '';
  let out = '';
  for (const w of words) {
    if (w.confidence >= MIN_CONFIDENCE && w.text.trim() !== '') out += `${w.text.trim()} `;
    if (w.endOfLine) out = `${out.trimEnd()}\n`;
  }
  return out.replace(/\n{2,}/g, '\n').trim();
}

const MAX_SKEW = 5;

/**
 * Angle, en degrés, dont une page est penchée (positif : les lignes descendent vers la droite) ; 0 si elle est droite ou si rien ne le dit.
 * Chaque point sombre est rabattu sur la hauteur de sa ligne : à l'angle juste, les lignes et les blancs se séparent le mieux.
 * `gray` : une page réduite (environ 800 points de haut), un octet par point.
 */
export function skewAngle(gray: Uint8Array, width: number, height: number): number {
  if (width === 0 || height === 0) return 0;
  let sum = 0;
  for (const g of gray) sum += g;
  const dark = sum / gray.length - 40;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < gray.length; i++) {
    if (gray[i]! >= dark) continue;
    xs.push((i % width) - width / 2);
    ys.push(Math.floor(i / width));
  }
  if (xs.length < 200) return 0;
  const margin = Math.ceil(width * Math.tan((MAX_SKEW * Math.PI) / 180));
  const score = (degrees: number): number => {
    const slope = Math.tan((degrees * Math.PI) / 180);
    const rows = new Uint32Array(height + 2 * margin + 2);
    for (let i = 0; i < xs.length; i++) rows[Math.round(ys[i]! - xs[i]! * slope) + margin]! += 1;
    let total = 0;
    for (let i = 1; i < rows.length; i++) total += (rows[i]! - rows[i - 1]!) ** 2;
    return total;
  };
  const straight = score(0);
  let best = 0;
  let bestScore = straight;
  for (let tenth = -MAX_SKEW * 10; tenth <= MAX_SKEW * 10; tenth += 2) {
    const s = score(tenth / 10);
    if (s > bestScore) [best, bestScore] = [tenth / 10, s];
  }
  return bestScore > straight * 1.15 ? best : 0;
}
