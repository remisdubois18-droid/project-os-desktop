/**
 * BAO-9, relance D-264/D-265, étape R-1 (UC-25, UC-32) — texte prérempli d'une phrase type, modifiable, dans les deux
 * panneaux d'envoi de la réunion (« Envoyer le compte rendu (messagerie du projet) » et « Outlook », Q6 : la même).
 * Rendu statique (`react-dom/server`), règle « texte touché » (pure) et gardes de source. Les clics sur le produit
 * construit sont à l'e2e (`tests/e2e/bao9-phrase-type.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it } from 'vitest';
import { minutesMailBody, type SendRoute } from '../../src/core/connectors/send-choice';
import { PhraseRestore, shownBody } from '../../src/renderer/components/send-by-mail/phrase';
import { MinutesMailForm } from '../../src/renderer/features/mailsend/MinutesMailPanel';

const SOURCES = import.meta.glob(['../../src/renderer/features/mailsend/MinutesMailPanel.tsx', '../../src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx', '../../src/renderer/components/send-by-mail/phrase.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const panel = strip(SOURCES['../../src/renderer/features/mailsend/MinutesMailPanel.tsx']!);
const outlook = strip(SOURCES['../../src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx']!);
const phrase = strip(SOURCES['../../src/renderer/components/send-by-mail/phrase.tsx']!);

const smtp: SendRoute = { kind: 'smtp', accountId: 'm1', label: 'Messagerie du projet — Boîte du projet (projet@exemple.test)' };
const versions = [
  { version: 2, publishedAt: '2026-11-18T10:00:00.000Z' },
  { version: 1, publishedAt: '2026-11-10T10:00:00.000Z' },
];
type FormProps = Parameters<typeof MinutesMailForm>[0];
const base: FormProps = { meetingId: 'r1', meetingTitle: 'Comité 3', projectName: 'Refonte', projectCode: 'P-12', editable: true, routes: [smtp], versions, minutes: 'published', onReload: () => undefined };
const form = (over: Partial<FormProps> = {}) => renderToStaticMarkup(createElement(MinutesMailForm, { ...base, ...over }));
const textarea = (html: string) => /<textarea id="[^"]+-body"[^>]*>([\s\S]*?)<\/textarea>/.exec(html)?.[1] ?? null;
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

describe('panneau « messagerie du projet » : texte prérempli', () => {
  it('le champ « Texte » porte la phrase type aux vraies valeurs, la dernière version publiée citée', () => {
    const body = textarea(form());
    expect(body).not.toBeNull();
    expect(unescape(body!).replace(/^\n/, '')).toBe(
      'Bonjour,\n\nVous trouverez ci-joint le compte rendu de la réunion « Comité 3 » (version 2 publiée le 18/11/2026), projet P-12 — Refonte.\n\nBonne lecture.',
    );
    expect(form()).toContain('data-send-mail-phrase="type"');
    expect(form()).toContain('Texte prérempli d’une phrase type, modifiable avant l’aperçu.');
    // Non touché : pas de « Reprendre la phrase type ».
    expect(form()).not.toContain('Reprendre la phrase type');
  });

  it('le texte n’est plus vide : seule l’absence de destinataire bloque l’aperçu', () => {
    const html = form();
    expect(html).not.toContain('Le texte du message est vide.');
    expect(html).toContain('Saisissez au moins un destinataire (adresse complète).');
  });

  it('réunion sans titre : variante sans le titre, aucun « à compléter »', () => {
    const body = unescape(textarea(form({ meetingTitle: '' }))!);
    expect(body).toContain('le compte rendu de la réunion (version 2 publiée le 18/11/2026), projet P-12 — Refonte.');
    expect(body).not.toContain('à compléter');
  });
});

describe('relecture de R-1, m1 : la date citée est le jour local de publication, comme la liste des versions', () => {
  // Fuseau du processus d'essai (les essais `unit-web` n'ont pas les types de Node).
  const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
  const INITIAL_TZ = env.TZ;
  afterAll(() => {
    if (INITIAL_TZ === undefined) delete env.TZ;
    else env.TZ = INITIAL_TZ;
  });

  it('version publiée le 19/11 à 00:30, heure de Paris : « publiée le 19/11/2026 » dans la phrase et dans la liste', () => {
    env.TZ = 'Europe/Paris';
    const html = form({ versions: [{ version: 2, publishedAt: '2026-11-18T23:30:00.000Z' }] });
    expect(unescape(textarea(html)!)).toContain('(version 2 publiée le 19/11/2026)');
    expect(html).toContain('publiée le 19/11/2026');
    expect(html).not.toContain('18/11/2026');
  });

  it('les deux panneaux passent le jour local (`publicationDay`), jamais l’horodatage brut', () => {
    for (const src of [panel, outlook]) {
      expect(src).toMatch(/publishedAt: publicationDay\(versions\.find\(/);
      expect(src).not.toMatch(/publishedAt: versions\.find\([^)]*\)\?\.publishedAt \?\? null/);
    }
  });
});

describe('règle « texte touché » (même règle pour les deux panneaux)', () => {
  it('non touché : le texte suit la phrase (autre version jointe → phrase re-rendue)', () => {
    const v2 = minutesMailBody({ projectName: 'Refonte', projectCode: 'P-12', meetingTitle: 'Comité 3', version: 2, publishedAt: '2026-11-18', today: '2026-11-20' });
    const v1 = minutesMailBody({ projectName: 'Refonte', projectCode: 'P-12', meetingTitle: 'Comité 3', version: 1, publishedAt: '2026-11-10', today: '2026-11-20' });
    expect(v1).not.toBe(v2);
    expect(shownBody(null, v2)).toBe(v2);
    expect(shownBody(null, v1)).toBe(v1);
  });

  it('touché : le texte écrit est gardé, quelle que soit la phrase ; même un texte vide', () => {
    expect(shownBody('Mon texte', 'phrase A')).toBe('Mon texte');
    expect(shownBody('Mon texte', 'phrase B')).toBe('Mon texte');
    expect(shownBody('', 'phrase A')).toBe('');
  });

  it('« Reprendre la phrase type » paraît seulement quand le texte est modifié', () => {
    const touched = renderToStaticMarkup(createElement(PhraseRestore, { touched: true, onRestore: () => undefined }));
    expect(touched).toMatch(/<button[^>]*>Reprendre la phrase type<\/button>/);
    expect(touched).toContain('data-send-mail-phrase="modifiee"');
    const untouched = renderToStaticMarkup(createElement(PhraseRestore, { touched: false, onRestore: () => undefined }));
    expect(untouched).not.toContain('Reprendre la phrase type');
  });
});

describe('gardes de source', () => {
  it('le remplissage n’appelle rien : aucun aperçu ni envoi depuis l’aide de la phrase', () => {
    expect(phrase).not.toMatch(/\bcall\(|callIfAllowed|askPreview|attemptSend|connectors\.|localStorage|ui\./);
  });

  it('les deux panneaux emploient la même aide et la même phrase (Q6) ; le champ n’est plus vide d’office', () => {
    for (const src of [panel, outlook]) {
      expect(src).toContain('usePhraseBody(');
      expect(src).toContain('minutesMailBody(');
      expect(src).toContain('<PhraseRestore');
    }
    expect(panel).not.toMatch(/const \[body, setBody\] = useState\(''\)/);
    // Outlook : `body` vient de l'aide ; « Ne rien joindre » choisit la variante sans pièce (version `null`).
    expect(outlook).not.toMatch(/const \[body, setBody\] = useState\(''\);\n\s*\/\/ `null` : la dernière version publiée \(choix par défaut\) ; 0 : ne rien joindre\./);
    expect(outlook).toMatch(/minutesMailBody\(\{[^}]*version[,:]/);
  });

  // reunions-5 : le texte de l'invitation n'est plus vide d'office, il peut dire l’horaire, le lieu et le lien d'accès (`invitationText`).
  it('Outlook : le texte de l’invitation ne reçoit jamais la phrase du compte rendu (passage borné au seul courriel)', () => {
    const invite = /function Invite[\s\S]*(?=function Mail)/.exec(outlook)![0];
    expect(invite).toMatch(/const body = typedBody \?\? invitationText\(/);
    expect(invite).not.toMatch(/usePhraseBody|minutesMailBody|useMinutesPhrases|PhraseRestore/);
  });
});
