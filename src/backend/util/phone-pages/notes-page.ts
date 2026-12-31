/** Ce que les pages où l'on note sur un téléphone ont en commun (D-1131, D-1560) : en-tête, règle de sécurité, reprise, barre d'enregistrement, dernière étape. */
import { escapeXml as esc } from '../../../core/documents/xml';
import { FILES_IN_FIELD_MAX } from '../../../core/domain/link-fields';
import { FIELD_NOTES_MAX_BYTES, FIELD_PHOTO_MAX_CHARS, FIELD_PHOTOS_MAX } from '../../../core/domain/phone-notes';
import { hashOf } from '../form-files/page';

/** Prendre ou choisir des photos ; `what` : « de cette réserve ». */
export const pickers = (what: string): string => `<div class="row">
<label class="pick"><span>Prendre une photo</span><input type="file" accept="image/*" capture="environment" aria-label="Prendre une photo ${what}"></label>
<label class="pick"><span>Choisir des photos</span><input type="file" accept="image/*" multiple aria-label="Choisir des photos ${what}"></label>
</div>
<ul class="photos"></ul>`;
export const datalist = (id: string, values: readonly string[]): string => `<datalist id="${id}">${values.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;

export interface NotesPage {
  title: string;
  meta: string;
  script: string;
  style: string;
  /** Forme et fin de nom du fichier rendu. */
  format: string;
  extension: string;
  projectId: string;
  /** Où le navigateur garde ces notes. */
  placeKey: string;
  cardsMax: number;
  /** Autres attributs du formulaire, déjà échappés. */
  attributes?: string;
  /** Contenu du formulaire, déjà échappé. */
  body: string;
  /** Une carte vide de la liste : sa classe est `card`, son nom `card-name`. */
  card: string;
  /** Listes de noms proposés. */
  lists: string;
  /** Rubrique de Project OS où rapporter le fichier. */
  tab: string;
  /** Fin de la phrase « Project OS réunit les deux fichiers ». */
  joined: string;
  /** Ce qu'il faut savoir avant de continuer sur le téléphone. */
  next: string;
}

export function notesPage(p: NotesPage): string {
  const csp = `default-src 'none'; img-src blob: data:; script-src ${hashOf(p.script)}; style-src ${hashOf(p.style)}; base-uri 'none'; form-action 'none'`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<meta name="format-detection" content="telephone=no">
<title>${esc(p.title)}</title>
<style>${p.style}</style>
</head>
<body>
<main>
<header><h1>${esc(p.title)}</h1><p class="meta">${esc(p.meta)}</p></header>
<div class="blocked box" id="blocked"><p><strong>Ici, la page se lit mais ne se remplit pas.</strong></p>
<p>Sur Android : dans «&nbsp;Fichiers&nbsp;», touchez longuement le fichier, puis «&nbsp;Ouvrir avec&nbsp;» et «&nbsp;Chrome&nbsp;».</p>
<p>Sur iPhone : partagez le fichier, puis choisissez «&nbsp;Microsoft Edge&nbsp;» (application gratuite).</p></div>
<form id="form" data-format="${p.format}" data-extension=".${p.extension}" data-project="${esc(p.projectId)}" data-place-key="${esc(p.placeKey)}" data-photo-chars="${FIELD_PHOTO_MAX_CHARS}" data-photos="${FIELD_PHOTOS_MAX}" data-photos-each="${FILES_IN_FIELD_MAX}" data-weight="${FIELD_NOTES_MAX_BYTES - 5_000_000}" data-cards="${p.cardsMax}"${p.attributes ?? ''} novalidate autocomplete="off" hidden>
<p class="kept box" id="kept" role="status" hidden>Vos notes ont été reprises.</p>
${p.body}
<details class="box"><summary>Reprendre ou effacer</summary>
<p class="help">Reprendre un fichier déjà enregistré remplace ce qui est écrit ici.</p>
<div class="row"><label class="pick"><span>Reprendre un fichier</span><input type="file" id="resume"></label>
<button type="button" id="replace" class="primary" hidden>Remplacer mes notes par celles du fichier</button>
<button type="button" id="restart" data-armed="Toucher encore pour tout effacer">Tout effacer</button></div></details>
<div class="bar"><div class="elsewhere" id="elsewhere" role="alert" hidden><p class="warn">Cette page est ouverte deux fois, et l’autre a gardé des notes depuis. Ce que vous écrivez ici n’est plus gardé.</p>
<p class="help">Pour ne rien perdre, enregistrez les notes ici et dans l’autre page : Project OS réunit les deux fichiers${p.joined}.</p>
<div class="row"><button type="button" id="take" data-armed="Toucher encore">Prendre les notes de l’autre page</button><button type="button" id="mine" data-armed="Toucher encore">Garder celles d’ici</button></div></div><p class="warn" id="volatile" role="alert" hidden></p><p class="summary" id="summary" role="alert" hidden></p><button type="submit" class="primary">Enregistrer les notes</button><p class="help" id="state" role="status"></p></div>
</form>
<section id="done" class="done" hidden>
<h2 id="done-title" tabindex="-1">Dernière étape : rapportez le fichier</h2>
<p>Vos notes sont dans ce fichier, rangé avec les téléchargements du téléphone :</p>
<p class="file" id="file-name"></p>
<p>Copiez-le sur votre ordinateur, par câble ou par message. Dans Project OS, ouvrez «&nbsp;${esc(p.tab)}&nbsp;», puis «&nbsp;Noter avec un téléphone…&nbsp;».</p>
<p class="help">Taille : <span id="file-size"></span>. Gardez ces notes sur le téléphone jusqu’à leur import.${p.next}</p>
<p class="actions"><button type="button" class="primary" id="share" hidden>Envoyer le fichier</button> <button type="button" id="again">Enregistrer à nouveau</button> <button type="button" id="back">Continuer mes notes</button></p>
</section>
${p.lists}
<template id="card">${p.card}</template>
</main>
<script>${p.script}</script>
</body>
</html>
`;
}
