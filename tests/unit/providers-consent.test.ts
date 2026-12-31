/**
 * Accord par assistant et par genre de données (fiche `assistants-projet-admin` v8, §2.4, tranche T0 ; décision D6 = A
 * du propriétaire) : genres à clé stable, table figée des libellés des accords anciens, `consentCovers`. Tranche T3 :
 * `checkConsent`, `checkPreviewConsent` et genres écrits par `providers.enable` (`assistantConsentKinds`).
 */
import { describe, expect, it } from 'vitest';
import {
  ASK_ASSISTANTS,
  ASK_TASKS,
  ASSISTANTS,
  DATA_KINDS,
  DATA_KIND_LABELS,
  LEGACY_CONSENT_LABELS,
  CONSENT_ASSISTANTS,
  CONSENT_NOT_COVERED,
  CONSENT_RENEW,
  assistantConsentKinds,
  checkConsent,
  checkPreviewConsent,
  consentAssistants,
  consentCovers,
  consentKinds,
  requiredKinds,
  type StoredConsent,
} from '../../src/core/providers';

const OLD_LABEL = 'le texte du compte rendu que vous saisissez ou collez';
const CURRENT_LABEL = 'le texte du compte rendu que vous saisissez ou collez, ou la transcription que vous choisissez';
const FIXED_LABEL = 'des consignes fixes (ci-dessous), sans aucune autre donnée du projet';
const DATE_LABEL = 'la date de la réunion choisie, sinon la date du jour';

const legacy = (dataSent: string[]): StoredConsent => ({ by: 'Alix', at: '2026-10-01T00:00:00Z', destination: 'hors du poste', dataSent });
const current = (assistants: string[], kinds: string[]): StoredConsent => ({ ...legacy([]), assistants, kinds });

describe('genres de données à clé stable', () => {
  it('liste figée des clés de T0 (une clé n’est jamais retirée ni réutilisée) et un libellé par clé', () => {
    // D-354 : `portfolio.projects` et `portfolio.found` ajoutés en fin (assistant « Tous les projets »). `meeting.date` ajouté en
    // fin : date de la réunion choisie, jointe à « Réunion — actions » si l'accord la nomme.
    expect([...DATA_KINDS]).toEqual(['meeting.text', 'meeting.transcription', 'instructions.fixed', 'project.summary', 'project.items', 'methods.published', 'portfolio.projects', 'portfolio.found', 'meeting.date']);
    expect(Object.keys(DATA_KIND_LABELS).sort()).toEqual([...DATA_KINDS].sort());
    for (const k of DATA_KINDS) expect(DATA_KIND_LABELS[k].trim().length, k).toBeGreaterThan(0);
  });

  it('chaque tâche nomme des genres connus ; les tâches des assistants interrogés sont celles du catalogue', () => {
    for (const t of ASK_TASKS) {
      for (const k of [...t.kinds, ...(t.optional ?? []), ...Object.values(t.sources ?? {}).flat()]) expect(DATA_KINDS as readonly string[], `${t.key} : ${k}`).toContain(k);
    }
    expect(new Set(ASK_TASKS.map((t) => t.key)).size).toBe(ASK_TASKS.length);
    for (const a of ASK_ASSISTANTS) {
      for (const t of a.tasks) expect(ASK_TASKS.find((x) => x.key === t.key), t.key).toMatchObject({ assistant: a.kind, kinds: t.kinds });
    }
  });
});

