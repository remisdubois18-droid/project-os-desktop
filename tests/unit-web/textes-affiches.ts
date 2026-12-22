/**
 * Textes affichés d'un source TSX ou TS, lus dans son arbre de syntaxe (NOV-04 et NOV-22, audit du 21/12/2026). Contrairement à une
 * lecture ligne à ligne, un paragraphe JSX écrit sur plusieurs lignes, avec du gras ou une valeur au milieu, donne une seule phrase.
 * Une valeur insérée compte pour un mot (« … »). Ne lit ni commentaires, ni imports, ni types, ni attributs techniques.
 */
import { parseSync } from 'vite';

interface Node {
  type: string;
  start: number;
  [key: string]: unknown;
}

export interface DisplayedText {
  text: string;
  line: number;
}

/** Attributs JSX montrés ou lus à voix haute ; les autres (`className`, `data-…`, `id`…) ne sont pas du texte. */
const SHOWN_ATTRIBUTES = /^(title|label|aria-label|aria-description|placeholder|hint|lead|summary|text|message|confirmLabel|cancelLabel|alt|description|empty|heading|note)$/;
/** Balises en ligne : leur texte fait partie de la phrase qui les entoure. */
const INLINE = /^(strong|b|em|i|code|kbd|a|abbr|span|br|small|mark)$/;
const HOLE = '…';

const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';
const isSentence = (t: string): boolean => /\p{L}{2,}\s+\p{L}/u.test(t) || /^\p{Lu}\p{Ll}+/u.test(t);

export function displayedTexts(source: string, fileName: string): DisplayedText[] {
  const { program, errors } = parseSync(fileName, source);
  if (errors.length) throw new Error(`${fileName} illisible : ${errors[0]!.message}`);
  const out: DisplayedText[] = [];
  const add = (raw: string, start: number) => {
    const text = raw.replace(/\s+/gu, ' ').trim();
    if (isSentence(text)) out.push({ text, line: source.slice(0, start).split('\n').length });
  };
  const nameOf = (n: Node): string => String((n.openingElement as { name?: { name?: unknown } } | undefined)?.name?.name ?? '');

  const template = (n: Node): string => (n.quasis as { value: { cooked: string } }[]).map((q) => q.value.cooked).join(HOLE);

  const walk = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!isNode(n)) return;
    if (n.type.startsWith('TS') && n.type !== 'TSAsExpression' && n.type !== 'TSNonNullExpression' && n.type !== 'TSSatisfiesExpression') return;
    switch (n.type) {
      case 'ImportDeclaration':
      case 'ExportAllDeclaration':
        return;
      case 'JSXElement':
      case 'JSXFragment':
        return element(n);
      case 'JSXAttribute': {
        const attr = String((n.name as { name?: unknown }).name);
        if ((n.value as Node | null)?.type === 'Literal') {
          if (SHOWN_ATTRIBUTES.test(attr)) add(String((n.value as Node).value), n.start);
          return;
        }
        return /^(className|key|id|htmlFor|href|style|data-.*)$/.test(attr) ? undefined : walk(n.value);
      }
      case 'Literal':
        if (typeof n.value === 'string') add(n.value, n.start);
        return;
      case 'TemplateLiteral':
        add(template(n), n.start);
        return walk(n.expressions);
      case 'TaggedTemplateExpression':
        return walk(n.quasi);
      default:
        for (const [k, v] of Object.entries(n)) if (k !== 'type') walk(v);
    }
  };

  /** Un élément : ses enfants en ligne forment un seul texte, coupé par tout élément qui n'est pas en ligne. */
  const element = (n: Node): void => {
    walk((n.openingElement as Node | undefined)?.attributes);
    flow(n.children as Node[], n.start);
  };
  const flow = (children: Node[], start: number): void => {
    let text = '';
    let from = start;
    const flush = () => {
      if (text) add(text, from);
      text = '';
    };
    const read = (nodes: Node[]): void => {
      for (const c of nodes) {
        if (c.type === 'JSXText') {
          if (!text.trim()) from = c.start + (/^\s*/u.exec(String(c.value))?.[0].length ?? 0);
          text += String(c.value);
        } else if (c.type === 'JSXExpressionContainer') {
          const e = c.expression as Node;
          if (e.type === 'JSXEmptyExpression') continue;
          if (e.type === 'Literal' && typeof e.value === 'string') text += e.value;
          else if (e.type === 'TemplateLiteral') {
            text += template(e);
            walk(e.expressions);
          } else {
            text += HOLE;
            walk(e);
          }
        } else if (c.type === 'JSXElement' && INLINE.test(nameOf(c))) {
          walk((c.openingElement as Node).attributes);
          read(c.children as Node[]);
        } else {
          flush();
          walk(c);
        }
      }
    };
    read(children);
    flush();
  };

  walk(program);
  return out;
}
