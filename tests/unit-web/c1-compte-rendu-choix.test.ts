/**
 * C1-COMPTE-RENDU-CHOIX (UC-32) : états et fonctions pures de l'onglet « Compte rendu » — choix du mode, texte parlé,
 * repères, pagination. Rendu statique ; le rendu complet est prouvé par l'e2e.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MeetingDetail, MinutesSourceInfo } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { ToastProvider } from '../../src/renderer/components/toast';
import { MinutesMode, disabledReason, draftBaseSentence, MODE_HINTS, MODE_LABELS } from '../../src/renderer/features/meetings/MinutesMode';
import { CONSERVATION_NOTE, marksList, marksSummary, markTime, pageOfPassages, pagesOf, PASSAGES_PER_PAGE, SpokenText } from '../../src/renderer/features/meetings/SpokenText';

(globalThis as unknown as { window: object }).window = {};

const point = (id: string, position: number, title: string) => ({ id, meetingId: 'm1', position, title, itemId: null, notes: '', uncertain: false, updatedAt: '', updatedBy: '' });
const meeting = { id: 'm1', projectId: 'p1', typeKey: 'reunion', ref: 'R-1', title: 'Copil', state: 'tenue', fields: {}, rev: 1, deletedAt: null } as unknown as Item;
const detail = (over: Partial<MeetingDetail> = {}): MeetingDetail =>
  ({
    meeting,
    meetingType: { key: 'copil', label: 'Copil', sections: [] },
    date: null,
    category: 'done',
    generalNotes: '',
    editable: { agenda: false, content: true },
    agenda: [point('a', 1, 'Accueil'), point('b', 2, 'Budget'), point('c', 3, 'Divers'), point('d', 4, 'Clôture')],
    participants: [],
    attachments: [],
    proposals: [],
    produced: [],
    minutesDraft: null,
    minutesVersions: [],
    ...over,
  }) as unknown as MeetingDetail;
const source = (over: Partial<MinutesSourceInfo> = {}): MinutesSourceInfo => ({
  meetingId: 'm1',
  team: false,
  chosenMode: 'transcription',
  defaultMode: null,
  effectiveMode: 'transcription',
  fallbackReason: null,
  isDefault: false,
  recordings: [{ recordingId: 'r1', fileName: 'comite.wav', transcriptId: 't1', version: 2, correctedFrom: 1, characters: 1234, segmentCount: 3, hasTimings: true }],
  selectedRecordingId: 'r1',
  marks: [{ agendaId: 'b', startMs: 125_000 }, { agendaId: 'a', startMs: 0 }],
  effect: { perPoint: [], unclassified: 0, tooLong: null },
  draftBase: null,
  ...over,
});
const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ToastProvider, null, el));

describe('fonctions pures', () => {
  it('résumé des repères : aucun repère → consigne ; un seul ; plusieurs ; sans point', () => {
    expect(marksSummary(0, 4)).toBe('Aucun repère de point : le texte est repris en un seul bloc non classé. Indiquez où chaque point commence.');
    expect(marksSummary(1, 4)).toBe('1 point sur 4 a un repère.');
    expect(marksSummary(2, 4)).toBe('2 points sur 4 ont un repère.');
    expect(marksSummary(0, 0)).toMatch(/pas de point à l’ordre du jour/);
  });
  it('instant, repères dans l’ordre du jour, pagination de 100 passages', () => {
    expect(markTime(0)).toBe('0:00');
    expect(markTime(125_000)).toBe('2:05');
    expect(markTime(3_725_000)).toBe('1:02:05');
    expect(marksList(detail().agenda, source().marks).map((m) => [m.label, m.startMs])).toEqual([['1. Accueil', 0], ['2. Budget', 125_000]]);
    const list = Array.from({ length: 250 }, (_, i) => i);
    expect(PASSAGES_PER_PAGE).toBe(100);
    expect(pagesOf(250)).toBe(3);
    expect(pagesOf(0)).toBe(1);
    expect(pageOfPassages(list, 2).map((x) => x.rank)).toEqual(Array.from({ length: 50 }, (_, i) => 200 + i));
    expect(pageOfPassages(list, 0)).toHaveLength(100);
  });
  it('choix grisés avec la raison dite : équipe, sans transcription, sans service d’IA', () => {
    expect(disabledReason('notes', source(), false)).toBeNull();
    expect(disabledReason('transcription', source(), false)).toBeNull();
    expect(disabledReason('transcription', source({ recordings: [] }), false)).toMatch(/Aucune transcription/);
    expect(disabledReason('ia', source(), false)).toMatch(/Aucun service d’IA n’est activé pour les résumés : c’est facultatif/);
    expect(disabledReason('ia', source(), true)).toBeNull();
    expect(disabledReason('notes', source({ team: true }), false)).toBeNull();
    expect(disabledReason('transcription', source({ team: true }), false)).toMatch(/Espace d’équipe/);
  });
  it('base du brouillon actuel', () => {
    expect(draftBaseSentence(source({ draftBase: { mode: 'transcription', spokenIncluded: true } }), true)).toBe('Le brouillon actuel a été préparé à partir du texte parlé.');
    expect(draftBaseSentence(source({ draftBase: { mode: 'notes', spokenIncluded: false } }), true)).toBe('Le brouillon actuel a été préparé à partir de vos notes.');
    expect(draftBaseSentence(source({ draftBase: { mode: 'notes', spokenIncluded: false } }), false)).toBeNull();
    expect(draftBaseSentence(source(), true)).toBeNull();
  });
});

describe('rendu statique', () => {
  it('le bloc de choix n’écrit rien à l’initialisation (aucune donnée : rien affiché) et le panneau reste rendable sans fenêtre', () => {
    expect(html(createElement(MinutesMode, { detail: detail(), onChanged: () => undefined }))).not.toContain('Comment préparer');
  });
  it('texte parlé : enregistrement retenu, état des repères, note de conservation, aucun jargon', () => {
    const out = html(createElement(SpokenText, { detail: detail(), source: source(), onChanged: () => undefined }));
    expect(out).toContain('Enregistrement retenu : comite.wav.');
    expect(out).toContain('1 234 caractères'.replace(' ', ' '));
    expect(out).toContain('corrigé à la main');
    expect(out).toContain('2 points sur 4 ont un repère.');
    expect(out).toContain('Retirer le repère');
    expect(out).toContain('durée de conservation des transcriptions ne l’efface pas');
    expect(CONSERVATION_NOTE).toContain('fait partie du compte rendu');
    expect(out).not.toMatch(/segment|empreinte|jeton|sha/i);
  });
  it('plusieurs enregistrements : un seul par compte rendu, dit ; sans repère de temps : dit', () => {
    const two = source({ recordings: [...source().recordings, { recordingId: 'r2', fileName: 'suite.wav', transcriptId: 't2', version: 1, correctedFrom: null, characters: 10, segmentCount: 1, hasTimings: false }] });
    expect(html(createElement(SpokenText, { detail: detail(), source: two, onChanged: () => undefined }))).toContain('Un seul enregistrement sert à un compte rendu.');
    const flat = source({ recordings: [{ ...source().recordings[0]!, hasTimings: false }], marks: [] });
    const out = html(createElement(SpokenText, { detail: detail(), source: flat, onChanged: () => undefined }));
    expect(out).toContain('aucun repère de temps');
    expect(out).toContain('Aucun repère de point');
  });
  it('libellés des trois choix', () => {
    expect(Object.values(MODE_LABELS)).toEqual(['Mes notes', 'Le texte parlé', 'Un résumé rédigé par une IA']);
    for (const h of Object.values(MODE_HINTS)) expect(h).not.toMatch(/segment|empreinte|jeton|\(s\)/i);
  });
});

/* ------------------------------------------------------------------ étape 2 : résumé par une IA */
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { NOT_KEPT_NOTICE, REACTIVATE_HINT, SUMMARY_LABEL, MinutesAiSummary, aiUnavailableReason, hasSummarySection, provenanceLine, summaryConnections, summarySectionBody } from '../../src/renderer/features/meetings/MinutesAiSummary';

