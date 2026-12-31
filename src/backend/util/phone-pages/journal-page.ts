/**
 * « Journal de chantier » sur téléphone (D-1560) : un seul fichier `.html`, sans réseau ni Project OS, qui sert plusieurs jours de suite et rend un
 * fichier de notes (`.posjournal`). La page porte le nom du projet et celui des entreprises, rien de ce que le journal contient déjà.
 */
import { escapeXml as esc } from '../../../core/documents/xml';
import { FIELD_TEXT_MAX } from '../../../core/domain/phone-notes';
import { MIN_DATE } from '../../../core/domain/workdays';
import { CREW_COMPANY_CHARS, INCIDENTS_ADVICE, SITE_NOTES_DAYS_MAX, SITE_NOTES_EXTENSION, SITE_NOTES_FORMAT, SITE_NUMBER_CHARS, type SiteSheet } from '../../../core/sitelog';
import { JOURNAL_SCRIPT } from './journal-script';
import { datalist, notesPage, pickers } from './notes-page';
import { VISIT_STYLE } from './visit-style';

const JOURNAL_STYLE = `${VISIT_STYLE}
.days{padding:0;border:0;background:none}
.card{margin:0 0 1rem;border:1px solid var(--border);border-radius:12px;padding:0 1rem;background:var(--surface)}
.card[open]{padding-bottom:1rem}
.card .remove{margin-top:1rem}
.card input,.card select,.card textarea{display:block;margin-top:.25rem;font-weight:400}
.crew-line input{margin:0}
.pick input{margin:0}
.weather{display:grid;grid-template-columns:1fr 1fr;gap:0 .75rem;align-items:end}
.crew-line{display:grid;grid-template-columns:minmax(0,1fr) 4.5rem auto;gap:.375rem;align-items:center;margin-top:.5rem}
.crew-row.field{margin-top:0}
.crew-again{display:block}
`;

type Ask = SiteSheet['asks'][number];
const ERROR = '<p class="error" hidden></p>';
const TITLE = 'Journal de chantier';

function input(a: Ask): string {
  const must = a.required ? ' data-required' : '';
  const label = `${esc(a.label)}${a.required ? ' <span class="must">(obligatoire)</span>' : ''}`;
  if (a.note === 'crew') {
    return `<fieldset class="field"${must}><legend class="label">${label}</legend><div class="crew-rows"></div>
<div class="row"><button type="button" class="crew-add">Ajouter une entreprise</button><button type="button" class="quiet crew-again" hidden>Reprendre les entreprises de la dernière fois</button></div></fieldset>`;
  }
  if (a.note === 'morning' || a.note === 'afternoon') {
    return `<div class="field"><label class="label">${label}<select data-name="${a.note}"${must}><option value="">Non noté</option>${a.options.map((o) => `<option>${esc(o)}</option>`).join('')}</select></label>${ERROR}</div>`;
  }
  if (a.note === 'low' || a.note === 'high' || a.note === 'lost') {
    // Un clavier « décimal » n'a pas de signe moins sur iPhone : une température garde le clavier ordinaire.
    const pad = (a.min ?? -1) >= 0 ? ' inputmode="decimal"' : '';
    return `<div class="field"><label class="label">${label}<input type="text" data-name="${a.note}" data-number${a.min === null ? '' : ` data-min="${a.min}"`}${a.max === null ? '' : ` data-max="${a.max}"`}${pad} maxlength="${SITE_NUMBER_CHARS}"${must}></label>${ERROR}</div>`;
  }
  const help = a.note === 'incidents' ? [a.help, INCIDENTS_ADVICE].filter(Boolean).join(' ') : a.help;
  return `<div class="field"><label class="label">${label}<textarea data-name="${a.note}" rows="3" maxlength="${FIELD_TEXT_MAX}"${must}></textarea></label>${help ? `<p class="help">${esc(help)}</p>` : ''}${ERROR}</div>`;
}

export function journalPage(s: SiteSheet): string {
  const weather = s.asks.filter((a) => ['morning', 'afternoon', 'low', 'high', 'lost'].includes(a.note));
  const rest = s.asks.filter((a) => !weather.includes(a));
  return notesPage({
    title: TITLE,
    meta: s.projectName,
    script: JOURNAL_SCRIPT,
    style: JOURNAL_STYLE,
    format: SITE_NOTES_FORMAT,
    extension: SITE_NOTES_EXTENSION,
    projectId: s.projectId,
    // Une page enregistrée de nouveau pour le même projet retrouve les notes déjà prises.
    placeKey: `${s.projectId}/journal`,
    cardsMax: SITE_NOTES_DAYS_MAX,
    attributes: ` data-title="${esc(`${TITLE} ${s.projectName}`)}"`,
    body: `<section class="days" aria-label="Journées"><div id="cards"></div>
<button type="button" id="add">Noter aujourd’hui</button></section>`,
    card: `<details class="card" open><summary><span class="card-name"></span></summary>
<div class="field"><label class="label">Date<input type="date" data-name="date" min="${MIN_DATE}"></label>${ERROR}</div>
${weather.length > 0 ? `<div class="weather">${weather.map(input).join('\n')}</div>` : ''}
${rest.map(input).join('\n')}
${s.photos ? `<div class="field"><p class="label">Photos</p>${pickers('de cette journée')}</div>` : ''}
<button type="button" class="quiet remove" data-armed="Toucher encore pour retirer">Retirer cette journée</button></details>`,
    lists: `${datalist('companies', s.companies)}
${datalist('last-crew', s.lastCrew)}
<template id="crew-row"><div class="field crew-row"><div class="crew-line"><input type="text" class="company" list="companies" maxlength="${CREW_COMPANY_CHARS}" placeholder="Entreprise" autocomplete="off"><input type="text" class="people" inputmode="numeric" maxlength="4" placeholder="Pers." autocomplete="off"><button type="button" class="quiet remove-row">Retirer</button></div>${ERROR}</div></template>`,
    tab: TITLE,
    joined: '',
    next: ' Demain, continuez sur la même page : seul ce qui est nouveau sera ajouté. Une fois le chantier fini, ouvrez «&nbsp;Reprendre ou effacer&nbsp;»&nbsp;: touchez «&nbsp;Tout effacer&nbsp;», puis supprimez les fichiers.',
  });
}
