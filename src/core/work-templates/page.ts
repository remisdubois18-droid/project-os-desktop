/**
 * Tirer un modèle d'une page (D-715) : ses titres, ses textes, ses listes, ses tableaux et ses encadrés, ses images (D-737). Restent dans la page les valeurs qui
 * viennent du projet et ce que Project OS ne sait pas réécrire. Noyau pur.
 */
import type { NativeBlock, NativeLink, NativePictureInput, NativeSpan } from '../contracts/api/documents-native';
import { addedBoardId } from '../domain/project-boards';
import type { PageTemplateBlock, WorkTemplateOf } from './model';

export interface PageLosses {
  /** Valeurs reliées au projet, vidées. */
  values: number;
  /** Images qui ne se lisent pas ici. */
  images: number;
  /** Passages verrouillés, ou d'une sorte qu'un modèle ne garde pas. */
  passages: number;
  /** Listes posées sur un tableau ajouté à ce projet : aucun autre projet ne l'a. */
  boards: number;
  /** Mots cherchés d'une liste, vidés : ils citent souvent ce projet. */
  queries: number;
  /** Blocs gardés sans la mise en forme que Word leur donne (style, police, taille). */
  styled: number;
}

/** Ce qui prend la place d'une valeur du projet. */
export const EMPTY_VALUE = '…';

type Place = { from: number; to: number };

/** Où sont écrites les valeurs reliées ; `null` : l'une est introuvable à sa place. */
function placesOf(text: string, links: readonly NativeLink[]): Place[] | null {
  const out: Place[] = [];
  let after = 0;
  for (const { text: value, at } of links) {
    if (value === '') continue;
    const from = at ?? text.indexOf(value, after);
    if (from < after || !text.startsWith(value, from)) return null;
    after = from + value.length;
    out.push({ from, to: after });
  }
  return out;
}

const emptied = (text: string, places: readonly Place[]): string => {
  let out = '';
  let at = 0;
  for (const p of places) {
    out += text.slice(at, p.from) + EMPTY_VALUE;
    at = p.to;
  }
  return out + text.slice(at);
};

/** Le texte sans les valeurs reliées. Une place inconnue : tout ce qui répète une valeur est vidé, plutôt que d'en laisser une copie. */
function withoutValues(text: string, links: readonly NativeLink[]): string {
  const places = placesOf(text, links);
  return places ? emptied(text, places) : links.reduce((t, l) => (l.text === '' ? t : t.split(l.text).join(EMPTY_VALUE)), text);
}

/** Passages mis en forme sans les valeurs reliées ; `null` : une valeur est à cheval sur deux passages, seul le texte brut se garde. */
function spansWithoutValues(text: string, spans: readonly NativeSpan[], links: readonly NativeLink[]): NativeSpan[] | null {
  const places = placesOf(text, links);
  if (!places || spans.map((s) => s.text).join('') !== text) return places?.length === 0 ? [...spans] : null;
  let start = 0;
  const out: NativeSpan[] = [];
  for (const s of spans) {
    const end = start + s.text.length;
    const inside = places.filter((p) => p.from < end && p.to > start);
    if (inside.some((p) => p.from < start || p.to > end)) return null;
    const from = start;
    out.push(inside.length === 0 ? s : { ...s, text: emptied(s.text, inside.map((p) => ({ from: p.from - from, to: p.to - from }))) });
    start = end;
  }
  return out;
}

const align = (b: { align?: 'center' | 'right' | 'justify' }) => (b.align ? { align: b.align } : {});

/** Contenu d'un modèle de page, avec les seules images que ses blocs citent. */
export function pageTemplateOf(blocks: PageTemplateBlock[], pictures: Readonly<Record<string, string>>): WorkTemplateOf<'page'> {
  const cited = [...new Set(blocks.flatMap((b) => (b.kind === 'image' ? [b.picture] : [])))];
  const kept = cited.flatMap((id): NativePictureInput[] => (Object.hasOwn(pictures, id) ? [{ id, data: pictures[id]! }] : []));
  return { kind: 'page', blocks, ...(kept.length > 0 ? { pictures: kept } : {}) };
}

