/**
 * Lecture simple du Markdown du guide (chantier U, lot U3 ; REP-20261005-1230-U, U-9 (b)) : titres, paragraphes, listes (à puces ou numérotées),
 * tableaux, gras, code, liens (affichés comme texte : les chapitres du guide ne sont pas dans l'application). Aucune
 * bibliothèque ajoutée (pas de revue de licence nécessaire) ; aucun HTML du document n'est interprété.
 */
import type { ReactNode } from 'react';

function inline(source: string, key: string): ReactNode[] {
  // Captures d'écran du guide : non embarquées dans l'application (audit du 21/12/2026, NOV-02), retirées du texte.
  const text = source.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith('**')) out.push(<strong key={`${key}-${i++}`}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) out.push(<code key={`${key}-${i++}`}>{t.slice(1, -1)}</code>);
    else out.push(t.slice(1, t.indexOf('](')));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const LIST_ITEM = /^\s*([-*]|\d+\.)\s+/;

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function Markdown({ source }: { source: string }) {
  // Citations (« > ») lues comme du texte ; lignes d'image seule et bornes de bloc de code ignorées (guide complet, NOV-02).
  const lines = source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^>\s?/, ''))
    .filter((l) => !/^\s*!\[[^\]]*\]\([^)]*\)\s*$/.test(l) && !/^\s*```/.test(l));
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const k = `b${i}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = Math.min(h[1]!.length + 1, 5);
      const Tag = `h${level}` as 'h2';
      blocks.push(<Tag key={k}>{inline(h[2]!, k)}</Tag>);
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
                    {inline(c, `${k}h${j}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, j) => (
                    <td key={j}>{inline(c, `${k}r${ri}c${j}`)}</td>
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
        else if (items.length && /^\s+\S/.test(lines[i]!) && !LIST_ITEM.exec(lines[i]!)) items[items.length - 1] += ` ${lines[i++]!.trim()}`;
        else break;
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(
        <List key={k}>
          {items.map((t, j) => (
            <li key={j}>{inline(t, `${k}l${j}`)}</li>
          ))}
        </List>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,4})\s/.test(lines[i]!) && !lines[i]!.trim().startsWith('|') && !LIST_ITEM.test(lines[i]!)) para.push(lines[i++]!);
    blocks.push(<p key={k}>{inline(para.join(' '), k)}</p>);
  }
  return <div className="markdown">{blocks}</div>;
}
