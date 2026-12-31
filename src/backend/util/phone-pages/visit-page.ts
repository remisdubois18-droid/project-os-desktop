/**
 * « Noter en visite » (D-1131) : un seul fichier `.html` à ouvrir dans le navigateur d'un téléphone, sans réseau ni Project OS. Il rend un fichier de
 * notes (`.posvisite`). Mêmes interdits que la page d'un formulaire : textes échappés, rien d'autre que le style et le script d'ici.
 */
import { escapeXml as esc } from '../../../core/documents/xml';
import { formatDateFr } from '../../../core/domain/dates';
import { FILES_IN_FIELD_MAX } from '../../../core/domain/link-fields';
import { FIELD_NOTES_FORMAT, FIELD_NOTES_MAX_BYTES, FIELD_PHOTO_MAX_CHARS, FIELD_PHOTOS_MAX, FIELD_RESERVES_MAX, FIELD_TEXT_MAX, FIELD_TITLE_MAX, FIELD_WORDS_MAX, POINT_STATES, POINT_WORDS, type FieldSheet } from '../../../core/visits';
import { hashOf } from '../form-files/page';
import { VISIT_SCRIPT } from './visit-script';
import { VISIT_STYLE } from './visit-style';

const pickers = (what: string): string => `<div class="row">
<label class="pick"><span>Prendre une photo</span><input type="file" accept="image/*" capture="environment" aria-label="Prendre une photo ${what}"></label>
<label class="pick"><span>Choisir des photos</span><input type="file" accept="image/*" multiple aria-label="Choisir des photos ${what}"></label>
</div>
<ul class="photos"></ul>`;
const words = (name: string, label: string, list: string): string =>
  `<div class="field"><label class="label">${label}<input type="text" data-name="${name}" list="${list}" maxlength="${FIELD_WORDS_MAX}" autocomplete="off"></label></div>`;