/** Le modèle d'une page lue ; `content` vaut `null` s'il ne reste rien à garder. `pictures` : octets des images qu'un modèle peut garder, par repère. */
export function pageTemplateFrom(blocks: readonly NativeBlock[], pictures: Readonly<Record<string, string>> = {}): { content: WorkTemplateOf<'page'> | null; lost: PageLosses } {
  const lost: PageLosses = { values: 0, images: 0, passages: 0, boards: 0, queries: 0, styled: 0 };
  const clean = (text: string, links: readonly NativeLink[]): string => {
    lost.values += links.length;
    return withoutValues(text, links);
  };
  let titled = false;
  const kept = blocks.flatMap((b): PageTemplateBlock[] => {
    if (b.kind !== 'image' && 'styled' in b && b.styled) lost.styled += 1;
    switch (b.kind) {
      case 'title':
        // Une page neuve reçoit le titre que la personne lui donne.
        if (!titled) {
          titled = true;
          return [];
        }
        return [{ kind: 'heading', text: clean(b.text, b.links), level: 1, ...align(b) }];
      case 'heading':
        return [{ kind: 'heading', text: clean(b.text, b.links), ...(b.level ? { level: b.level } : {}), ...align(b) }];
      case 'field':
        // Une réponse tapée à la main est celle de ce document : le modèle garde la question.
        if (b.text !== '') lost.values += 1;
        return [{ kind: 'field', label: b.label, text: '' }];
      case 'text': {
        const spans = spansWithoutValues(b.text, b.spans, b.links);
        const text = clean(b.text, b.links);
        const isPlain = spans === null || spans.every((s) => s.kind === 'text' && !s.plus && !s.color && !s.fill);
        // Une case déjà cochée se coche de nouveau dans chaque page.
        const role = b.role === 'done' ? 'todo' : b.role;
        return [{ kind: 'text', text, ...(isPlain ? {} : { spans }), ...(role ? { role } : {}), ...(b.depth ? { depth: b.depth } : {}), ...align(b) }];
      }
      case 'table':
        return [{ kind: 'table', columns: b.columns, rows: b.rows.map((r) => ({ cells: r.cells.map((c, n) => clean(c, r.links[n] ?? [])) })) }];
      case 'divider':
        return [{ kind: 'divider', ...(b.page ? { page: true as const } : {}) }];
      case 'image':
        if (!Object.hasOwn(pictures, b.picture)) {
          lost.images += 1;
          return [];
        }
        return [{ kind: 'image', picture: b.picture, alt: b.alt, width: b.width, height: b.height, ...align(b) }];
      case 'live':
        // D-717 : le modèle garde les réglages, jamais les données ; la page neuve lit celles de son projet.
        if (!b.source || b.elsewhere) {
          lost.passages += 1;
          return [];
        }
        if (b.source.kind === 'chart') return [{ kind: 'live', source: b.source }];
        if (addedBoardId(b.source.view)) {
          lost.boards += 1;
          return [];
        }
        if (b.source.query !== '') lost.queries += 1;
        return [{ kind: 'live', source: { ...b.source, query: '' } }];
      default:
        lost.passages += 1;
        return [];
    }
  });
  // Word finit toute page par un paragraphe : vide, il s'ajouterait à chaque passage du modèle à la page.
  while (kept.at(-1)?.kind === 'text' && (kept.at(-1) as { text: string }).text.trim() === '') kept.pop();
  const hasText = kept.some((b) => b.kind === 'table' || b.kind === 'field' || b.kind === 'live' || b.kind === 'image' || ('text' in b && b.text.trim() !== ''));
  return { content: hasText ? pageTemplateOf(kept, pictures) : null, lost };
}
