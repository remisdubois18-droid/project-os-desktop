/**
 * Rendu d'une communication : le modèle et le contexte donnent des blocs (intertitre, paragraphe, puces) puis quatre
 * sérialisations choisies à la copie : texte brut, mail (objet + corps), Teams (Markdown simple), riche (HTML collable
 * dans Word). Une valeur absente est rendue « à compléter » et listée dans `missing` ; une variable inconnue aussi,
 * dans `unknown`. Le HTML ne contient ni script, ni style, ni lien actif.
 */
import { COMMUNICATION_VARIABLE_NAMES, TO_COMPLETE, type CommunicationContext, type CommunicationFormat, type CommunicationTemplate } from './model';

export type Block = { type: 'heading'; text: string } | { type: 'paragraph'; lines: string[] } | { type: 'bullets'; items: string[] };

export interface RenderedCommunication {
  format: CommunicationFormat;
  subject: string;
  /** Corps seul, en texte brut. */
  body: string;
  /** Contenu à placer dans le presse-papiers comme texte (selon le format). */
  text: string;
  /** Contenu HTML à placer avec le texte : seulement pour le format riche, sinon `null`. */
  html: string | null;
  /** Variables sans valeur (rendues « à compléter »), sans doublon. */
  missing: string[];
  /** Variables inconnues du modèle (rendues « à compléter »), sans doublon. */
  unknown: string[];
}

const VARIABLE = /\{\{\s*([A-Za-zÀ-ÿ0-9_]+)\s*\}\}/g;
const STANDALONE = /^\{\{\s*([A-Za-zÀ-ÿ0-9_]+)\s*\}\}$/;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

class Collector {
  readonly missing = new Set<string>();
  readonly unknown = new Set<string>();
  constructor(private readonly ctx: CommunicationContext) {}

  /** Texte d'une variable placée au milieu d'une phrase. */
  inline(name: string): string {
    if (!COMMUNICATION_VARIABLE_NAMES.has(name) || !this.ctx[name]) {
      this.unknown.add(name);
      return TO_COMPLETE;
    }
    const v = this.ctx[name]!;
    if (v.kind === 'text') {
      if (v.value === null || v.value.trim() === '') {
        this.missing.add(name);
        return TO_COMPLETE;
      }
      return oneLine(v.value);
    }
    if (v.kind === 'list') {
      if (v.items === null) {
        this.missing.add(name);
        return TO_COMPLETE;
      }
      return v.items.length > 0 ? v.items.map(oneLine).join(' ; ') : v.empty;
    }
    if (v.sections === null) {
      this.missing.add(name);
      return TO_COMPLETE;
    }
    return v.sections.map((s) => oneLine(s.title)).join(' ; ');
  }

  /** Blocs d'une variable seule sur sa ligne ; `null` si la variable n'est pas un bloc. */
  standalone(name: string): Block[] | null {
    const v = COMMUNICATION_VARIABLE_NAMES.has(name) ? this.ctx[name] : undefined;
    if (!v || v.kind === 'text') return null;
    if (v.kind === 'list') {
      if (v.items === null) {
        this.missing.add(name);
        return [{ type: 'paragraph', lines: [TO_COMPLETE] }];
      }
      return v.items.length > 0 ? [{ type: 'bullets', items: v.items.map(oneLine) }] : [{ type: 'paragraph', lines: [v.empty] }];
    }
    if (v.sections === null) {
      this.missing.add(name);
      return [{ type: 'paragraph', lines: [TO_COMPLETE] }];
    }
    if (v.sections.length === 0) return [{ type: 'paragraph', lines: [TO_COMPLETE] }];
    return v.sections.flatMap((s) => [{ type: 'heading', text: oneLine(s.title) } as Block, ...parseBlocks(s.body || TO_COMPLETE, (l) => l, false)]);
  }

  substitute(line: string): string {
    return line.replace(VARIABLE, (_, name: string) => this.inline(name));
  }
}

