/**
 * Formulaire en une page à ouvrir dans un navigateur (D-703) : un seul fichier `.html`, qui marche sans réseau et sans Project OS. La personne
 * répond, la page enregistre un fichier de réponse (`.posreponse`, le même que celui d'un sondage), que la personne renvoie.
 *
 * Tous les textes du formulaire sont échappés. La page s'interdit tout le reste : `default-src 'none'`, seuls le style et le script d'ici, reconnus
 * à leur empreinte, sont acceptés. Une page modifiée en route ne peut donc rien charger ni envoyer par ce script.
 */
import { createHash } from 'node:crypto';
import type { FormPageLook } from '../../../core/contracts/api/forms';
import { escapeXml as esc } from '../../../core/documents/xml';
import { LONGTEXT_MAX } from '../../../core/domain/fields';
import { layoutSections } from '../../../core/domain/method-model';
import { SURVEY_FILE_NAME_MAX, SURVEY_RESPONSE_FORMAT, questionFields, type Questionnaire, type SurveyQuestion } from '../../../core/surveys';
import { PAGE_SCRIPT } from './script';
import { PAGE_STYLES } from './style';

/** Formulaire à écrire : la clé qui fera reconnaître la réponse, et les questions. */
export interface FormSheet {
  formKey: string;
  questionnaire: Questionnaire;
}

/** Au-delà, une liste à dérouler tient mieux que des boutons. */
const RADIO_MAX = 7;
/** Empreinte d'un style ou d'un script, pour la règle de sécurité de la page. */
export const hashOf = (text: string): string => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
const paragraphs = (text: string, className: string): string => (text.trim() === '' ? '' : `<p class="${className}">${esc(text.trim())}</p>`);

const choice = (kind: 'radio' | 'checkbox', name: string, value: string, label: string, required: boolean): string =>
  `<label class="choice"><input type="${kind}" name="${name}" value="${esc(value)}"${required ? ' required' : ''}><span>${esc(label)}</span></label>`;

/** Zone de saisie d'une question ; `group` : plusieurs boutons sous un même intitulé. */
function control(q: SurveyQuestion, id: string): { html: string; group: boolean; clear: boolean } {
  const f = q.field;
  const required = f.required === true;
  const common = `id="${id}" name="${id}" aria-describedby="${id}-help ${id}-error"${required ? ' required' : ''}`;
  const radios = (values: readonly { key: string; label: string }[], className = 'choices') => ({
    html: `<div class="${className}">${values.map((v) => choice('radio', id, v.key, v.label, required)).join('')}</div>`,
    group: true,
    clear: !required,
  });
  const single = (html: string) => ({ html, group: false, clear: false });
  switch (f.type) {
    case 'text':
      return single(`<input type="text" ${common} maxlength="${f.max ?? 500}">`);
    case 'longtext':
      return single(`<textarea ${common} rows="5" maxlength="${f.max ?? LONGTEXT_MAX}"></textarea>`);
    case 'date':
      return single(`<input type="date" ${common} min="1900-01-01" max="2999-12-31">`);
    case 'number': {
      if (q.display === 'scale') {
        const steps = Array.from({ length: f.max! - f.min! + 1 }, (_, i) => String(f.min! + i));
        return radios(steps.map((n) => ({ key: n, label: n })), 'choices scale');
      }
      return single(`<input type="number" step="any" ${common}${f.min === undefined ? '' : ` min="${f.min}"`}${f.max === undefined ? '' : ` max="${f.max}"`}>`);
    }
    case 'boolean':
      return radios([{ key: 'oui', label: 'Oui' }, { key: 'non', label: 'Non' }], 'choices line');
    case 'enum': {
      const options = f.options ?? [];
      if (options.length <= RADIO_MAX) return radios(options);
      return single(`<select ${common}><option value="">Choisir…</option>${options.map((o) => `<option value="${esc(o.key)}">${esc(o.label)}</option>`).join('')}</select>`);
    }
    case 'multienum':
      return { html: `<div class="choices">${(f.options ?? []).map((o) => choice('checkbox', id, o.key, o.label, false)).join('')}</div>`, group: true, clear: false };
  }
}

function limits(q: SurveyQuestion): string {
  const { type, min, max } = q.field;
  const fr = (n: number) => String(n).replace('.', ',');
  if (type === 'multienum') return 'Plusieurs réponses possibles.';
  if (type !== 'number' || q.display === 'scale') return '';
  if (min !== undefined && max !== undefined) return `Entre ${fr(min)} et ${fr(max)}.`;
  return min !== undefined ? `${fr(min)} au moins.` : max !== undefined ? `${fr(max)} au plus.` : '';
}

const mark = (required: boolean): string => (required ? ' <span class="must">(obligatoire)</span>' : '');