const cfg = (over: Record<string, unknown>) =>
  ({ id: 'c1', label: 'Mon service', capability: 'assistant', enabled: true, consent: { by: 'A', at: 'x', destination: 'ce poste', dataSent: [], assistants: ['meeting-summary'], kinds: ['instructions.fixed', 'meeting.transcription'] }, ...over }) as unknown as ProviderConfig;

describe('résumé par une IA : fonctions pures', () => {
  it('connexions : activée, d’assistant, accord nommant « Réunion — résumé » ; accord de « Réunion — actions » seul : non', () => {
    const actionsOnly = cfg({ id: 'c2', consent: { by: 'A', at: 'x', destination: 'ce poste', dataSent: [], assistants: ['meeting-actions'], kinds: ['meeting.text', 'meeting.transcription', 'instructions.fixed'] } });
    expect(summaryConnections([cfg({}), actionsOnly, cfg({ id: 'c3', enabled: false }), cfg({ id: 'c4', capability: 'transcription' })])).toEqual([{ id: 'c1', label: 'Mon service' }]);
  });
  it('raisons de l’indisponibilité : équipe, sans service d’IA, sans transcription', () => {
    expect(aiUnavailableReason({ team: true, connections: 1, hasTranscript: true })).toMatch(/Espace d’équipe/);
    expect(aiUnavailableReason({ team: false, connections: 0, hasTranscript: true })).toBe('Aucun service d’IA n’est activé pour les résumés : c’est facultatif, voir « Services d’IA ».');
    expect(aiUnavailableReason({ team: false, connections: 1, hasTranscript: false })).toMatch(/Aucune transcription/);
    expect(aiUnavailableReason({ team: false, connections: 1, hasTranscript: true })).toBeNull();
  });
  it('provenance (assistant, modèle, destination, relecteur, date) et section reprise', () => {
    const line = provenanceLine({ model: 'modele-a', destination: 'api.exemple.invalid', by: 'Camille', at: '2026-10-28T09:00:00Z' });
    expect(line).toBe(`${SUMMARY_LABEL}. Assistant : Réunion — résumé ; modèle : modele-a ; destination : api.exemple.invalid ; repris par Camille le 28/10/2026.`);
    expect(summarySectionBody('  Ce qui a été dit\nX  ', line)).toBe(`Ce qui a été dit\nX\n\n${line}`);
    expect(hasSummarySection(detail())).toBe(false);
    expect(hasSummarySection(detail({ minutesDraft: { sections: [{ key: '_resume_ia', kind: 'free', title: 'T', body: '' }] } as never }))).toBe(true);
  });
});