const options = (id: string, values: readonly string[]): string => `<datalist id="${id}">${values.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;

/** `pageId` : propre à chaque page d'une visite nouvelle, pour que deux visites ne se mélangent pas dans le même navigateur. */
export function visitPage(s: FieldSheet, pageId: string): string {
  const { visit, asks } = s;
  const title = visit ? visit.title : 'Nouvelle visite';
  const meta = visit ? [visit.ref, visit.date && formatDateFr(visit.date), visit.place, s.projectName] : [s.projectName];
  const points = s.points.map((p, n) => `<fieldset class="point" data-point="${esc(p.text)}" data-was="${p.state}"><legend class="label">${esc(p.text)}</legend><div class="states">${POINT_STATES.map((state) => `<label><input type="radio" name="p${n}" value="${state}"${p.state === state ? ' checked' : ''}><span>${POINT_WORDS[state]}</span></label>`).join('')}</div><button type="button" class="quiet note-it" hidden>Noter la réserve</button></fieldset>`);
  const open = s.open.map((r) => `<li><strong>${esc(r.ref)}</strong> ${esc(r.title)}${[r.place, r.company].filter(Boolean).length > 0 ? `<br><span class="help">${esc([r.place, r.company].filter(Boolean).join(', '))}</span>` : ''}</li>`);
  const csp = `default-src 'none'; img-src blob: data:; script-src ${hashOf(VISIT_SCRIPT)}; style-src ${hashOf(VISIT_STYLE)}; base-uri 'none'; form-action 'none'`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<meta name="format-detection" content="telephone=no">
<title>${esc(title)}</title>
<style>${VISIT_STYLE}</style>
</head>
<body>
<main>
<header><h1>${esc(title)}</h1><p class="meta">${esc(meta.filter(Boolean).join(' · '))}</p></header>
<div class="blocked box" id="blocked"><p><strong>Ici, la page se lit mais ne se remplit pas.</strong></p>
<p>Sur Android : dans «&nbsp;Fichiers&nbsp;», touchez longuement le fichier, puis «&nbsp;Ouvrir avec&nbsp;» et «&nbsp;Chrome&nbsp;».</p>
<p>Sur iPhone : partagez le fichier, puis choisissez «&nbsp;Microsoft Edge&nbsp;» (application gratuite).</p></div>
<form id="form" data-format="${FIELD_NOTES_FORMAT}" data-project="${esc(s.projectId)}" data-visit="${esc(visit?.id ?? '')}" data-place-key="${esc(`${s.projectId}/${visit?.id ?? pageId}`)}" data-title="${esc(title)}" data-photo-chars="${FIELD_PHOTO_MAX_CHARS}" data-photos="${FIELD_PHOTOS_MAX}" data-photos-each="${FILES_IN_FIELD_MAX}" data-weight="${FIELD_NOTES_MAX_BYTES - 5_000_000}" data-reserves="${FIELD_RESERVES_MAX}" data-place="${esc(visit?.place && s.places.includes(visit.place) ? visit.place : '')}" novalidate autocomplete="off" hidden>
<p class="kept box" id="kept" role="status" hidden>Vos notes ont été reprises.</p>
${visit ? '' : `<section><h2>La visite</h2><div class="field"><label class="label" for="title">Objet de la visite</label><input type="text" id="title" maxlength="${FIELD_TITLE_MAX}"></div><div class="field"><label class="label" for="date">Date</label><input type="date" id="date" min="1900-01-01" max="2999-12-31"></div></section>`}
<section aria-labelledby="reserves-title"><h2 id="reserves-title">Réserves</h2>
<div id="reserves"></div>
<button type="button" id="add">Ajouter une réserve</button></section>
${points.length > 0 ? `<section aria-labelledby="points-title"><h2 id="points-title">Points à contrôler</h2>${points.join('\n')}</section>` : ''}
${asks.notes || asks.visitPhotos ? `<section aria-labelledby="notes-title" id="general"><h2 id="notes-title">Constats de la visite</h2>${asks.notes ? `<label class="help" for="notes">Ce que vous avez vu, hors réserves.</label><textarea id="notes" rows="5" maxlength="${FIELD_TEXT_MAX}"></textarea>` : ''}${asks.visitPhotos ? pickers('de la visite') : ''}</section>` : ''}
${open.length > 0 ? `<details class="box"><summary>Réserves encore à lever (${open.length + s.openLeft})</summary><ul class="open">${open.join('\n')}</ul>${s.openLeft > 0 ? `<p class="help">${s.openLeft} de plus dans Project OS.</p>` : ''}</details>` : ''}
<details class="box"><summary>Reprendre ou effacer</summary>
<p class="help">Reprendre un fichier déjà enregistré remplace ce qui est écrit ici.</p>
<div class="row"><label class="pick"><span>Reprendre un fichier</span><input type="file" id="resume"></label>
<button type="button" id="replace" class="primary" hidden>Remplacer mes notes par celles du fichier</button>
<button type="button" id="restart" data-armed="Toucher encore pour tout effacer">Tout effacer</button></div></details>
<div class="bar"><div class="elsewhere" id="elsewhere" role="alert" hidden><p class="warn">Cette page est ouverte deux fois, et l’autre a gardé des notes depuis. Ce que vous écrivez ici n’est plus gardé.</p>
<p class="help">Pour ne rien perdre, enregistrez les notes ici et dans l’autre page : Project OS réunit les deux fichiers${visit ? '' : ' si l’objet de la visite est le même'}.</p>
<div class="row"><button type="button" id="take" data-armed="Toucher encore">Prendre les notes de l’autre page</button><button type="button" id="mine" data-armed="Toucher encore">Garder celles d’ici</button></div></div><p class="warn" id="volatile" role="alert" hidden></p><p class="summary" id="summary" role="alert" hidden></p><button type="submit" class="primary">Enregistrer les notes</button><p class="help" id="state" role="status"></p></div>
</form>
<section id="done" class="done" hidden>
<h2 id="done-title" tabindex="-1">Dernière étape : rapportez le fichier</h2>
<p>Vos notes sont dans ce fichier, rangé avec les téléchargements du téléphone :</p>
<p class="file" id="file-name"></p>
<p>Copiez-le sur votre ordinateur, par câble ou par message. Dans Project OS, ouvrez «&nbsp;Réserves et visites&nbsp;», puis «&nbsp;Noter avec un téléphone…&nbsp;».</p>
<p class="help">Taille : <span id="file-size"></span>. Gardez ces notes sur le téléphone jusqu’à leur import. Ensuite, revenez à vos notes et ouvrez «&nbsp;Reprendre ou effacer&nbsp;»&nbsp;: touchez «&nbsp;Tout effacer&nbsp;», puis supprimez les fichiers.${visit ? '' : ' Pour une autre visite, touchez d’abord «&nbsp;Tout effacer&nbsp;».'}</p>
<p class="actions"><button type="button" class="primary" id="share" hidden>Envoyer le fichier</button> <button type="button" id="again">Enregistrer à nouveau</button> <button type="button" id="back">Continuer mes notes</button></p>
</section>
${options('places', s.places)}
${options('companies', s.companies)}
<template id="reserve"><div class="reserve" role="group"><div class="reserve-head"><strong class="reserve-name"></strong><button type="button" class="quiet remove" data-armed="Toucher encore pour retirer">Retirer</button></div>
<div class="field"><label class="label">Ce qui ne va pas<input type="text" data-name="title" maxlength="${FIELD_TITLE_MAX}" autocomplete="off"></label><p class="error" hidden></p></div>
${asks.place ? words('place', 'Lieu', 'places') : ''}
${asks.company ? words('company', 'Entreprise', 'companies') : ''}
${asks.reservePhotos ? pickers('de cette réserve') : ''}</div></template>
</main>
<script>${VISIT_SCRIPT}</script>
</body>
</html>
`;
}
