/**
 * « Ma journée à emporter » (D-1130) : une page à relire sur un téléphone, sans réseau. Aucun script : les aperçus de fichiers des téléphones, qui
 * n'en jouent pas, la montrent donc entière.
 */
import type { DayPage, DayPageMeeting, DayPageTask } from '../../../core/contracts/api/myday';
import { escapeXml as esc } from '../../../core/documents/xml';
import { formatDateFr } from '../../../core/domain/dates';
import { hashOf } from '../form-files/page';
import { BASE, PAGE_COLORS } from '../form-files/style';

const STYLE = `
${PAGE_COLORS}
${BASE}
main{max-width:42rem;margin:0 auto;padding:1.25rem .75rem 3rem}
h1{font-size:1.4rem}
section{margin-top:1rem;padding:1rem;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
h3{margin:1rem 0 0;color:var(--muted);font-size:.95rem;font-weight:600}
.meta{margin-top:.25rem;color:var(--muted)}
.lines{margin:.25rem 0 0;padding:0;list-style:none}
.lines>li{padding:.625rem 0;border-top:1px solid var(--border);overflow-wrap:anywhere}
.lines>li:first-child{border-top:0}
.small{display:block;color:var(--muted);font-size:.9rem}
.late{color:var(--danger);font-weight:650}
.agenda{margin:.375rem 0 0;padding-left:1.25rem;font-size:.95rem}
a{display:inline-block;padding:.5rem 0;color:var(--primary);font-weight:600}
`;

const DAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const named = (x: { ref: string | null; title: string }): string => `${x.ref ? `<span class="help">${esc(x.ref)}</span> ` : ''}${esc(x.title)}`;
const list = (rows: string[]): string => `<ul class="lines">${rows.map((r) => `<li>${r}</li>`).join('\n')}</ul>`;
function meeting(m: DayPageMeeting): string {
  const about = [m.place, m.project].filter(Boolean).join(' · ');
  return [
    m.hours && `<strong>${esc(m.hours)}</strong><br>`,
    named(m),
    about && `<span class="small">${esc(about)}</span>`,
    m.link && `<a href="${esc(m.link)}" rel="noreferrer">Rejoindre à distance</a>`,
    m.agenda.length > 0 && `<ol class="agenda">${m.agenda.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>`,
  ].filter(Boolean).join('');
}
const task = (t: DayPageTask): string => `${named(t)}${t.late || t.notes ? `<span class="small">${t.late ? '<span class="late">En retard</span>' : ''}${t.late && t.notes ? ' · ' : ''}${esc(t.notes)}</span>` : ''}`;

export function dayPage(p: DayPage): string {
  const one = p.days.length === 1;
  const title = one ? 'Ma journée' : 'Mes prochains jours';
  const days = p.days.map((d) => {
    const name = DAY.format(new Date(`${d.date}T00:00:00Z`));
    const rows = [d.meetings.length > 0 && `<h3>Réunions</h3>${list(d.meetings.map(meeting))}`, d.tasks.length > 0 && `<h3>À faire</h3>${list(d.tasks.map(task))}`].filter(Boolean);
    return `<section><h2>${esc(name.charAt(0).toUpperCase() + name.slice(1))}</h2>${d.off ? '<p class="meta">Jour non travaillé</p>' : ''}${rows.length > 0 ? rows.join('\n') : '<p class="meta">Rien de prévu.</p>'}</section>`;
  });
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${hashOf(STYLE)}; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<meta name="format-detection" content="telephone=no">
<title>${title}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<header><h1>${title}</h1><p class="meta">Préparée le ${formatDateFr(p.today)}. Ce qui change ensuite dans Project OS n’est pas ici.</p></header>
${days.join('\n')}
${p.late.length > 0 ? `<section><h2>En retard (${p.late.length})</h2>${list(p.late.map(task))}</section>` : ''}
${p.left > 0 ? `<p class="meta">${p.left} de plus dans Project OS.</p>` : ''}
</main>
</body>
</html>
`;
}