describe('table figée des libellés des accords anciens', () => {
  it('contenu exact (aucune entrée modifiée, ajoutée ou retirée sans décision)', () => {
    expect(LEGACY_CONSENT_LABELS).toEqual({
      [OLD_LABEL]: ['meeting.text'],
      [CURRENT_LABEL]: ['meeting.text', 'meeting.transcription'],
      // D-1570 : libellé écrit depuis que le texte peut venir d’un fichier.
      [ASSISTANTS[0]!.dataSent[0]!]: ['meeting.text', 'meeting.transcription'],
      [FIXED_LABEL]: ['instructions.fixed'],
      [DATE_LABEL]: ['meeting.date'],
    });
    expect(Object.isFrozen(LEGACY_CONSENT_LABELS)).toBe(true);
  });

  it('les libellés que `providers.enable` écrit aujourd’hui pour un assistant sont tous traduits (un libellé changé sans la table casse cet essai)', () => {
    const labels = [...new Set(ASSISTANTS.flatMap((a) => a.dataSent))];
    for (const l of labels) expect(Object.keys(LEGACY_CONSENT_LABELS), l).toContain(l);
  });

  it('accord sans `assistants` → « Réunion — actions » seulement ; sans accord → aucun assistant', () => {
    expect(consentAssistants(legacy([CURRENT_LABEL]))).toEqual(['meeting-actions']);
    expect(consentAssistants(null)).toEqual([]);
    expect(consentAssistants(current(['project'], []))).toEqual(['project']);
  });

  it('libellé d’avant 11fc8be1 → texte seul ; libellé actuel → texte et transcription ; consignes → consignes ; inconnu → rien', () => {
    expect(consentKinds(legacy([OLD_LABEL]))).toEqual(['meeting.text']);
    expect(consentKinds(legacy([CURRENT_LABEL])).sort()).toEqual(['meeting.text', 'meeting.transcription']);
    expect(consentKinds(legacy([FIXED_LABEL]))).toEqual(['instructions.fixed']);
    expect(consentKinds(legacy(['un court message fixe lors du test de connexion', 'libellé inventé', 'constructor', '__proto__']))).toEqual([]);
    // Un accord nouveau (T3) porte ses genres : la table n'est plus lue.
    expect(consentKinds({ ...legacy([CURRENT_LABEL]), kinds: ['project.items'] })).toEqual(['project.items']);
  });
});

describe('consentCovers (fonction pure)', () => {
  const meetingAll = legacy([CURRENT_LABEL, FIXED_LABEL, 'un court message fixe lors du test de connexion']);
  const meetingOld = legacy([OLD_LABEL, FIXED_LABEL]);

  it('accord ancien (libellé actuel) : « Réunion — actions » couvert pour le texte et la transcription ; aucun autre assistant', () => {
    expect(consentCovers(meetingAll, 'meeting-actions', 'meeting.actions', 'text')).toBe(true);
    expect(consentCovers(meetingAll, 'meeting-actions', 'meeting.actions', 'transcription')).toBe(true);
    expect(consentCovers(meetingAll, 'project', 'project.question')).toBe(false);
    expect(consentCovers(meetingAll, 'administration', 'admin.question')).toBe(false);
  });

  it('accord ancien (libellé d’avant 11fc8be1) : texte couvert, transcription non couverte', () => {
    expect(consentCovers(meetingOld, 'meeting-actions', 'meeting.actions', 'text')).toBe(true);
    expect(consentCovers(meetingOld, 'meeting-actions', 'meeting.actions', 'transcription')).toBe(false);
  });

  it('faux pour un assistant non nommé, vrai pour un assistant nommé avec ses genres, faux s’il manque un genre', () => {
    const project = current(['project'], ['instructions.fixed', 'project.summary', 'project.items']);
    expect(consentCovers(project, 'project', 'project.question')).toBe(true);
    expect(consentCovers(project, 'project', 'project.status')).toBe(true);
    expect(consentCovers(project, 'meeting-actions', 'meeting.actions', 'text')).toBe(false);
    expect(consentCovers(project, 'administration', 'admin.question')).toBe(false);
    for (const missing of ['instructions.fixed', 'project.summary', 'project.items']) {
      const partial = current(['project'], ['instructions.fixed', 'project.summary', 'project.items'].filter((k) => k !== missing));
      expect(consentCovers(partial, 'project', 'project.question'), missing).toBe(false);
    }
    // Genres présents mais assistant non nommé.
    expect(consentCovers(current([], ['instructions.fixed', 'project.summary', 'project.items']), 'project', 'project.question')).toBe(false);
    expect(consentCovers(current(['administration'], ['instructions.fixed', 'methods.published']), 'administration', 'admin.question')).toBe(true);
  });

  it('prudence : tâche inconnue, tâche d’un autre assistant, source inconnue ou absente → faux ; sans accord → faux', () => {
    const all = current(['meeting-actions', 'project', 'administration'], [...DATA_KINDS]);
    expect(consentCovers(all, 'project', 'project.inconnue')).toBe(false);
    expect(consentCovers(all, 'project', 'admin.question')).toBe(false);
    expect(consentCovers(all, 'meeting-actions', 'meeting.actions')).toBe(false);
    expect(consentCovers(all, 'meeting-actions', 'meeting.actions', 'audio')).toBe(false);
    expect(consentCovers(all, 'project', 'project.question', 'text')).toBe(false);
    expect(consentCovers(null, 'project', 'project.question')).toBe(false);
    expect(consentCovers(all, 'meeting-actions', 'meeting.actions', 'transcription')).toBe(true);
  });

  it('genres exigés par demande', () => {
    expect(requiredKinds('meeting-actions', 'meeting.actions', 'text')).toEqual(['instructions.fixed', 'meeting.text']);
    expect(requiredKinds('administration', 'admin.question')).toEqual(['instructions.fixed', 'methods.published']);
    expect(requiredKinds('project', 'admin.question')).toBeNull();
  });
});

