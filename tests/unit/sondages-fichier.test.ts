/**
 * SONDAGES, tranche 4 — réponse par fichier, nominatif seulement (résultat attendu 17 de la fiche) : format propre, schéma
 * strict, version, bornes, aucun identifiant interne ; lecture prudente d'un fichier venu d'ailleurs.
 */
import { describe, expect, it } from 'vitest';
import {
  SURVEY_FILE_MAX_BYTES,
  SURVEY_FORM_FORMAT,
  SURVEY_RESPONSE_FORMAT,
  buildFormFile,
  buildResponseFile,
  fromTemplate,
  invitationText,
  parseFormFile,
  parseResponseFile,
} from '../../src/core/surveys';

const Q = fromTemplate('satisfaction');
const KEY = '01990000-0000-7000-8000-00000000abcd';
const NONCE = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';
const formText = buildFormFile({ mode: 'named', formKey: KEY, questionnaire: Q });
const form = (() => {
  const r = parseFormFile(formText);
  if (!r.ok) throw new Error('fichier d’essai illisible');
  return r.file;
})();

describe('SONDAGES — fichier de questionnaire', () => {
  it('format, version, clé du formulaire et questionnaire — rien d’autre', () => {
    const raw = JSON.parse(formText) as Record<string, unknown>;
    expect(Object.keys(raw).sort()).toEqual(['formKey', 'format', 'questionnaire', 'version']);
    expect(raw).toMatchObject({ format: SURVEY_FORM_FORMAT, version: 1, formKey: KEY });
    expect(form.questionnaire).toEqual(Q);
    // Aucun identifiant interne : ni projet, ni sondage, ni compte, ni poste, ni auteur.
    expect(formText).not.toMatch(/projectId|surveyId|"id"|accountId|station|createdBy|updatedBy/);
  });

  it('un sondage anonyme n’a pas de fichier de questionnaire', () => {
    expect(() => buildFormFile({ mode: 'anonymous', formKey: KEY, questionnaire: Q })).toThrow(/anonyme/);
  });

  it.each([
    ['pas du JSON', 'ceci n’est pas un fichier'],
    ['un tableau', '[]'],
    ['version inconnue', JSON.stringify({ ...JSON.parse(formText), version: 2 })],
    ['autre format', JSON.stringify({ ...JSON.parse(formText), format: 'autre' })],
    ['clé inconnue', JSON.stringify({ ...JSON.parse(formText), projectId: 'x' })],
    ['clé interdite', formText.replace('"questionnaire"', '"__proto__": {}, "questionnaire"')],
    ['type de question interdit', formText.replace('"type": "boolean"', '"type": "person"')],
    ['valeur par défaut', formText.replace('"type": "boolean"', '"type": "boolean", "defaultValue": true')],
    ['caractère nul', formText.replace('Satisfaction', 'Satis\\u0000faction')],
    ['clé de formulaire mal formée', formText.replace(KEY, '../../etc/passwd')],
  ])('lecture refusée : %s', (_name, text) => {
    const r = parseFormFile(text);
    expect(r.ok).toBe(false);
  });

  it('trop volumineux : refusé sans être analysé ; aucun message ne recopie une valeur lue', () => {
    const big = parseFormFile(`{"x":"${'a'.repeat(SURVEY_FILE_MAX_BYTES)}"}`);
    expect(big).toEqual({ ok: false, message: expect.stringContaining('trop volumineux') });
    const secret = 'VALEUR-LUE-DANS-LE-FICHIER';
    for (const text of [`{"format":"${secret}"}`, formText.replace('"version": 1', `"version": "${secret}"`), `${secret}`]) {
      const r = parseFormFile(text);
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toContain(secret);
    }
  });
});

describe('SONDAGES — fichier de réponse', () => {
  const answers = { note: 4, duree: true, commentaire: 'Bien menée' };

  it('clé du formulaire, valeur à usage unique, nom, réponses contrôlées par le questionnaire reçu', () => {
    const built = buildResponseFile({ form, nonce: NONCE, respondentName: '  Ana Dupont ', answers });
    if (!built.ok) throw new Error('réponse refusée');
    const raw = JSON.parse(built.text) as Record<string, unknown>;
    expect(Object.keys(raw).sort()).toEqual(['answers', 'formKey', 'format', 'nonce', 'respondentName', 'version']);
    expect(raw).toMatchObject({ format: SURVEY_RESPONSE_FORMAT, version: 1, formKey: KEY, nonce: NONCE, respondentName: 'Ana Dupont', answers });
    const read = parseResponseFile(built.text);
    expect(read).toMatchObject({ ok: true, file: { formKey: KEY, nonce: NONCE, respondentName: 'Ana Dupont', answers } });
  });

  it('réponse invalide ou sans nom : aucun fichier', () => {
    expect(buildResponseFile({ form, nonce: NONCE, respondentName: 'Ana', answers: { duree: true } })).toMatchObject({ ok: false });
    expect(buildResponseFile({ form, nonce: NONCE, respondentName: 'Ana', answers: { note: 9 } })).toMatchObject({ ok: false });
    expect(buildResponseFile({ form, nonce: NONCE, respondentName: '   ', answers })).toMatchObject({ ok: false });
    expect(buildResponseFile({ form, nonce: NONCE, respondentName: 'Ana', answers: { ...answers, nom: 'x' } })).toMatchObject({ ok: false });
  });

  it.each([
    ['fichier de questionnaire donné pour une réponse', formText],
    ['sans valeur à usage unique', (t: string) => t.replace(/\s*"nonce": "[^"]+",/, '')],
    ['clé inconnue', (t: string) => t.replace('"nonce"', '"surveyId": "x", "nonce"')],
    ['nom vide', (t: string) => t.replace('"Ana"', '"   "')],
    ['clé interdite dans les réponses', (t: string) => t.replace('"note": 4', '"constructor": 1, "note": 4')],
  ])('lecture refusée : %s', (_name, change) => {
    const built = buildResponseFile({ form, nonce: NONCE, respondentName: 'Ana', answers });
    if (!built.ok) throw new Error('réponse refusée');
    const text = typeof change === 'string' ? change : change(built.text);
    expect(text).not.toBe(typeof change === 'string' ? '' : built.text);
    expect(parseResponseFile(text).ok).toBe(false);
  });
});

describe('SONDAGES — invitation prête à copier', () => {
  it('formats existants des communications ; rien n’est envoyé ; aucun identifiant', () => {
    const text = invitationText('Réunion de mai', 'text');
    expect(text.text).toContain('« Réunion de mai »');
    expect(text.text).toContain('Répondre à un questionnaire reçu');
    expect(text.text).toContain('nominative');
    expect(text.html).toBeNull();
    expect(invitationText('Réunion de mai', 'mail').text.startsWith('Objet : Sondage : Réunion de mai')).toBe(true);
    const rich = invitationText('A <b>B</b>', 'rich');
    expect(rich.html).toContain('A &lt;b&gt;B&lt;/b&gt;');
    expect(JSON.stringify([text, rich])).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });
});