/** Découpe un texte en blocs : intertitre `## `, puces `- `, paragraphes séparés par une ligne vide. */
export function parseBlocks(text: string, transform: (line: string) => string, headings = true): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: 'paragraph', lines: para });
    if (bullets.length) blocks.push({ type: 'bullets', items: bullets });
    para = [];
    bullets = [];
  };
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    if (line.trim() === '') {
      flush();
      continue;
    }
    const heading = headings ? /^##\s+(.*)$/.exec(line.trim()) : null;
    const bullet = /^[-*]\s+(.*)$/.exec(line.trim());
    if (heading) {
      flush();
      blocks.push({ type: 'heading', text: transform(heading[1]!) });
    } else if (bullet) {
      if (para.length) flush();
      bullets.push(transform(bullet[1]!));
    } else {
      if (bullets.length) flush();
      para.push(transform(line.trim()));
    }
  }
  flush();
  return blocks;
}

function buildBlocks(body: string, c: Collector): Block[] {
  const out: Block[] = [];
  let pending: string[] = [];
  const flush = () => {
    if (pending.length) out.push(...parseBlocks(pending.join('\n'), (l) => c.substitute(l)));
    pending = [];
  };
  for (const raw of body.replace(/\r\n?/g, '\n').split('\n')) {
    const m = STANDALONE.exec(raw.trim());
    const expanded = m ? c.standalone(m[1]!) : null;
    if (expanded) {
      flush();
      out.push(...expanded);
    } else pending.push(raw);
  }
  flush();
  return out;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Assemble les blocs : un intertitre colle au bloc qui le suit, les autres blocs sont séparés par une ligne vide. */
function joinBlocks(blocks: Block[], render: (b: Block) => string): string {
  return blocks.reduce((out, b, i) => (i === 0 ? render(b) : `${out}${blocks[i - 1]!.type === 'heading' ? '\n' : '\n\n'}${render(b)}`), '');
}

export function blocksToText(blocks: Block[]): string {
  return joinBlocks(blocks, (b) => (b.type === 'heading' ? b.text : b.type === 'paragraph' ? b.lines.join('\n') : b.items.map((i) => `- ${i}`).join('\n')));
}

export function blocksToMarkdown(blocks: Block[]): string {
  return joinBlocks(blocks, (b) => (b.type === 'heading' ? `**${b.text}**` : b.type === 'paragraph' ? b.lines.join('\n') : b.items.map((i) => `- ${i}`).join('\n')));
}

export function blocksToHtml(blocks: Block[]): string {
  return blocks
    .map((b) =>
      b.type === 'heading'
        ? `<h3>${escapeHtml(b.text)}</h3>`
        : b.type === 'paragraph'
          ? `<p>${b.lines.map(escapeHtml).join('<br>')}</p>`
          : `<ul>${b.items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`,
    )
    .join('');
}

export function renderCommunication(template: CommunicationTemplate, context: CommunicationContext, format: CommunicationFormat): RenderedCommunication {
  const c = new Collector(context);
  const subject = oneLine(c.substitute(template.subject));
  const blocks = buildBlocks(template.body, c);
  const body = blocksToText(blocks);
  let text: string;
  let html: string | null = null;
  switch (format) {
    case 'text':
      text = body;
      break;
    case 'mail':
      text = subject ? `Objet : ${subject}\n\n${body}` : body;
      break;
    case 'teams': {
      const md = blocksToMarkdown(blocks);
      text = subject ? `**${subject}**\n\n${md}` : md;
      break;
    }
    case 'rich':
      text = subject ? `${subject}\n\n${body}` : body;
      html = `${subject ? `<h2>${escapeHtml(subject)}</h2>` : ''}${blocksToHtml(blocks)}`;
      break;
  }
  return { format, subject, body, text, html, missing: [...c.missing], unknown: [...c.unknown] };
}

/** Variables `{{…}}` utilisées par un modèle (objet et corps), sans doublon, dans l'ordre d'apparition. */
export function usedVariables(template: CommunicationTemplate): string[] {
  const names = new Set<string>();
  for (const s of [template.subject, template.body]) for (const m of s.matchAll(VARIABLE)) names.add(m[1]!);
  return [...names];
}
