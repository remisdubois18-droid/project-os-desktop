/**
 * Lecture d'un export JSON de Trello (menu du tableau, « Imprimer, exporter et partager », « Exporter en JSON »), sans réseau. L'export est
 * ouvert à tous les membres du tableau ; il ne garde que les 1 000 dernières actions, commentaires compris. Fonctions pures.
 */
import { plannerDay } from '../connectors/microsoft/planner';
import { foldText, plural } from '../domain/text';
import type { LabelColorKey } from '../domain/labels';
import { BOARD_IMPORT_MAX_CARDS, boardLine, boardPerson, boardText, type SourceBoard, type SourceCard, type SourceChecklist, type SourceComment } from './board-source';

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : []);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const id = (v: unknown): string => (typeof v === 'string' && v.length <= 200 ? v.trim() : '');

/** Export d'un tableau Trello : des listes et des cartes ; rien d'autre n'est exigé. */
export const isTrelloBoard = (v: unknown): v is Raw => isRaw(v) && Array.isArray(v.lists) && Array.isArray(v.cards);

/** Le texte ressemble au début d'un export de Trello ; sert à le reconnaître avant tout refus. */
export function parseTrelloText(text: string): Raw | null {
  if (!/^[\s\uFEFF]*\{/.test(text)) return null;
  try {
    const v: unknown = JSON.parse(text.replace(/^\uFEFF/, ''));
    return isTrelloBoard(v) ? v : null;
  } catch {
    return null;
  }
}

const COLORS: Record<string, { key: LabelColorKey; name: string }> = {
  green: { key: 'vert', name: 'Vert' },
  yellow: { key: 'jaune', name: 'Jaune' },
  orange: { key: 'orange', name: 'Orange' },
  red: { key: 'rouge', name: 'Rouge' },
  purple: { key: 'violet', name: 'Violet' },
  blue: { key: 'bleu', name: 'Bleu' },
  sky: { key: 'bleu', name: 'Bleu ciel' },
  lime: { key: 'vert', name: 'Vert citron' },
  pink: { key: 'rose', name: 'Rose' },
  black: { key: 'gris', name: 'Noir' },
};
const SHADES: Record<string, string> = { light: ' clair', dark: ' foncé' };

function colorOf(raw: unknown): { key: LabelColorKey; name: string } {
  const [base = '', shade = ''] = typeof raw === 'string' ? raw.split('_') : [];
  const color = Object.hasOwn(COLORS, base) ? COLORS[base]! : { key: 'gris' as const, name: 'Sans couleur' };
  return { key: color.key, name: color.name + (Object.hasOwn(SHADES, shade) ? SHADES[shade] : '') };
}

const byPos = (a: Raw, b: Raw): number => (typeof a.pos === 'number' && typeof b.pos === 'number' ? a.pos - b.pos : 0);

function group(rows: readonly Raw[], keyOf: (r: Raw) => string): Map<string, Raw[]> {
  const out = new Map<string, Raw[]>();
  for (const r of rows) {
    const k = keyOf(r);
    const found = out.get(k);
    if (found) found.push(r);
    else out.set(k, [r]);
  }
  return out;
}

/** Valeur d'un champ personnalisé, en texte. */
function customValue(item: Raw, field: Raw, timeZone: string): string {
  const v = isRaw(item.value) ? item.value : {};
  if (field.type === 'list') {
    const option = list(field.options).find((o) => id(o.id) !== '' && id(o.id) === id(item.idValue));
    return option && isRaw(option.value) ? boardLine(option.value.text) : '';
  }
  if (typeof v.checked === 'string') return v.checked === 'true' ? 'oui' : 'non';
  if (typeof v.date === 'string') return frDay(plannerDay(v.date, timeZone));
  if (typeof v.number === 'string') return v.number.replace('.', ',');
  return boardLine(v.text);
}

const frDay = (iso: string | null): string => (iso ? iso.split('-').reverse().join('/') : '');

/** Tableau lu ; `timeZone` : celui du poste, pour ranger chaque instant dans son jour. */
export function readTrelloBoard(raw: Raw, timeZone: string, fallbackName: string): SourceBoard {
  const warnings: string[] = [];
  const members = new Map(list(raw.members).map((m) => [id(m.id), boardPerson(m.fullName) || boardPerson(m.username)] as const));
  const nameOf = (memberId: unknown): string | null => members.get(id(memberId)) || null;

  const columns = list(raw.lists)
    .filter((l) => id(l.id) !== '')
    .sort(byPos)
    .map((l) => ({ key: id(l.id), name: boardLine(l.name) || 'Sans nom', archived: l.closed === true }));
  const columnOf = new Map(columns.map((c) => [c.key, c] as const));
  const order = new Map(columns.map((c, i) => [c.key, i] as const));

  // Deux étiquettes de même nom (Trello le permet) n'en font qu'une.
  const labels: SourceBoard['labels'] = [];
  const labelKeys = new Map<string, string>();
  const byName = new Map<string, string>();
  const addLabel = (l: Raw): string => {
    const color = colorOf(l.color);
    const name = boardLine(l.name) || color.name;
    const folded = foldText(name);
    const same = byName.get(folded);
    const key = same ?? (id(l.id) || `nom:${folded}`);
    if (same === undefined) {
      byName.set(folded, key);
      labels.push({ key, name, color: color.key });
    }
    if (id(l.id) !== '') labelKeys.set(id(l.id), key);
    return key;
  };
  for (const l of list(raw.labels)) addLabel(l);

  const checklists = group(list(raw.checklists), (c) => id(c.idCard));
  const fields = new Map(list(raw.customFields).map((f) => [id(f.id), f] as const));
  const actions = list(raw.actions);
  const comments = group(actions.filter((a) => a.type === 'commentCard' && isRaw(a.data)), (a) => {
    const card = (a.data as Raw).card;
    return isRaw(card) ? id(card.id) : '';
  });

  const all = list(raw.cards);
  if (all.length > BOARD_IMPORT_MAX_CARDS) warnings.push(`Ce tableau compte ${all.length.toLocaleString('fr-FR')} cartes : seules les ${BOARD_IMPORT_MAX_CARDS.toLocaleString('fr-FR')} premières sont lues.`);
  let orphans = 0;
  const cards = all.slice(0, BOARD_IMPORT_MAX_CARDS).map((c, i): SourceCard & { pos: Raw } => {
    const key = id(c.id) || null;
    const column = columnOf.get(id(c.idList));
    if (!column) orphans++;
    const own = [...list(c.labels).map(addLabel), ...texts(c.idLabels).flatMap((l) => labelKeys.get(l) ?? [])];
    const extras: string[] = [];
    for (const a of list(c.attachments)) {
      const name = boardLine(a.name);
      const url = boardLine(a.url);
      if (name || url) extras.push(`Pièce jointe : ${[name, name === url ? '' : url].filter(Boolean).join(', ')}`);
    }
    for (const f of list(c.customFieldItems)) {
      const field = fields.get(id(f.idCustomField));
      const value = field ? customValue(f, field, timeZone) : '';
      if (field && value) extras.push(`${boardLine(field.name) || 'Champ'} : ${value}`);
    }
    const thread = (key ? (comments.get(key) ?? []) : [])
      .map((a): SourceComment => ({ author: (isRaw(a.memberCreator) && (boardLine(a.memberCreator.fullName) || boardLine(a.memberCreator.username))) || 'Auteur inconnu', at: typeof a.date === 'string' && !Number.isNaN(Date.parse(a.date)) ? a.date : null, text: boardText((a.data as Raw).text) }))
      .filter((x) => x.text !== '')
      .sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
    const said = isRaw(c.badges) && typeof c.badges.comments === 'number' ? c.badges.comments : 0;
    const missing = Math.max(0, said - thread.length);
    if (missing > 0) {
      extras.push(`${plural(missing, 'commentaire n’était pas', 'commentaires n’étaient pas')} dans l’export de Trello`);
    }
    const done = c.dueComplete === true;
    return {
      key,
      line: i + 1,
      title: boardLine(c.name),
      description: boardText(c.desc),
      column: column?.key ?? columns[0]?.key ?? '',
      progress: column?.key ?? columns[0]?.key ?? '',
      done,
      archived: c.closed === true || column?.archived === true,
      labels: [...new Set(own)],
      people: [...new Set(texts(c.idMembers).flatMap((m) => nameOf(m) ?? []))],
      start: plannerDay(c.start, timeZone),
      due: plannerDay(c.due, timeZone),
      priority: null,
      checklists: (key ? (checklists.get(key) ?? []) : []).sort(byPos).map(
        (k): SourceChecklist => ({
          title: boardLine(k.name) || 'Liste à cocher',
          entries: list(k.checkItems)
            .sort(byPos)
            .map((e) => ({ text: boardLine(e.name), done: e.state === 'complete', assignee: nameOf(e.idMember), due: plannerDay(e.due, timeZone) }))
            .filter((e) => e.text !== ''),
        }),
      ),
      comments: thread,
      missingComments: missing,
      extras,
      pos: c,
    };
  });
  // Ordre du tableau : les colonnes, puis la place de chaque carte dans la sienne.
  cards.sort((a, b) => (order.get(a.column) ?? 0) - (order.get(b.column) ?? 0) || byPos(a.pos, b.pos));
  if (orphans > 0) warnings.push(`${plural(orphans, 'carte n’a', 'cartes n’ont')} pas de colonne connue dans le fichier : rangées dans la première.`);
  return {
    tool: 'trello',
    id: id(raw.id) || null,
    name: boardLine(raw.name) || fallbackName,
    columns,
    progress: columns.map((c) => ({ key: c.key, name: c.name })),
    labels,
    cards: cards.map(({ pos: _pos, ...card }) => card),
    warnings,
    dateOrder: null,
  };
}
