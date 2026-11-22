/**
 * BAO-9, étape R-2, relance 2 (D20, constat m5 ; détail d'affichage de `PhraseSettings.tsx`) — UC-25.
 * 1. Pendant la lecture des réglages, le champ « Texte » des deux panneaux d'envoi n'affiche ni la phrase du produit ni un
 *    texte provisoire comme si c'était la phrase réglée : il est vide et inactif ; un compte sans droit de lecture garde la
 *    phrase du produit ; un texte déjà modifié n'est jamais remplacé.
 * 2. Juste après un enregistrement réussi, le champ du réglage garde ce qui vient d'être écrit (réponse `{ body, rev }`)
 *    jusqu'au retour de la relecture, sans repasser par l'ancienne phrase.
 * Rendu statique (`react-dom/server`), aides pures et gardes de source.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MailPhrases } from '../../src/core/contracts/api/mailsend';
import { PhraseSettingsForm, minutesPhrasesRead, phrasesShown } from '../../src/renderer/components/send-by-mail/PhraseSettings';
import { shownBody } from '../../src/renderer/components/send-by-mail/phrase';
import { MinutesMailForm } from '../../src/renderer/features/mailsend/MinutesMailPanel';

const SOURCES = import.meta.glob(
  [
    '../../src/renderer/features/mailsend/MinutesMailPanel.tsx',
    '../../src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx',
    '../../src/renderer/components/send-by-mail/PhraseSettings.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/^\s*\/\/.*$/gm, '');
const src = (name: string) => strip(SOURCES[Object.keys(SOURCES).find((k) => k.endsWith(name))!]!);
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

type FormProps = Parameters<typeof MinutesMailForm>[0];
const base: FormProps = {
  meetingId: 'r1',
  meetingTitle: 'Comité 3',
  projectName: 'Refonte',
  projectCode: 'P-12',
  editable: true,
  routes: [{ kind: 'smtp', accountId: 'm1', label: 'Messagerie du projet — Boîte du projet (projet@exemple.test)' }],
  account: undefined,
  versions: [{ version: 2, publishedAt: '2026-11-18T10:00:00.000Z' }],
  minutes: 'published',
  onReload: () => undefined,
};
const bodyTag = (html: string) => /<textarea id="[^"]+-body"[^>]*>[\s\S]*?<\/textarea>/.exec(html)![0];
const bodyText = (tag: string) => unescape(/>([\s\S]*?)<\/textarea>$/.exec(tag)![1]!).replace(/^\n/, '');
const mail = (over: Partial<FormProps>) => bodyTag(renderToStaticMarkup(createElement(MinutesMailForm, { ...base, ...over })));

describe('m5 : le champ « Texte » attend la lecture des réglages (deux panneaux)', () => {
  it('lecture des réglages en cours : en lecture, distinct de « sans droit »', () => {
    // Première lecture pas encore revenue.
    expect(minutesPhrasesRead({ data: undefined, loading: true })).toEqual({ project: null, workspace: null, reading: true });
    // Sans droit de lecture (`callIfAllowed` rend `null`) : pas en lecture, phrase du produit.
    expect(minutesPhrasesRead({ data: null, loading: false })).toEqual({ project: null, workspace: null, reading: false });
    // Lecture en échec : pas en lecture non plus (phrase du produit, comme avant).
    expect(minutesPhrasesRead({ data: undefined, loading: false })).toEqual({ project: null, workspace: null, reading: false });
    // Compte sans droit pendant une relecture : `null` et lecture en cours, le champ n'attend pas (phrase du produit).
    expect(minutesPhrasesRead({ data: null, loading: true })).toEqual({ project: null, workspace: null, reading: false });
    // Relecture après un avis : les réglages déjà lus restent, le champ n'attend pas.
    const lus = { project: { body: 'P', rev: 1, updatedAt: null, updatedBy: null }, workspace: { body: 'E', rev: 1, updatedAt: null, updatedBy: null } };
    expect(minutesPhrasesRead({ data: lus, loading: true })).toEqual({ project: 'P', workspace: 'E', reading: false });
    expect(minutesPhrasesRead({ data: { project: null, workspace: lus.workspace }, loading: false })).toEqual({ project: null, workspace: 'E', reading: false });
  });

  it('messagerie du projet : pendant la lecture, champ vide et inactif (ni phrase du produit, ni texte provisoire)', () => {
    const tag = mail({ phrases: { project: null, workspace: null, reading: true } });
    expect(tag).toMatch(/disabled=""/);
    expect(bodyText(tag)).toBe('');
  });

  it('compte sans droit de lecture : la phrase du produit, champ actif, comme avant', () => {
    const tag = mail({ phrases: { project: null, workspace: null, reading: false } });
    expect(tag).not.toMatch(/disabled=""/);
    expect(bodyText(tag)).toContain('Vous trouverez ci-joint le compte rendu de la réunion « Comité 3 »');
    // Sans réglages passés du tout (essais d'avant) : la même chose.
    expect(mail({})).not.toMatch(/disabled=""/);
  });

  it('phrase réglée lue : champ actif, prérempli de la phrase réglée', () => {
    const tag = mail({ phrases: { project: 'Réglée : {{reunion}}', workspace: null, reading: false } });
    expect(tag).not.toMatch(/disabled=""/);
    expect(bodyText(tag)).toBe('Réglée : Comité 3');
  });

  it('un texte déjà modifié n’est jamais remplacé, même pendant une lecture', () => {
    expect(shownBody('Mon texte', 'Phrase du produit', true)).toBe('Mon texte');
    expect(shownBody('', 'Phrase du produit', true)).toBe('');
    expect(shownBody(null, 'Phrase du produit', true)).toBe('');
    expect(shownBody(null, 'Phrase du produit', false)).toBe('Phrase du produit');
  });

  it('les deux panneaux passent l’attente à `usePhraseBody` et rendent le champ inactif pendant la lecture (Q6)', () => {
    for (const panel of [src('MinutesMailPanel.tsx'), src('MicrosoftMeetingPanel.tsx')]) {
      expect(panel).toMatch(/usePhraseBody\(\s*minutesMailBody\([\s\S]*?\},\s*(?:props\.)?phrases\),\s*(?:props\.)?phrases\?{0,1}\.reading[^)]*\)/);
      expect(panel).toMatch(/<textarea id=\{`\$\{uid\}-body`\}[^>]*disabled=\{[^}]*reading[^}]*\}/);
    }
    expect(src('PhraseSettings.tsx')).toMatch(/export function useMinutesPhrases[\s\S]*?return minutesPhrasesRead\(q\)/);
  });
});

describe('réglage : après un enregistrement réussi, pas de retour à l’ancienne phrase', () => {
  const level = (body: string | null, rev: number) => ({ body, rev, updatedAt: body === null ? null : '2026-11-20T09:00:00.000Z', updatedBy: body === null ? null : 'Camille' });
  const lues: MailPhrases = { project: level('Ancienne {{reunion}}', 3), workspace: level('Espace {{projet}}', 5) };

  it('l’écriture revenue l’emporte sur les réglages lus tant que la relecture n’est pas plus récente', () => {
    const projet = phrasesShown(lues, 'project', { body: 'Nouvelle {{reunion}}', rev: 4 });
    expect(projet.project).toMatchObject({ body: 'Nouvelle {{reunion}}', rev: 4 });
    expect(projet.workspace).toEqual(lues.workspace);
    // Retrait du réglage : plus de phrase du projet.
    expect(phrasesShown(lues, 'project', { body: null, rev: 4 }).project).toMatchObject({ body: null, rev: 4 });
    // Espace.
    const espace = phrasesShown(lues, 'workspace', { body: 'Neuve', rev: 6 });
    expect(espace.workspace).toMatchObject({ body: 'Neuve', rev: 6 });
    expect(espace.project).toEqual(lues.project);
    // Relecture revenue (même révision ou plus récente) : les réglages lus.
    expect(phrasesShown(lues, 'project', { body: 'Nouvelle {{reunion}}', rev: 3 })).toBe(lues);
    expect(phrasesShown(lues, 'workspace', { body: 'Neuve', rev: 5 })).toBe(lues);
    expect(phrasesShown(lues, 'project', null)).toBe(lues);
  });

  it('le champ montre le texte écrit, jamais l’ancienne phrase', () => {
    const html = unescape(
      renderToStaticMarkup(
        createElement(PhraseSettingsForm, { level: 'project', phrases: phrasesShown(lues, 'project', { body: 'Nouvelle {{reunion}}', rev: 4 }), canSet: true, busy: false, error: null, notice: 'Phrase enregistrée.', onSave: () => undefined }),
      ),
    );
    expect(html).toContain('>Nouvelle {{reunion}}</textarea>');
    expect(html).not.toContain('Ancienne');
    expect(html).not.toContain('data-mailsend-phrase-newer');
  });

  it('l’écran garde la réponse de l’écriture et l’applique au formulaire', () => {
    const settings = src('PhraseSettings.tsx');
    expect(settings).toMatch(/const done =\s*props\.level === 'project'\s*\?\s*await callFor\(data\.account, 'mailsend\.setProjectPhrase'[^;]*:\s*await callFor\(data\.account, 'mailsend\.setWorkspacePhrase'/);
    expect(settings).toMatch(/setWritten\(\{ level: props\.level, projectId, \.\.\.done \}\)/);
    expect(settings).toMatch(/phrases=\{phrasesShown\(data\.phrases, props\.level, ownWrite\)\}/);
  });
});
