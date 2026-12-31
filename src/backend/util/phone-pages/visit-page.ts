/**
 * « Noter en visite » (D-1131) : un seul fichier `.html` à ouvrir dans le navigateur d'un téléphone, sans réseau ni Project OS. Il rend un fichier de
 * notes (`.posvisite`). Mêmes interdits que la page d'un formulaire : textes échappés, rien d'autre que le style et le script d'ici.
 */
import { escapeXml as esc } from '../../../core/documents/xml';
import { formatDateFr } from '../../../core/domain/dates';
import { FIELD_TEXT_MAX } from '../../../core/domain/phone-notes';
import { FIELD_NOTES_EXTENSION, FIELD_NOTES_FORMAT, FIELD_RESERVES_MAX, FIELD_TITLE_MAX, FIELD_WORDS_MAX, POINT_STATES, POINT_WORDS, type FieldSheet } from '../../../core/visits';
import { datalist, notesPage, pickers } from './notes-page';
import { VISIT_SCRIPT } from './visit-script';
import { VISIT_STYLE } from './visit-style';

const words = (name: string, label: string, list: string): string =>
  `<div class="field"><label class="label">${label}<input type="text" data-name="${name}" list="${list}" maxlength="${FIELD_WORDS_MAX}" autocomplete="off"></label></div>`;

/** D-1522 : supprimer le fichier n'efface pas ce que le navigateur du téléphone a gardé. */
const ERASE = ' Ensuite, revenez à vos notes et ouvrez «&nbsp;Reprendre ou effacer&nbsp;»&nbsp;: touchez «&nbsp;Tout effacer&nbsp;», puis supprimez les fichiers.';

/** `pageId` : propre à chaque page d'une visite nouvelle, pour que deux visites ne se mélangent pas dans le même navigateur. */
export function visitPage(s: FieldSheet, pageId: string): string {
  const { visit, asks } = s;
  const title = visit ? visit.title : 'Nouvelle visite';
  const meta = visit ? [visit.ref, visit.date && formatDateFr(visit.date), visit.place, s.projectName] : [s.projectName];
  const points = s.points.map((p, n) => `<fieldset class="point" data-point="${esc(p.text)}" data-was="${p.state}"><legend class="label">${esc(p.text)}</legend><div class="states">${POINT_STATES.map((state) => `<label><input type="radio" name="p${n}" value="${state}"${p.state === state ? ' checked' : ''}><span>${POINT_WORDS[state]}</span></label>`).join('')}</div><button type="button" class="quiet note-it" hidden>Noter la réserve</button></fieldset>`);
  const open = s.open.map((r) => `<li><strong>${esc(r.ref)}</strong> ${esc(r.title)}${[r.place, r.company].filter(Boolean).length > 0 ? `<br><span class="help">${esc([r.place, r.company].filter(Boolean).join(', '))}</span>` : ''}</li>`);
  return notesPage({
    title,
    meta: meta.filter(Boolean).join(' · '),
    script: VISIT_SCRIPT,
    style: VISIT_STYLE,
    format: FIELD_NOTES_FORMAT,
    extension: FIELD_NOTES_EXTENSION,
    projectId: s.projectId,
    placeKey: `${s.projectId}/${visit?.id ?? pageId}`,
    cardsMax: FIELD_RESERVES_MAX,
    attributes: ` data-visit="${esc(visit?.id ?? '')}" data-title="${esc(title)}" data-place="${esc(visit?.place && s.places.includes(visit.place) ? visit.place : '')}"`,
    body: `${visit ? '' : `<section><h2>La visite</h2><div class="field"><label class="label" for="title">Objet de la visite</label><input type="text" id="title" maxlength="${FIELD_TITLE_MAX}"></div><div class="field"><label class="label" for="date">Date</label><input type="date" id="date" min="1900-01-01" max="2999-12-31"></div></section>`}
<section aria-labelledby="reserves-title"><h2 id="reserves-title">Réserves</h2>
<div id="cards"></div>
<button type="button" id="add">Ajouter une réserve</button></section>
${points.length > 0 ? `<section aria-labelledby="points-title"><h2 id="points-title">Points à contrôler</h2>${points.join('\n')}</section>` : ''}
${asks.notes || asks.visitPhotos ? `<section aria-labelledby="notes-title" id="general"><h2 id="notes-title">Constats de la visite</h2>${asks.notes ? `<label class="help" for="notes">Ce que vous avez vu, hors réserves.</label><textarea id="notes" rows="5" maxlength="${FIELD_TEXT_MAX}"></textarea>` : ''}${asks.visitPhotos ? pickers('de la visite') : ''}</section>` : ''}
${open.length > 0 ? `<details class="box"><summary>Réserves encore à lever (${open.length + s.openLeft})</summary><ul class="open">${open.join('\n')}</ul>${s.openLeft > 0 ? `<p class="help">${s.openLeft} de plus dans Project OS.</p>` : ''}</details>` : ''}`,
    card: `<div class="reserve card" role="group"><div class="reserve-head"><strong class="card-name"></strong><button type="button" class="quiet remove" data-armed="Toucher encore pour retirer">Retirer</button></div>
<div class="field"><label class="label">Ce qui ne va pas<input type="text" data-name="title" maxlength="${FIELD_TITLE_MAX}" autocomplete="off"></label><p class="error" hidden></p></div>
${asks.place ? words('place', 'Lieu', 'places') : ''}
${asks.company ? words('company', 'Entreprise', 'companies') : ''}
${asks.reservePhotos ? pickers('de cette réserve') : ''}</div>`,
    lists: `${datalist('places', s.places)}
${datalist('companies', s.companies)}`,
    tab: 'Réserves et visites',
    joined: visit ? '' : ' si l’objet de la visite est le même',
    next: visit ? ERASE : `${ERASE} Pour une autre visite, touchez d’abord «&nbsp;Tout effacer&nbsp;».`,
  });
}
