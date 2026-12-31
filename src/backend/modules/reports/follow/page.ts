/**
 * Page de suivi (D-1082) : un seul fichier `.html`, lu dans n'importe quel navigateur, sans réseau et sans script. Tous les textes sont
 * échappés ; la page s'interdit de rien charger.
 */
import { createHash } from 'node:crypto';
import type { FollowContent, FollowLine } from '../../../../core/contracts/api/reports';
import { escapeXml as esc } from '../../../../core/documents/xml';
import { formatDateFr } from '../../../../core/domain/dates';
import { followWhen, WEATHER_DISPLAY } from '../../../../core/reports';
import { PAGE_COLORS } from '../../../util/form-files/style';

const STYLE = `
${PAGE_COLORS}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:48rem;margin:0 auto;padding:2.5rem 1rem 4rem}
h1,h2,p,ul{margin:0;padding:0}
h1{font-size:1.75rem;line-height:1.2;font-weight:650;letter-spacing:-.01em;text-wrap:balance;overflow-wrap:anywhere}
h2{font-size:1.15rem;line-height:1.3;font-weight:650}
.when{margin-top:.5rem;color:var(--muted);font-size:.9rem}
.message{margin-top:1.25rem;color:var(--text-2);white-space:pre-line;overflow-wrap:anywhere}
section{margin-top:1rem;padding:1.25rem 1.5rem;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.state{margin-top:.5rem;font-size:1.1rem;font-weight:600}
.note{margin-top:.5rem;white-space:pre-line;overflow-wrap:anywhere}
.bar{height:.6rem;margin-top:.6rem;border-radius:99px;background:var(--soft);border:1px solid var(--border);overflow:hidden}
.bar rect{fill:var(--primary)}
ul{margin-top:.5rem;list-style:none}
li{display:grid;grid-template-columns:minmax(0,1fr) 6.5rem 6rem;gap:.25rem 1rem;padding:.6rem 0;border-top:1px solid var(--border)}
li:first-child{border-top:0}
.name{overflow-wrap:anywhere}
.name small{display:block;color:var(--muted);font-size:.875rem}
.date,.is{color:var(--muted);font-size:.9rem;font-variant-numeric:tabular-nums}
.done .is{color:var(--text);font-weight:600}
.empty{margin-top:.5rem;color:var(--muted)}
footer{margin-top:1.5rem;color:var(--muted);font-size:.875rem}
@media (max-width:34rem){main{padding:1.5rem .75rem 3rem}section{padding:1.1rem 1rem}li{grid-template-columns:auto 1fr}.name{grid-column:1/-1}}
@media print{body{background:#fff}section{break-inside:avoid}}
`;

const line = (l: FollowLine): string =>
  `<li${l.category === 'done' ? ' class="done"' : ''}><span class="name">${esc(l.title)}${l.detail === undefined ? '' : `<small>${esc(l.detail)}</small>`}</span><span class="date">${esc(followWhen(l))}</span><span class="is">${esc(l.state)}</span></li>`;

/** `written` : jour et heure de l'écriture, déjà en toutes lettres. */
export function followHtml(content: FollowContent, written: string): string {
  const sections: string[] = [];
  if (content.weather) {
    const { label, symbol } = WEATHER_DISPLAY[content.weather.level];
    sections.push(`<section><h2>Où en est le projet</h2><p class="state"><span aria-hidden="true">${symbol}</span> ${esc(label)}</p><p class="when">Point du ${esc(formatDateFr(content.weather.date))}</p>${content.weather.note === '' ? '' : `<p class="note">${esc(content.weather.note)}</p>`}</section>`);
  }
  const list = ({ label, summary, lines, more }: FollowContent['lists'][number]) => {
    const shown = lines.filter((l) => !l.hidden);
    sections.push(`<section><h2>${esc(label)}</h2>${summary === undefined ? '' : `<p class="state">${esc(summary)}</p>`}${shown.length === 0 ? '<p class="empty">Rien à montrer pour le moment.</p>' : `<ul>${shown.map(line).join('\n')}</ul>`}${more > 0 ? `<p class="empty">Et ${more} de plus.</p>` : ''}</section>`);
  };
  // Un déploiement se lit d'abord : ses vagues et ses sites disent plus que le pourcentage.
  for (const l of content.lists) if (l.part === 'rollout') list(l);
  if (content.progress !== null) {
    // « 100 % » seulement quand tout est fini.
    const pct = content.progress < 1 ? Math.min(99, Math.round(content.progress * 100)) : 100;
    sections.push(`<section><h2>Avancement</h2><p class="state">${pct} % terminé</p><svg class="bar" width="100%" aria-hidden="true"><rect width="${pct}%" height="100%"/></svg></section>`);
  }
  for (const l of content.lists) if (l.part !== 'rollout') list(l);
  const csp = `default-src 'none'; style-src 'sha256-${createHash('sha256').update(STYLE, 'utf8').digest('base64')}'; base-uri 'none'; form-action 'none'`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<title>${esc(content.title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<header>
<h1>${esc(content.title)}</h1>
<p class="when">Page écrite le ${esc(written)}</p>
${content.message === '' ? '' : `<p class="message">${esc(content.message)}</p>`}
</header>
${sections.join('\n')}
<footer>Cette page montre le projet au moment où elle a été écrite. Rouvrez-la plus tard au même endroit pour voir la suite.</footer>
</main>
</body>
</html>
`;
}
