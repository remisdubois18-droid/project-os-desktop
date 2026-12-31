/**
 * « Accueil au téléphone » (D-1406) : un seul fichier `.html` à ouvrir dans le navigateur d'un téléphone, à la porte, sans réseau ni Project OS. Il
 * rend un fichier d'arrivées (`.posaccueil`). Mêmes interdits que les autres pages à emporter : textes échappés, rien d'autre que le style et le
 * script d'ici. La page porte des noms, jamais une adresse de courriel.
 */
import { escapeXml as esc } from '../../../core/documents/xml';
import { DOOR_ADDED_MAX, DOOR_COMPANIONS_MAX, DOOR_FORMAT, DOOR_NAME_MAX, type DoorSheet } from '../../../core/guests/door';
import { hashOf } from '../form-files/page';
import { DOOR_SCRIPT } from './door-script';
import { DOOR_STYLE } from './door-style';

type Guest = DoorSheet['guests'][number];
const number = (what: string, value: number, label: string, off = false): string =>
  `<label class="with"><span aria-hidden="true">avec</span><input type="number" ${what} inputmode="numeric" min="0" max="${DOOR_COMPANIONS_MAX}" step="1" value="${value}" aria-label="${esc(label)}"${off ? ' disabled' : ''}></label>`;

/** `pageId` : propre à chaque page enregistrée ; ouverte deux fois dans le même navigateur, elle se retrouve. */
export function doorPage(s: DoorSheet, pageId: string): string {
  const { asks } = s;
  const row = (g: Guest): string => {
    const about = [g.organisation && `<span class="about">${esc(g.organisation)}</span>`, g.note && esc(g.note)].filter(Boolean).join(' · ');
    return `<li class="guest" data-id="${esc(g.id)}" data-was="${g.companions}"${g.expected ? ' data-expected' : ''}${g.present ? ' data-already' : ''}><label class="who"><input type="checkbox"${g.present ? ' checked disabled' : ''}><span class="text"><strong>${esc(g.name)}</strong>${about ? `<span class="small">${about}</span>` : ''}</span></label>${asks.companions ? number('class="count"', g.companions, `Accompagnants : ${g.name}`, g.present) : ''}</li>`;
  };
  const [here, others] = [s.guests.filter((g) => g.expected), s.guests.filter((g) => !g.expected)];
  const list = (id: string, title: string, rows: Guest[]): string => `<section class="group" id="${id}" aria-labelledby="${id}-title"${rows.length === 0 ? ' hidden' : ''}><h2 id="${id}-title">${title}</h2><ul class="guests">${rows.map(row).join('\n')}</ul></section>`;
  const csp = `default-src 'none'; script-src ${hashOf(DOOR_SCRIPT)}; style-src ${hashOf(DOOR_STYLE)}; base-uri 'none'; form-action 'none'`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<meta name="format-detection" content="telephone=no">
<title>Accueil : ${esc(s.projectName)}</title>
<style>${DOOR_STYLE}</style>
</head>
<body>
<main>
<header><h1>Accueil</h1><p class="meta">${esc(s.projectName)}</p></header>
<div class="blocked box" id="blocked"><p><strong>Ici, la page se lit mais ne se remplit pas.</strong></p>
<p>Sur Android : dans «&nbsp;Fichiers&nbsp;», touchez longuement le fichier, puis «&nbsp;Ouvrir avec&nbsp;» et «&nbsp;Chrome&nbsp;».</p>
<p>Sur iPhone : partagez le fichier, puis choisissez «&nbsp;Microsoft Edge&nbsp;» (application gratuite).</p></div>
<form id="form" data-format="${DOOR_FORMAT}" data-project="${esc(s.projectId)}" data-name="${esc(s.projectName)}" data-place-key="${esc(`${s.projectId}/${pageId}`)}" data-added="${DOOR_ADDED_MAX}" data-most="${DOOR_COMPANIONS_MAX}" novalidate autocomplete="off" hidden>
<div class="find"><label class="label" for="search">Chercher un nom</label><input type="search" id="search" enterkeyhint="search">
<p class="count-line"><strong id="total" role="status"></strong><label class="only"><input type="checkbox" id="only"> Cacher les personnes arrivées</label></p></div>
<section class="group" id="extra" aria-labelledby="extra-title" hidden><h2 id="extra-title">Ajoutées à l’accueil</h2><ul class="guests"></ul></section>
${list('expected', 'Attendues', here)}
${list('others', 'Autres invités', others)}
<p class="meta" id="nobody" hidden>Personne de ce nom sur la liste.</p>
${s.left > 0 ? `<p class="meta">${s.left} de plus dans Project OS.</p>` : ''}
${
  asks.add
    ? `<section aria-labelledby="add-title" class="box"><h2 id="add-title">Une personne qui n’est pas sur la liste</h2>
<div class="field"><label class="label" for="new-name">Nom</label><input type="text" id="new-name" maxlength="${DOOR_NAME_MAX}"><p class="error" id="new-error" hidden>Écrivez son nom.</p></div>
${asks.organisation ? `<div class="field"><label class="label" for="new-organisation">Organisation</label><input type="text" id="new-organisation" maxlength="${DOOR_NAME_MAX}"></div>` : ''}
${asks.companions ? `<div class="field"><label class="label" for="new-count">Personnes qui l’accompagnent</label><input type="number" id="new-count" inputmode="numeric" min="0" max="${DOOR_COMPANIONS_MAX}" step="1" value="0"></div>` : ''}
<p class="row"><button type="button" id="add">Noter son arrivée</button></p></section>`
    : ''
}
<details class="box"><summary>Reprendre ou effacer</summary>
<p class="help">Reprendre un fichier déjà enregistré ajoute ses arrivées à celles d’ici.</p>
<div class="row"><label class="pick"><span>Reprendre un fichier</span><input type="file" id="resume"></label>
<button type="button" id="restart" data-armed="Toucher encore pour tout effacer">Tout effacer</button></div></details>
<div class="bar"><p class="warn" id="volatile" role="alert" hidden></p><p class="summary" id="summary" role="alert" hidden></p><button type="submit" class="primary">Enregistrer les arrivées</button><p class="help" id="state" role="status"></p></div>
</form>
<section id="done" class="done box" hidden>
<h2 id="done-title" tabindex="-1">Dernière étape : rapportez le fichier</h2>
<p>Les arrivées sont dans ce fichier, rangé avec les téléchargements du téléphone :</p>
<p class="file" id="file-name"></p>
<p>Copiez-le sur votre ordinateur, par câble ou par message. Dans Project OS, ouvrez «&nbsp;Invités et programme&nbsp;», «&nbsp;Accueil&nbsp;», puis «&nbsp;Accueil au téléphone…&nbsp;».</p>
<p class="help">Cette page porte les noms des invités. Une fois les arrivées reprises, revenez à l’accueil et ouvrez «&nbsp;Reprendre ou effacer&nbsp;»&nbsp;: touchez «&nbsp;Tout effacer&nbsp;», puis supprimez les fichiers du téléphone.</p>
<p class="actions"><button type="button" class="primary" id="share" hidden>Envoyer le fichier</button> <button type="button" id="again">Enregistrer à nouveau</button> <button type="button" id="back">Continuer l’accueil</button></p>
</section>
<template id="guest"><li class="guest"><span class="who"><span class="text"><strong></strong><span class="small about"></span></span></span>${asks.companions ? number('class="count"', 0, 'Accompagnants') : ''}<button type="button" class="quiet remove" data-armed="Toucher encore">Retirer</button></li></template>
</main>
<script>${DOOR_SCRIPT}</script>
</body>
</html>
`;
}
