/**
 * Lecture des écrans pour la fiche des modèles (`docs/ergonomie/MODELES_ECRAN.md`, D-1419) : l'arbre de chaque source TSX dit où un écran
 * s'écarte d'un modèle. Seul ce qui se lit dans le code est contrôlé ; le reste de la fiche se regarde dans l'application.
 */
import { parseSync } from 'vite';

interface Node {
  type: string;
  start: number;
  parent?: Node;
  [key: string]: unknown;
}
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';
const childrenOf = (n: Node): Node[] =>
  Object.entries(n)
    .filter(([k]) => k !== 'parent')
    .flatMap(([, v]) => (Array.isArray(v) ? v : [v]))
    .filter(isNode);

export type Rule = 'un-seul-plein' | 'plein-en-dernier' | 'sortie-jamais-pleine' | 'effacer-en-rouge' | 'titre-de-fenetre' | 'exporter-au-bout-du-titre' | 'recherche-nommee' | 'etat-vide-commun' | 'fenetre-commune';
export interface Gap {
  rule: Rule;
  file: string;
  line: number;
  what: string;
}

type Element = Node & { openingElement: { name: { name?: string }; attributes: Node[] }; children: Node[] };
const isElement = (n: Node): n is Element => n.type === 'JSXElement';
const tagOf = (n: Node): string => (isElement(n) ? (n.openingElement.name.name ?? '') : '');
/** Valeur d'un attribut : le nœud écrit, `null` s'il n'est pas là. */
function attr(n: Element, name: string): Node | null {
  const found = n.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && (a.name as { name?: unknown }).name === name);
  if (!found) return null;
  const value = found.value as Node | null;
  return value?.type === 'JSXExpressionContainer' ? (value.expression as Node) : value;
}
const textValue = (n: Node | null): string | null => (n?.type === 'Literal' && typeof n.value === 'string' ? n.value : null);
const said = (n: Element, name: string): string | null => textValue(attr(n, name));

/** Texte d'un élément ; une valeur insérée compte pour « … ». */
const HOLE = '…';
function textOf(n: Node): string {
  if (n.type === 'JSXText') return String(n.value);
  if (n.type === 'JSXExpressionContainer') return textValue(n.expression as Node) ?? ((n.expression as Node).type === 'JSXEmptyExpression' ? '' : HOLE);
  return isElement(n) || n.type === 'JSXFragment' ? (n.children as Node[]).map(textOf).join('') : '';
}
const wording = (n: Node): string => textOf(n).replace(/\s+/gu, ' ').trim();

const inside = (n: Node, test: (e: Element) => boolean): boolean => {
  for (let p = n.parent; p; p = p.parent) if (isElement(p) && test(p)) return true;
  return false;
};
const isFull = (n: Node): boolean => isElement(n) && tagOf(n) === 'Button' && said(n, 'variant') === 'primary';
/** Boutons pleins montrés ensemble : de deux branches d'une condition, une seule s'affiche. */
function fullOnes(n: Node): number {
  if (n.type === 'ConditionalExpression') return Math.max(fullOnes(n.consequent as Node), fullOnes(n.alternate as Node));
  return childrenOf(n).reduce((sum, c) => sum + fullOnes(c), isFull(n) ? 1 : 0);
}
/** Boutons d'un pied de fenêtre, dans l'ordre écrit. */
const buttonsOf = (n: Node): Element[] => (isElement(n) && tagOf(n) === 'Button' ? [n] : childrenOf(n).flatMap(buttonsOf));

/** Pieds de fenêtre possibles : de deux branches d'une condition, une seule s'affiche. */
function footersOf(n: Node): Node[] {
  return n.type === 'ConditionalExpression' ? [n.consequent as Node, n.alternate as Node].flatMap(footersOf) : [n];
}
/** Geste final d'une fenêtre : plein, ou rouge s'il efface. */
const isFinal = (n: Element): boolean => ['primary', 'danger'].includes(said(n, 'variant') ?? '');

const LEAVES = /^(Annuler|Fermer|Retour)$/;
const ERASES = /^(Supprimer|Effacer)( |$)/;
/** Où un geste d'export a le droit d'être : au bout du titre, dans une fenêtre, un menu, ou replié sous « Autres gestes ». */
const EXPORT_HOMES = new Set(['PageExport', 'Modal', 'Menu', 'MenuButton', 'OtherActions']);

export function screenGaps(source: string, file: string): Gap[] {
  const { program, errors } = parseSync(file, source);
  if (errors.length) throw new Error(`${file} illisible : ${errors[0]!.message}`);
  const out: Gap[] = [];
  const say = (rule: Rule, n: Node, what: string) => out.push({ rule, file, line: source.slice(0, n.start).split('\n').length, what });

  const dialog = (n: Element) => {
    const title = said(n, 'title');
    if (title && /[.!:]$/u.test(title)) say('titre-de-fenetre', n, title);
    const footer = attr(n, 'footer');
    if (!footer) return;
    if (fullOnes(footer) > 1) say('un-seul-plein', n, title ?? HOLE);
    for (const foot of footersOf(footer)) {
      const buttons = buttonsOf(foot);
      if (buttons.some(isFinal) && !isFinal(buttons.at(-1)!)) say('plein-en-dernier', n, buttons.map(wording).join(' | '));
    }
    for (const b of buttonsOf(footer)) if (ERASES.test(wording(b)) && attr(b, 'variant')?.type === 'Literal' && said(b, 'variant') !== 'danger') say('effacer-en-rouge', b, wording(b));
  };
  const visit = (n: Node, parent?: Node): void => {
    if (parent) n.parent = parent;
    if (isElement(n)) {
      const tag = tagOf(n);
      const classes = (said(n, 'className') ?? '').split(' ');
      if (tag === 'Modal') dialog(n);
      if (said(n, 'role') === 'dialog' && !file.endsWith('components/ui.tsx')) say('fenetre-commune', n, said(n, 'className') ?? tag);
      if (tag === 'Button' && LEAVES.test(wording(n)) && ['primary', 'danger'].includes(said(n, 'variant') ?? '')) say('sortie-jamais-pleine', n, wording(n));
      if (tag === 'Button' && /^Exporter ?…$/u.test(wording(n)) && !inside(n, (p) => EXPORT_HOMES.has(tagOf(p)))) say('exporter-au-bout-du-titre', n, wording(n));
      if (tag === 'input' && said(n, 'type') === 'search' && !attr(n, 'aria-label') && !inside(n, (p) => tagOf(p) === 'label' || tagOf(p) === 'FormField') && !labelled(n)) say('recherche-nommee', n, said(n, 'placeholder') ?? '');
      if (classes.includes('empty') && !file.endsWith('components/ui.tsx')) say('etat-vide-commun', n, wording(n));
    }
    for (const c of childrenOf(n)) visit(c, n);
  };
  /** Un `<label htmlFor>` du même fichier porte le même identifiant. */
  const labelled = (n: Element): boolean => {
    const id = attr(n, 'id');
    if (!id) return false;
    const text = source.slice(id.start, (id as unknown as { end: number }).end);
    return source.includes(`htmlFor=${text.startsWith('"') ? text : `{${text}}`}`);
  };
  visit(program as unknown as Node);
  return out;
}
