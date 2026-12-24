/**
 * Un même aperçu pour tous les assistants : le texte lisible qui part, ce qui a été remplacé, les mots à majuscule restés en
 * clair surlignés et comptés. Composants rendus, corps de requête construits par le produit.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AskPreview, AssistantPreview } from '../../src/core/contracts/api/providers';
import { MASK_NOTICE_LIMIT, maskText } from '../../src/core/providers/anonymize';
import { meetingActionsRequest } from '../../src/core/providers/assistants';
import { chatBody } from '../../src/core/providers/protocols';
import { SummaryPreview } from '../../src/renderer/features/meetings/MinutesAiSummary';
import { AdminPreviewView } from '../../src/renderer/features/providers/AdminAssistantPanel';
import { ADMIN_INTRO, CAPITALS_NOTICE, FILL_INTRO, LOCAL_INTRO, MASKED_CHECK, MASKED_INTRO, sentTextOf } from '../../src/renderer/features/providers/anonymize-texts';
import { MeetingActionsPreview } from '../../src/renderer/features/providers/MeetingActionsPreview';
import { ExtractionSent } from '../../src/renderer/features/recordings/RecordingsPage';

const settings = { baseUrl: 'https://ia.example/v1', model: 'm' };
const bodyOf = (content: string, protocol: Parameters<typeof chatBody>[0] = 'openai') => JSON.stringify(chatBody(protocol, settings, { system: 'Consigne fixe.', messages: [{ role: 'user', content }], maxTokens: 100 }));
const request = (body: string) => ({ method: 'POST', url: 'https://ia.example/v1', headers: {}, body });
const config = (sendsOutside: boolean) => ({ id: 'c', label: 'C', providerLabel: 'P', model: 'm', destination: 'd', sendsOutside });
const ask = (kind: string, content: string, sendsOutside = true) =>
  ({ config: config(sendsOutside), assistant: { kind, label: kind }, dataKinds: [], sent: [], notSent: [], notices: ['Mention.'], size: 10, costs: '', request: request(bodyOf(content)) }) as unknown as AskPreview;
const html = (el: ReactElement) => renderToStaticMarkup(el);
const textOf = (markup: string) => markup.split(/<[^>]+>/).join('').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
const marked = (markup: string) => [...markup.matchAll(/<mark[^>]*>([^<]*)<\/mark>/g)].map((m) => m[1]);

describe('« Administration »', () => {
  it('en ligne : introduction prévue, texte lisible, nom inconnu surligné et compté', () => {
    const markup = html(createElement(AdminPreviewView, { preview: ask('administration', 'Question : que règle Nadège ?') }));
    expect(textOf(markup)).toContain(ADMIN_INTRO);
    expect(textOf(markup)).toContain(MASKED_CHECK);
    expect(marked(markup)).toEqual(['Nadège']);
    expect(textOf(markup)).toContain(CAPITALS_NOTICE(1));
  });

  it('sur ce poste : dit que rien n’est remplacé', () => {
    const markup = html(createElement(AdminPreviewView, { preview: ask('administration', 'Question : que règle Nadège ?', false) }));
    expect(textOf(markup)).toContain(LOCAL_INTRO);
    expect(marked(markup)).toEqual([]);
  });
});

describe('« Réunion — résumé »', () => {
  it('en ligne : le texte est lisible sans ouvrir la requête, nom inconnu surligné et compté', () => {
    const markup = html(createElement(SummaryPreview, { preview: ask('meeting-summary', 'La salle est prête.\nEnsuite, on relance Nadège.') }));
    expect(textOf(markup)).toContain(MASKED_INTRO);
    expect(textOf(markup)).toContain('La salle est prête.\nEnsuite, on relance Nadège.');
    expect(marked(markup)).toEqual(['Nadège']);
    expect(textOf(markup)).toContain(CAPITALS_NOTICE(1));
  });
});

describe('« Réunion — actions »', () => {
  const preview = (texts: string[]) => {
    const requests = texts.map((t) => request(JSON.stringify(chatBody('openai', settings, meetingActionsRequest(t, 100, 'Date du jour : 2026-12-24')))));
    return { config: config(true), assistant: { kind: 'meeting-actions', label: 'Réunion — actions' }, dataSent: ['le texte'], costs: '', size: 10, request: requests[0]!, requests } as unknown as AssistantPreview;
  };
  it('en ligne : le texte est lisible, nom inconnu surligné et compté', () => {
    const markup = html(createElement(MeetingActionsPreview, { preview: preview(['On relance Nadège.']) }));
    expect(textOf(markup)).toContain(MASKED_INTRO);
    expect(textOf(markup)).toContain('Date du jour : 2026-12-24\n\nCompte rendu :\n\nOn relance Nadège.');
    // Les mots des textes fixes ne sont pas comptés.
    expect(marked(markup)).toEqual(['Nadège']);
    expect(textOf(markup)).toContain(CAPITALS_NOTICE(1));
  });

  it('texte long : chaque partie qui part est montrée, dans le texte lisible et dans la requête', () => {
    const markup = html(createElement(MeetingActionsPreview, { preview: preview(['On relance Nadège.', 'On remercie Thibault.']) }));
    expect(marked(markup)).toEqual(['Nadège', 'Thibault']);
    expect(textOf(markup)).toContain('Partie 2 sur 2');
    const raw = textOf(markup.slice(markup.indexOf('<pre')));
    expect(raw).toContain('Nadège');
    expect(raw).toContain('Thibault');
  });
});

describe('« Réunion — actions » depuis une transcription', () => {
  it('même liste et même texte lisible que dans l’onglet « Assistant IA »', () => {
    const body = request(JSON.stringify(chatBody('openai', settings, meetingActionsRequest('On relance Nadège.', 100, 'Date de la réunion : 2026-12-18'))));
    const markup = html(createElement(ExtractionSent, { preview: { config: config(true), assistant: { kind: 'meeting-actions', label: '' }, dataSent: ['la date de la réunion choisie : 2026-12-18'], request: body, requests: [body] } as unknown as AssistantPreview }));
    expect(textOf(markup)).toContain('la date de la réunion choisie : 2026-12-18');
    expect(textOf(markup)).toContain('Date de la réunion : 2026-12-18\n\nCompte rendu :\n\nOn relance Nadège.');
    expect(marked(markup)).toContain('Nadège');
  });
});

describe('texte lisible d’une requête', () => {
  it.each(['openai-responses', 'claude-code'] as const)('protocole %s : le message de l’utilisateur est décodé du corps', (protocol) => {
    expect(sentTextOf(bodyOf('Question : que fait Personne 1 ?', protocol))).toBe('Question : que fait Personne 1 ?');
  });
});

describe('« Remplir un champ »', () => {
  it('l’introduction nomme ce qui part : élément, valeur actuelle, date du jour, consigne', () => {
    for (const part of ['le titre et l’état', 'la valeur actuelle du champ', 'la date du jour', 'votre consigne']) expect(FILL_INTRO).toContain(part);
  });
});

describe('ce que les deux phrases disent d’un prénom écrit seul', () => {
  it('est ce que fait le remplacement : à partir de quatre lettres, pour une personne connue', () => {
    const known = { people: [['Sophie Bernard'], ['Luc Roy']], amounts: [], wholeNames: ['Marc Lefebvre'] };
    expect(maskText('Sophie, puis Bernard, puis Luc et Roy, puis Marc.', known).text).toBe('Personne 1, puis Personne 2, puis Luc et Roy, puis Marc.');
    for (const said of [MASKED_CHECK, MASK_NOTICE_LIMIT]) {
      expect(said).toMatch(/prénom/);
      expect(said).toMatch(/quatre lettres/);
      expect(said).toMatch(/nom entier seulement/);
      // Phrases courtes : vingt-cinq mots au plus.
      for (const s of said.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) expect(s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, s).toBeLessThanOrEqual(25);
    }
    expect(MASKED_CHECK).not.toMatch(/un prénom écrit seul[^.]*ne sont pas reconnus/);
  });
});