describe('tranche T3 : checkConsent, checkPreviewConsent, genres écrits par providers.enable', () => {
  const meetingAll = legacy([CURRENT_LABEL, FIXED_LABEL, 'un court message fixe lors du test de connexion']);
  const meetingTextOnly = legacy([OLD_LABEL, FIXED_LABEL]);
  /** Code et message d'un refus, `null` si la fonction passe. */
  const refusal = (f: () => unknown): { code: unknown; message: string; details: unknown } | null => {
    try {
      f();
      return null;
    } catch (e) {
      const x = e as { code?: unknown; message?: string; details?: unknown };
      return { code: x.code, message: x.message ?? '', details: x.details };
    }
  };

  it('assistants et genres d’un accord : cinq assistants connus ; genres de toutes les tâches et sources, ordre de DATA_KINDS', () => {
    expect([...CONSENT_ASSISTANTS].sort()).toEqual(['administration', 'meeting-actions', 'meeting-summary', 'portfolio', 'project']);
    expect(assistantConsentKinds('portfolio')).toEqual(['instructions.fixed', 'portfolio.projects', 'portfolio.found']);
    expect(assistantConsentKinds('meeting-actions')).toEqual(['meeting.text', 'meeting.transcription', 'instructions.fixed', 'meeting.date']);
    expect(assistantConsentKinds('project')).toEqual(['instructions.fixed', 'project.summary', 'project.items']);
    expect(assistantConsentKinds('administration')).toEqual(['instructions.fixed', 'methods.published']);
    expect(assistantConsentKinds('meeting-summary')).toEqual(['meeting.transcription', 'instructions.fixed']);
    expect(assistantConsentKinds('inconnu')).toBeNull();
  });

  it('genre facultatif : l’accord donné aujourd’hui le nomme ; un accord sans lui couvre toujours la demande', () => {
    const without = current(['meeting-actions'], ['meeting.text', 'meeting.transcription', 'instructions.fixed']);
    expect(consentCovers(without, 'meeting-actions', 'meeting.actions', 'text')).toBe(true);
    expect(checkPreviewConsent(without, { assistant: 'meeting-actions', task: 'meeting.actions' })).toEqual({ gaps: [] });
  });

  it('checkConsent : passe quand consentCovers est vrai ; VALIDATION avec message fixe sinon (sans source sur meeting.actions compris)', () => {
    expect(refusal(() => checkConsent(meetingAll, { assistant: 'meeting-actions', task: 'meeting.actions', source: 'transcription' }))).toBeNull();
    expect(refusal(() => checkConsent(meetingTextOnly, { assistant: 'meeting-actions', task: 'meeting.actions', source: 'text' }))).toBeNull();
    const noSource = refusal(() => checkConsent(meetingAll, { assistant: 'meeting-actions', task: 'meeting.actions' }));
    expect(noSource).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(CONSENT_NOT_COVERED) });
    const transcription = refusal(() => checkConsent(meetingTextOnly, { assistant: 'meeting-actions', task: 'meeting.actions', source: 'transcription' }));
    expect(transcription).toMatchObject({ code: 'VALIDATION', details: { reason: 'consent', missing: ['meeting.transcription'] } });
    expect(transcription!.message).toContain(DATA_KIND_LABELS['meeting.transcription']);
    expect(transcription!.message).toContain(CONSENT_RENEW);
    expect(refusal(() => checkConsent(null, { assistant: 'meeting-actions', task: 'meeting.actions', source: 'text' }))).toMatchObject({ code: 'VALIDATION' });
    expect(refusal(() => checkConsent(meetingAll, { assistant: 'project', task: 'project.question' }))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’est pas nommé/) });
    // Même verdict que consentCovers sur une grille de cas.
    const all = current(['meeting-actions', 'project', 'administration'], [...DATA_KINDS]);
    for (const c of [meetingAll, meetingTextOnly, all, current(['project'], ['instructions.fixed']), null]) {
      for (const [a, t, src] of [['meeting-actions', 'meeting.actions', 'text'], ['meeting-actions', 'meeting.actions', 'transcription'], ['meeting-actions', 'meeting.actions', undefined], ['project', 'project.status', undefined], ['administration', 'admin.question', undefined], ['project', 'admin.question', undefined]] as const) {
        expect(refusal(() => checkConsent(c, { assistant: a, task: t, source: src })) === null, `${a} ${t} ${src}`).toBe(consentCovers(c, a, t, src));
      }
    }
  });

  it('checkPreviewConsent : refus sans l’assistant, sans instructions.fixed, sans accord, tâche d’un autre assistant ; gaps exacts', () => {
    expect(checkPreviewConsent(meetingAll, { assistant: 'meeting-actions', task: 'meeting.actions' })).toEqual({ gaps: [] });
    expect(checkPreviewConsent(meetingTextOnly, { assistant: 'meeting-actions', task: 'meeting.actions' })).toEqual({ gaps: ['meeting.transcription'] });
    // Accord sans aucune source : les deux genres de source manquent, l'aperçu reste admis.
    expect(checkPreviewConsent(legacy([FIXED_LABEL]), { assistant: 'meeting-actions', task: 'meeting.actions' })).toEqual({ gaps: ['meeting.text', 'meeting.transcription'] });
    expect(checkPreviewConsent(current(['project'], ['instructions.fixed', 'project.summary', 'project.items']), { assistant: 'project', task: 'project.question' })).toEqual({ gaps: [] });
    // Sans consignes fixes : refus (genre fixe de la tâche).
    const noFixed = refusal(() => checkPreviewConsent(legacy([CURRENT_LABEL]), { assistant: 'meeting-actions', task: 'meeting.actions' }));
    expect(noFixed).toMatchObject({ code: 'VALIDATION', details: { missing: ['instructions.fixed'] } });
    // Assistant non nommé.
    expect(refusal(() => checkPreviewConsent(current(['project'], [...DATA_KINDS]), { assistant: 'meeting-actions', task: 'meeting.actions' }))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’est pas nommé/) });
    expect(refusal(() => checkPreviewConsent(null, { assistant: 'meeting-actions', task: 'meeting.actions' }))).toMatchObject({ code: 'VALIDATION' });
    expect(refusal(() => checkPreviewConsent(meetingAll, { assistant: 'project', task: 'meeting.actions' }))).toMatchObject({ code: 'VALIDATION' });
    expect(refusal(() => checkPreviewConsent(current(['project'], ['instructions.fixed', 'project.items']), { assistant: 'project', task: 'project.status' }))).toMatchObject({ details: { missing: ['project.summary'] } });
  });
});
