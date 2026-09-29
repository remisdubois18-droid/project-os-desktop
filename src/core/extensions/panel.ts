/**
 * Description d'un panneau d'extension (permission `ui.panel`, mission 3 du chantier N, ADR-N8) : vocabulaire FERMÉ,
 * sans récursion, borné par texte, par type et au total. Aucune forme de HTML, de style, d'URL ni d'image : le panneau
 * est rendu par les composants de l'application, le texte de l'extension seulement comme texte. Logique pure, utilisée
 * par le courtier (à `ui.render`), par le backend (à chaque lecture) et par l'interface (revalidation avant rendu).
 *
 * Textes : caractères de contrôle (sauf saut de ligne dans un paragraphe), marques et isolats bidirectionnels,
 * séparateurs de ligne et de paragraphe, caractères invisibles de largeur nulle et indicateur d'ordre des octets
 * **refusés** (aucun retrait silencieux) ; forme normalisée NFC exigée (ADRN8-5).
 */
import { z } from 'zod';

/** Longueurs maximales par champ (ADRN8-5). */
export const PANEL_TEXT_MAX = { heading: 120, paragraph: 2000, cell: 200, label: 80, option: 80, value: 500, caption: 80 } as const;
/** Bornes par type et au total (ADRN8-8, question 2 de la revue). */
export const PANEL_LIMITS = { blocks: 50, listItems: 50, tableColumns: 8, tableRows: 100, links: 50, actions: 10, fields: 10, options: 50, total: 2000 } as const;
/** Rendus au plus par exécution (le dernier remplace les précédents, ADRN8-7). */
export const PANEL_RENDERS_PER_RUN = 5;

/** Caractères interdits dans tout texte d'un panneau (le saut de ligne est traité à part). */
function forbiddenChar(c: number, allowNewline: boolean): boolean {
  if (c === 0x0a) return !allowNewline;
  if (c < 0x20 || (c >= 0x7f && c <= 0x9f)) return true; // C0, DEL, C1
  if (c === 0x061c || (c >= 0x200b && c <= 0x200f) || c === 0x2028 || c === 0x2029) return true;
  if ((c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069) || c === 0xfeff) return true;
  return false;
}

/** `null` si le texte est admis, sinon le motif du refus. */
export function panelTextProblem(text: string, max: number, allowNewline = false): string | null {
  if (text.length === 0) return 'texte vide';
  if (text.length > max) return `texte trop long (${max} caractères au plus)`;
  for (let i = 0; i < text.length; i++) {
    if (forbiddenChar(text.charCodeAt(i), allowNewline)) return `caractère interdit (U+${text.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')})`;
  }
  if (text.normalize('NFC') !== text) return 'texte non normalisé (NFC attendu)';
  return null;
}

const text = (max: number, allowNewline = false) =>
  z.string().superRefine((v, ctx) => {
    const problem = panelTextProblem(v, max, allowNewline);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  });

/** Identifiant d'action ou de champ : ASCII, stable. */
const idSchema = z.string().regex(/^[a-z0-9_]{1,40}$/, 'identifiant attendu : 1 à 40 caractères parmi a-z, 0-9 et « _ »');
/** Identifiant d'objet de l'espace (vérifié par le backend contre les accords de lecture). */
const itemIdSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);

const blockSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('heading'), text: text(PANEL_TEXT_MAX.heading) }),
  z.strictObject({ kind: z.literal('paragraph'), text: text(PANEL_TEXT_MAX.paragraph, true) }),
  z.strictObject({ kind: z.literal('list'), items: z.array(text(PANEL_TEXT_MAX.cell)).min(1).max(PANEL_LIMITS.listItems) }),
  z.strictObject({
    kind: z.literal('table'),
    columns: z.array(text(PANEL_TEXT_MAX.label)).min(1).max(PANEL_LIMITS.tableColumns),
    rows: z.array(z.array(z.union([text(PANEL_TEXT_MAX.cell), z.literal('')])).min(1).max(PANEL_LIMITS.tableColumns)).max(PANEL_LIMITS.tableRows),
  }),
  z.strictObject({
    kind: z.literal('metric'),
    label: text(PANEL_TEXT_MAX.label),
    value: z.union([z.number().finite(), text(PANEL_TEXT_MAX.label)]),
  }),
  z.strictObject({ kind: z.literal('link'), itemId: itemIdSchema, caption: text(PANEL_TEXT_MAX.caption).optional() }),
  z.strictObject({ kind: z.literal('note'), text: text(PANEL_TEXT_MAX.paragraph, true) }),
]);

const fieldSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text'), id: idSchema, label: text(PANEL_TEXT_MAX.label) }),
  z.strictObject({
    kind: z.literal('choice'),
    id: idSchema,
    label: text(PANEL_TEXT_MAX.label),
    options: z.array(text(PANEL_TEXT_MAX.option)).min(1).max(PANEL_LIMITS.options),
  }),
]);

export const panelDescriptionSchema = z
  .strictObject({
    blocks: z.array(blockSchema).max(PANEL_LIMITS.blocks),
    fields: z.array(fieldSchema).max(PANEL_LIMITS.fields).optional(),
    actions: z.array(z.strictObject({ id: idSchema, label: text(PANEL_TEXT_MAX.label) })).max(PANEL_LIMITS.actions).optional(),
  })
  .superRefine((d, ctx) => {
    const ids = [...(d.fields ?? []).map((f) => f.id), ...(d.actions ?? []).map((a) => a.id)];
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: 'identifiants de champs et d’actions en double' });
    const links = d.blocks.filter((b) => b.kind === 'link').length;
    if (links > PANEL_LIMITS.links) ctx.addIssue({ code: 'custom', message: `trop de liens (${PANEL_LIMITS.links} au plus)` });
    for (const b of d.blocks) {
      if (b.kind === 'table' && b.rows.some((r) => r.length !== b.columns.length)) ctx.addIssue({ code: 'custom', message: 'ligne de tableau de longueur différente des colonnes' });
    }
    if (panelElementCount(d) > PANEL_LIMITS.total) ctx.addIssue({ code: 'custom', message: `description trop grande (${PANEL_LIMITS.total} éléments au plus)` });
  });

export type PanelDescription = z.infer<typeof panelDescriptionSchema>;
export type PanelBlock = PanelDescription['blocks'][number];
export type PanelField = NonNullable<PanelDescription['fields']>[number];

/** Décompte défini : blocs, éléments de liste, cellules, actions, champs, options (ADRN8-8). */
export function panelElementCount(d: { blocks: PanelBlock[]; fields?: PanelField[] | undefined; actions?: unknown[] | undefined }): number {
  let n = d.blocks.length + (d.actions?.length ?? 0) + (d.fields?.length ?? 0);
  for (const b of d.blocks) {
    if (b.kind === 'list') n += b.items.length;
    if (b.kind === 'table') n += b.columns.length + b.rows.reduce((a, r) => a + r.length, 0);
  }
  for (const f of d.fields ?? []) if (f.kind === 'choice') n += f.options.length;
  return n;
}

/** Objets désignés par les liens d'une description. */
export function panelLinkedItems(d: PanelDescription): string[] {
  return d.blocks.flatMap((b) => (b.kind === 'link' ? [b.itemId] : []));
}

/**
 * Valeurs d'une action (ADRN8-9) : clés = champs déclarés seulement (aucune clé héritée), texte borné sans caractère
 * interdit, choix parmi les options. `null` si admis, sinon le motif du refus.
 */
export function panelValuesProblem(d: PanelDescription, values: Record<string, unknown>): string | null {
  const fields = new Map((d.fields ?? []).map((f) => [f.id, f]));
  for (const key of Object.keys(values)) {
    const f = fields.get(key);
    if (!f || !Object.prototype.hasOwnProperty.call(values, key)) return `champ inconnu (« ${key.slice(0, 40)} »)`;
    const v = values[key];
    if (typeof v !== 'string') return `valeur du champ « ${key} » : texte attendu`;
    if (f.kind === 'choice') {
      if (!f.options.includes(v)) return `valeur du champ « ${key} » hors des choix proposés`;
    } else if (v.length > 0) {
      const problem = panelTextProblem(v, PANEL_TEXT_MAX.value);
      if (problem) return `valeur du champ « ${key} » : ${problem}`;
    }
  }
  return null;
}
