/**
 * Lecture simple du Markdown du guide (chantier U, lot U3 ; REP-20261005-1230-U, U-9 (b)) : titres, paragraphes, listes (à puces ou numérotées),
 * tableaux, gras, code, blocs de code, liens, images. Un lien s'ouvre si la page sait où il mène (`linkTo` : un autre chapitre du guide) ; sinon il se
 * lit comme du texte. Une image, seule sur sa ligne, se montre si la page a son fichier (`imageOf`) ; sinon elle est omise, comme au milieu d'une
 * phrase. Aucune bibliothèque ajoutée (pas de revue de licence nécessaire) ; aucun HTML du document n'est interprété.
 */
import type { ReactNode } from 'react';

/** Geste d'un lien ; `null` : la page ne sait pas l'ouvrir. */
export type LinkTo = (href: string) => (() => void) | null;
/** Adresse du fichier d'une image ; `null` : la page ne l'a pas. */
export type ImageOf = (href: string) => string | null;

/** Repère d'un titre, selon la règle de GitHub (`verifier-guide.mjs`) : les liens du guide servent aux deux endroits. */
export const anchorOf = (title: string): string =>
  title
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|`)(.+?)\1/g, '$2')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M} _-]/gu, '')
    .replace(/ /g, '-');

function inline(source: string, key: string, linkTo?: LinkTo): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|!?\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(source))) {
    if (m.index > last) out.push(source.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${i++}`;
    if (t.startsWith('**')) out.push(<strong key={k}>{inline(t.slice(2, -2), k, linkTo)}</strong>);
    else if (t.startsWith('`')) out.push(<code key={k}>{t.slice(1, -1)}</code>);
    else if (!t.startsWith('!')) {
      const cut = t.indexOf('](');
      const label = inline(t.slice(1, cut), k);
      const open = linkTo?.(t.slice(cut + 2, -1));
      out.push(
        open ? (
          <button key={k} type="button" className="link-button" onClick={open}>
            {label}
          </button>
        ) : (
          <span key={k}>{label}</span>
        ),
      );
    }
    last = m.index + t.length;
  }
  if (last < source.length) out.push(source.slice(last));
  return out;
}

const CODE_FENCE = /^\s*```/;
const IMAGE = /^\s*!\[([^\]]*)\]\(([^)]*)\)\s*$/;
const LIST_ITEM = /^\s*([-*]|\d+\.)\s+/;

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function Markdown({ source, linkTo, imageOf }: { source: string; linkTo?: LinkTo; imageOf?: ImageOf }) {
  // Citations (« > ») lues comme du texte (guide complet, NOV-02).
  const lines = source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^>\s?/, ''));
  const blocks: ReactNode[] = [];
  // Deux titres pareils : « -1 », « -2 »… au second, comme sur GitHub.
  const seen = new Map<string, number>();
  const anchor = (title: string): string => {
    const base = anchorOf(title);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n === 0 ? base : `${base}-${n}`;
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const k = `b${i}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    if (CODE_FENCE.test(line)) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !CODE_FENCE.test(lines[i]!)) code.push(lines[i++]!);
      i++;
      blocks.push(
        <pre key={k} className="markdown-code" tabIndex={0}>
          <code>{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }
    const image = IMAGE.exec(line);
    if (image) {
      const src = imageOf?.(image[2]!) ?? null;
      if (src !== null) blocks.push(<img key={k} className="markdown-image" src={src} alt={image[1]!} loading="lazy" />);
      i++;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = Math.min(h[1]!.length + 1, 5);
      const Tag = `h${level}` as 'h2';
      blocks.push(
        <Tag key={k} data-anchor={anchor(h[2]!)} tabIndex={-1}>
          {inline(h[2]!, k, linkTo)}
        </Tag>,
      );
      i++;
      continue;
    }
    if (line.trim().startsWith('|') && lines[i + 1]?.trim().startsWith('|') && /^\s*\|?\s*:?-+/.test(lines[i + 1]!)) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i]!.trim().startsWith('|')) rows.push(cells(lines[i++]!));
      blocks.push(
        <div key={k} className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j} scope="col">
                    {inline(c, `${k}h${j}`, linkTo)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, j) => (
                    <td key={j}>{inline(c, `${k}r${ri}c${j}`, linkTo)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const bullet = LIST_ITEM.exec(line);
    if (bullet) {
      // Liste à puces ou numérotée ; une ligne en retrait qui suit un point le continue.
      const ordered = /\d/.test(bullet[1]!);
      const items: string[] = [];
      while (i < lines.length) {
        const m = LIST_ITEM.exec(lines[i]!);
        if (m && /\d/.test(m[1]!) === ordered) items.push(lines[i++]!.slice(m[0].length));
        else if (items.length && /^\s+\S/.test(lines[i]!) && !LIST_ITEM.exec(lines[i]!) && !IMAGE.test(lines[i]!) && !CODE_FENCE.test(lines[i]!)) items[items.length - 1] += ` ${lines[i++]!.trim()}`;
        else break;
      }
      const points = items.map((t, j) => <li key={j}>{inline(t, `${k}l${j}`, linkTo)}</li>);
      // Une image ou un paragraphe entre deux étapes coupe la liste : la suite garde ses numéros.
      blocks.push(ordered ? <ol key={k} start={Number.parseInt(bullet[1]!, 10)}>{points}</ol> : <ul key={k}>{points}</ul>);
      continue;
    }
    // Au moins une ligne, même si elle ressemble à un début de tableau : la lecture avance toujours.
    const para: string[] = [lines[i++]!];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,4})\s/.test(lines[i]!) && !lines[i]!.trim().startsWith('|') && !LIST_ITEM.test(lines[i]!) && !IMAGE.test(lines[i]!) && !CODE_FENCE.test(lines[i]!)) para.push(lines[i++]!);
    blocks.push(<p key={k}>{inline(para.join(' '), k, linkTo)}</p>);
  }
  return <div className="markdown">{blocks}</div>;
}
