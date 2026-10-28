/**
 * Documents de disposition de l'interface (chantier U, lot U3 ; ADR-U1 v3 §3.4) : menu, « Mon travail », surcouche d'un
 * tableau de bord de méthode. Présentation seulement : aucune donnée métier, aucun droit. Une clé inconnue de
 * l'application est acceptée et conservée (rubrique d'une extension retirée) ; elle est ignorée à l'affichage.
 */
import { z } from 'zod';
import { METHOD_KEY_PATTERN } from '../contracts/method';

/** Libellé saisi par la personne (nom de groupe, de modèle). */
export const uiLabel = z.string().trim().min(1).max(80);
const key = z.string().min(1).max(120);
const keys = z.array(key).max(200);

const METHOD_KEY_SOURCE = METHOD_KEY_PATTERN.source.replace(/^\^/, '').replace(/\$$/, '');
/** Portée d'une préférence : `menu`, `home` ou `dashboard:<clé de méthode>` (ADR-U1 §10, MC71-UC-13). */
export const DASHBOARD_SCOPE_PATTERN = new RegExp(`^dashboard:(${METHOD_KEY_SOURCE})$`);
export const uiScopeSchema = z.union([z.literal('menu'), z.literal('home'), z.string().max(90).regex(DASHBOARD_SCOPE_PATTERN, 'Portée de préférence invalide.')]);
export type UiScope = z.infer<typeof uiScopeSchema>;

/** Modèles fournis (dans le code) ; un modèle d'équipe s'écrit `team:<id>`. */
export const PROVIDED_TEMPLATES = ['personne-seule', 'essentiel', 'complet'] as const;
export type ProvidedTemplate = (typeof PROVIDED_TEMPLATES)[number];
const baseSchema = z.string().min(1).max(80);

export const MenuLayoutSchema = z.strictObject({
  format: z.literal('project-os/ui-menu'),
  version: z.literal(1),
  base: baseSchema,
  groups: z.array(z.strictObject({ key: z.string().min(1).max(60), label: uiLabel, entries: keys })).max(40),
  hidden: keys,
  shownDespiteDenied: keys,
  known: keys,
  landing: key,
});
export type MenuLayout = z.infer<typeof MenuLayoutSchema>;

export const HomeLayoutSchema = z.strictObject({
  format: z.literal('project-os/ui-home'),
  version: z.literal(1),
  base: baseSchema,
  encarts: z
    .array(
      z.strictObject({
        key,
        hidden: z.boolean().optional(),
        options: z.record(z.string().max(60), z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
      }),
    )
    .max(60),
});
export type HomeLayout = z.infer<typeof HomeLayoutSchema>;

export const DashboardOverlaySchema = z.strictObject({
  format: z.literal('project-os/ui-dashboard'),
  version: z.literal(1),
  methodKey: z.string().regex(METHOD_KEY_PATTERN),
  seenMethodVersion: z.string().min(1).max(40),
  order: keys,
  hidden: keys,
  known: keys,
});
export type DashboardOverlay = z.infer<typeof DashboardOverlaySchema>;

export const UiDocumentSchema = z.discriminatedUnion('format', [MenuLayoutSchema, HomeLayoutSchema, DashboardOverlaySchema]);
export type UiDocument = z.infer<typeof UiDocumentSchema>;

/** Taille maximale d'un document enregistré (64 Kio). */
export const MAX_DOCUMENT_BYTES = 64 * 1024;

/** Vrai si le document convient à la portée (menu ↔ menu, home ↔ home, dashboard:<m> ↔ surcouche de m). */
export function documentFitsScope(scope: string, doc: UiDocument): boolean {
  if (scope === 'menu') return doc.format === 'project-os/ui-menu';
  if (scope === 'home') return doc.format === 'project-os/ui-home';
  const m = DASHBOARD_SCOPE_PATTERN.exec(scope);
  return !!m && doc.format === 'project-os/ui-dashboard' && doc.methodKey === m[1];
}

/** Lecture tolérante d'un document enregistré : `null` si le format ou la version sont inconnus (rien n'est effacé). */
export function readDocument(scope: string, json: string): UiDocument | null {
  try {
    const parsed = UiDocumentSchema.safeParse(JSON.parse(json));
    return parsed.success && documentFitsScope(scope, parsed.data) ? parsed.data : null;
  } catch {
    return null;
  }
}
