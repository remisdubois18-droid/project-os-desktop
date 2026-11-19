/**
 * Fichier Word du rapport (BAO-7, étape 2) : le texte est rendu par **le seul moteur** des communications
 * (`renderCommunication`), puis découpé par `parseBlocks` et converti en blocs de l'écrivain Word minimal du produit
 * (`LibraryBlock` de `wordml-build.ts`). Aucun second moteur de texte, aucun second écrivain Word. Noyau pur.
 *
 * Les intertitres `## …` deviennent des paragraphes marqués d'un caractère d'usage privé avant le rendu (le rendu texte
 * ne garde pas la marque d'un intertitre), puis redeviennent des titres : le contenu rendu est celui du format « texte ».
 */
import type { Block } from '../communications/render';
import { parseBlocks, renderCommunication } from '../communications/render';
import type { CommunicationContext, CommunicationTemplate } from '../communications/model';
import type { LibraryBlock } from '../documents/wordml-build';

/** Marque interne des intertitres (caractère d'usage privé U+E000) : retirée de toute valeur saisie ou rendue. */
export const WORD_HEADING_MARK = '\uE000';
const MARK = WORD_HEADING_MARK;
const unmark = (v: string) => v.split(MARK).join('');

/** Contexte sans la marque : une valeur (commentaire, titre d'élément, risque) ne devient jamais un intertitre. */
function unmarkedContext(context: CommunicationContext): CommunicationContext {
  const out: CommunicationContext = {};
  for (const [k, v] of Object.entries(context)) {
    if (v.kind === 'text') out[k] = { kind: 'text', value: v.value === null ? null : unmark(v.value) };
    else if (v.kind === 'list') out[k] = { kind: 'list', items: v.items === null ? null : v.items.map(unmark), empty: unmark(v.empty) };
    else out[k] = { kind: 'sections', sections: v.sections === null ? null : v.sections.map((x) => ({ title: unmark(x.title), body: unmark(x.body) })) };
  }
  return out;
}

/** Blocs du texte rendu (format « texte »), intertitres compris. */
export function renderedBlocks(template: CommunicationTemplate, context: CommunicationContext): { subject: string; blocks: Block[] } {
  const body = template.body
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => {
      const h = /^\s*##\s+(.*)$/.exec(l);
      return h ? `\n${MARK}${h[1]}` : l.split(MARK).join('');
    })
    .join('\n');
  const r = renderCommunication({ ...template, subject: unmark(template.subject), body }, unmarkedContext(context), 'text');
  const blocks: Block[] = [];
  for (const b of parseBlocks(r.body, (l) => l, false)) {
    if (b.type !== 'paragraph') {
      blocks.push(b);
      continue;
    }
    let lines: string[] = [];
    for (const line of b.lines) {
      if (line.startsWith(MARK)) {
        if (lines.length) blocks.push({ type: 'paragraph', lines });
        lines = [];
        blocks.push({ type: 'heading', text: line.slice(MARK.length).trim() });
      } else lines.push(line);
    }
    if (lines.length) blocks.push({ type: 'paragraph', lines });
  }
  return { subject: r.subject, blocks };
}

/** Conversion pure `Block` → `LibraryBlock` : titre = objet ; puce = texte préfixé « • ». */
export function toLibraryBlocks(subject: string, blocks: readonly Block[]): LibraryBlock[] {
  const out: LibraryBlock[] = [];
  if (subject.trim()) out.push({ kind: 'title', text: subject });
  for (const b of blocks) {
    if (b.type === 'heading') out.push({ kind: 'heading', text: b.text });
    else if (b.type === 'paragraph') for (const l of b.lines) out.push({ kind: 'text', text: l });
    else for (const i of b.items) out.push({ kind: 'text', text: `• ${i}` });
  }
  return out;
}