describe('résumé par une IA : rendu statique', () => {
  const props = { detail: detail(), source: source({ chosenMode: 'ia', effectiveMode: 'ia' }), onChanged: () => undefined };
  it('grisé sans connexion, avec la raison et le chemin d’une connexion déjà activée', () => {
    const out = html(createElement(MinutesAiSummary, { ...props, connections: [] }));
    expect(out).toContain('data-ai-unavailable');
    expect(out).toContain('Aucun service d’IA n’est activé pour les résumés : c’est facultatif');
    expect(out).toContain('désactivez-la puis réactivez-la');
    expect(REACTIVATE_HINT).toContain('Réunion — résumé');
    expect(out).not.toContain('Voir ce qui serait envoyé');
  });
  it('disponible : seul « Voir ce qui serait envoyé » est proposé, avec la mention « non conservé » ; aucun envoi ni résumé affiché', () => {
    const out = html(createElement(MinutesAiSummary, { ...props, connections: [{ id: 'c1', label: 'Mon service' }] }));
    expect(out).toContain('Voir ce qui serait envoyé');
    expect(out).toContain(NOT_KEPT_NOTICE);
    expect(out).not.toContain('Envoyer');
    expect(out).not.toContain('data-ai-answer');
  });
  it('équipe : indisponible, sans chemin de réactivation', () => {
    const out = html(createElement(MinutesAiSummary, { ...props, source: source({ team: true }), connections: [{ id: 'c1', label: 'x' }] }));
    expect(out).toContain('Espace d’équipe');
    expect(out).not.toContain('désactivez-la');
  });
});