function question(q: SurveyQuestion, id: string): string {
  const f = q.field;
  const { html, group, clear } = control(q, id);
  const help = [f.description?.trim(), limits(q)].filter(Boolean).join(' ');
  const required = f.required === true;
  // Posée selon une autre réponse (D-970) : le script la montre quand il le faut.
  const when = q.askIf ? ` data-when="${esc(q.askIf.key)}" data-in="${esc(JSON.stringify(q.askIf.in))}" hidden` : '';
  const attrs = `class="question" data-key="${esc(f.key)}" data-type="${f.type}"${required ? ' data-required' : ''}${when}`;
  const notes = `<p class="help" id="${id}-help"${help ? '' : ' hidden'}>${esc(help)}</p>`;
  const error = `<p class="error" id="${id}-error" hidden></p>`;
  if (!group) return `<div ${attrs}><label class="label" for="${id}">${esc(f.label)}${mark(required)}</label>${notes}<div class="answer">${html}${error}</div></div>`;
  const reset = clear ? '<button type="button" class="clear" hidden>Effacer le choix</button>' : '';
  return `<fieldset ${attrs} aria-describedby="${id}-help ${id}-error"><legend class="label">${esc(f.label)}${mark(required)}</legend>${notes}<div class="answer">${html}${reset}${error}</div></fieldset>`;
}

const NAME_QUESTION = `<div class="question" data-type="text" data-required><label class="label" for="name">Votre nom${mark(true)}</label><p class="help" id="name-help">Prénom et nom, pour savoir qui répond.</p><div class="answer"><input type="text" id="name" name="name" autocomplete="name" maxlength="${SURVEY_FILE_NAME_MAX}" aria-describedby="name-help name-error" required><p class="error" id="name-error" hidden></p></div></div>`;

/** `preview` : la même page, montrée avant l'envoi (D-971). Elle s'essaie, mais n'enregistre rien et ne garde rien. */
export function formPage({ formKey, questionnaire: q }: FormSheet, look: FormPageLook = 'sheet', { preview = false }: { preview?: boolean } = {}): string {
  const style = PAGE_STYLES[look];
  const byKey = new Map(q.questions.map((x) => [x.field.key, x]));
  let n = 0;
  const sections = layoutSections(questionFields(q.questions), q.layout).map((s) => {
    const inside = s.fields.map((f) => question(byKey.get(f.key)!, `q${++n}`)).join('\n');
    return s.label === null ? inside : `<section><h2>${esc(s.label)}</h2>${paragraphs(s.description ?? '', 'help')}\n${inside}</section>`;
  });
  const csp = `default-src 'none'; script-src ${hashOf(PAGE_SCRIPT)}; style-src ${hashOf(style)}; base-uri 'none'; form-action 'none'`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<title>${esc(q.title)}</title>
<style>${style}</style>
</head>
<body>
${preview ? '<p class="preview" role="note">Aperçu : la page telle que la personne la verra. Essayez-la, rien n’est enregistré.</p>\n' : ''}<main>
<header>
<h1>${esc(q.title)}</h1>
${paragraphs(q.intro, 'intro')}
${paragraphs(q.info, 'info')}
</header>
<p class="blocked" id="blocked">Cette page ne peut pas fonctionner ici. Enregistrez-la sur votre ordinateur, puis ouvrez-la avec votre navigateur (Edge, Chrome, Firefox ou Safari).</p>
<form id="form" data-form="${esc(formKey)}" data-format="${SURVEY_RESPONSE_FORMAT}" data-title="${esc(q.title)}" novalidate autocomplete="off"${preview ? ' data-preview' : ''} hidden>
<p class="kept" id="kept" role="status" hidden>Vos réponses ont été reprises. <button type="button" id="restart">Tout effacer</button></p>
${NAME_QUESTION}
${sections.join('\n')}
<p class="summary" id="summary" role="alert" hidden></p>
<div class="actions"><button type="submit" class="primary">Enregistrer ma réponse</button>
<p class="help">Un fichier est enregistré sur votre appareil. Rien n’est envoyé tout seul.</p></div>
</form>
<section id="done" class="done" hidden>
<h2 id="done-title" tabindex="-1">Dernière étape : renvoyez le fichier</h2>
<p>Votre réponse est dans ce fichier, rangé avec vos téléchargements :</p>
<p class="file" id="file-name"></p>
<p>Joignez-le à un message pour la personne qui vous a envoyé ce formulaire.</p>
<p class="actions"><button type="button" class="primary" id="again">Enregistrer à nouveau le fichier</button> <button type="button" id="back">Modifier mes réponses</button></p>
</section>
</main>
<script>${PAGE_SCRIPT}</script>
</body>
</html>
`;
}
