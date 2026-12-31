/**
 * Impression en PDF d'un document HTML autonome (demande L-17 du chantier L ; réponse `REP-20261006-1630-L-17.md`,
 * décision Q-23 : `webContents.printToPDF` d'Electron, aucune bibliothèque ni convertisseur). Le module donne un HTML
 * qu'il a produit lui-même, jamais un chemin ni une adresse ; le processus principal l'imprime dans une fenêtre cachée
 * et isolée (`src/main/print-host.ts`). Réservé aux modules `documents`, `finance` (PDF du budget, BAO-8-D1, CH-159), `analyses` (dossier d'opportunité, BAO-22-D1) et `reports` (rapport d'un point d'avancement, BAO-7 étape 2 b), `meetings` (page à lire avant la réunion, D-1072) : tout autre module reçoit `FORBIDDEN`. Hors
 * d'Electron (essais, assistant hors ligne), aucun imprimeur : `UNSUPPORTED`.
 */
import { PosError } from '../../core/contracts/errors';

/** Taille maximale du HTML à imprimer (octets UTF-8). */
export const PRINT_MAX_INPUT_BYTES = 20 * 1024 * 1024;
/** Taille maximale du PDF rendu. */
export const PRINT_MAX_OUTPUT_BYTES = 200 * 1024 * 1024;
/**
 * Délai maximal d'une impression (chargement et rendu). Mesuré sous Linux (Electron 44, 2026-10-06) : un document de
 * 5 Mio (2 000 lignes) s'imprime en 15 s, 20 000 lignes courtes en 6 s ; à 50 000 lignes, le moteur d'impression de
 * Chromium échoue après environ 70 s (« Printing failed », rendu en `INTERNAL`) : le module qui produit le document
 * doit borner son volume **en lignes** sous ce seuil (MC87-B-3 ; la borne en cellules ne suffit pas). Marge pour un
 * poste plus lent. Mesures : `REP-20261006-1630-L-17.md`.
 */
export const PRINT_TIMEOUT_MS = 120_000;

export type PrintOrientation = 'portrait' | 'landscape';

export interface PrintOptions {
  orientation: PrintOrientation;
  /** A3 : un grand schéma (D-1423). */
  pageSize: 'A4' | 'A3';
}

/** Imprimeur du processus principal (fourni par `src/main/print-host.ts`). Reçoit des entrées déjà contrôlées. */
export interface HtmlPrinter {
  htmlToPdf(html: string, options: PrintOptions): Promise<Uint8Array>;
}

/** Vue d'un module sur l'impression en PDF. */
export interface PrintPort {
  /** PDF du document HTML autonome donné ; `FORBIDDEN`, `UNSUPPORTED`, `VALIDATION` ou l'erreur de l'imprimeur. */
  htmlToPdf(html: string, options: PrintOptions): Promise<Uint8Array>;
}

/** Modules autorisés à imprimer. */
const PRINT_MODULES = new Set(['documents', 'finance', 'analyses', 'reports', 'meetings']);

/** Contrôle des entrées, à l'exécution (les appelants sont typés, mais rien d'autre n'est transmis au processus principal). */
export function checkPrintRequest(html: unknown, options: unknown): { html: string; options: PrintOptions } {
  if (typeof html !== 'string') throw new PosError('VALIDATION', 'Document à imprimer invalide : texte HTML attendu.');
  const bytes = Buffer.byteLength(html, 'utf8');
  if (bytes > PRINT_MAX_INPUT_BYTES) {
    throw new PosError('VALIDATION', `Document à imprimer trop volumineux (${bytes} octets ; ${PRINT_MAX_INPUT_BYTES} octets au plus, soit 20 Mio).`);
  }
  const o = (options ?? {}) as Partial<Record<keyof PrintOptions, unknown>>;
  // Une seule lecture de chaque valeur (un accesseur ne peut pas rendre une autre valeur après le contrôle, MC87-B-5).
  const orientation = o.orientation;
  const pageSize = o.pageSize;
  if (orientation !== 'portrait' && orientation !== 'landscape') {
    throw new PosError('VALIDATION', 'Orientation d’impression invalide (« portrait » ou « landscape »).');
  }
  if (pageSize !== 'A4' && pageSize !== 'A3') throw new PosError('VALIDATION', 'Format de page d’impression invalide (« A4 » ou « A3 »).');
  return { html, options: { orientation, pageSize } };
}

/** `finish` : dernier geste sur le PDF rendu, d'après la page imprimée (marque du texte écrit par une IA, D-1249). */
export function scopedPrintPort(printer: HtmlPrinter | null, moduleId: string, finish: (html: string, pdf: Buffer) => Uint8Array = (_, pdf) => pdf): PrintPort {
  if (!PRINT_MODULES.has(moduleId)) {
    return {
      htmlToPdf: () => Promise.reject(new PosError('FORBIDDEN', 'Seuls les modules des documents, du budget, des analyses, des points d’avancement et des réunions peuvent imprimer en PDF.')),
    };
  }
  return {
    async htmlToPdf(html, options) {
      const req = checkPrintRequest(html, options);
      if (!printer) throw new PosError('UNSUPPORTED', 'Impression en PDF indisponible ici : elle demande l’application de bureau.');
      const pdf = await printer.htmlToPdf(req.html, req.options);
      if (!(pdf instanceof Uint8Array) || pdf.byteLength === 0) throw new PosError('INTERNAL', 'Impression en PDF : aucun document rendu.');
      if (pdf.byteLength > PRINT_MAX_OUTPUT_BYTES) {
        throw new PosError('VALIDATION', `PDF rendu trop volumineux (${pdf.byteLength} octets ; ${PRINT_MAX_OUTPUT_BYTES} octets au plus).`);
      }
      return new Uint8Array(finish(req.html, Buffer.from(pdf)));
    },
  };
}
