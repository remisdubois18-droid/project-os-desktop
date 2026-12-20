/**
 * BAO-9, relance D-264/D-265, étape R-2 (UC-25, UC-32) — écrans des réglages de la phrase d'envoi et préremplissage des deux
 * panneaux par la phrase réglée. Rendu statique (`react-dom/server`), aides pures et gardes de source ; les gestes sur le
 * produit construit sont à l'e2e (`tests/e2e/bao9-phrase-reglee.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MINUTES_MAIL_PHRASES, type SendRoute } from '../../src/core/connectors/send-choice';
import type { MailPhrases } from '../../src/core/contracts/api/mailsend';
import { COMMUNICATION_VARIABLES } from '../../src/core/communications';
import { PHRASE_SYNTAX_HELP, PhraseSettingsForm, insertToken, newerArrived, phraseNotice, phraseSaveBlock, phraseVariables, phraseView } from '../../src/renderer/components/send-by-mail/PhraseSettings';
import { MinutesMailForm } from '../../src/renderer/features/mailsend/MinutesMailPanel';

const SOURCES = import.meta.glob(
  [
    '../../src/renderer/features/mailsend/MinutesMailPanel.tsx',
    '../../src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx',
    '../../src/renderer/components/send-by-mail/phrase.tsx',
    '../../src/renderer/components/send-by-mail/PhraseSettings.tsx',
    '../../src/renderer/features/communications/CommunicationsTab.tsx',
    '../../src/renderer/features/connectors/ConnectorsPage.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/^\s*\/\/.*$/gm, '');
const src = (name: string) => strip(SOURCES[Object.keys(SOURCES).find((k) => k.endsWith(name))!]!);
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const PROJET = 'Bonjour l’équipe {{projet}} : compte rendu[ « {{reunion}} »][ ({{version_compte_rendu}})].';
const ESPACE = 'Madame, Monsieur,\n\nLe compte rendu[ de « {{reunion}} »] est joint.';
const level = (body: string | null, rev = body === null ? 0 : 1) => ({ body, rev, updatedAt: body === null ? null : '2026-11-20T09:00:00.000Z', updatedBy: body === null ? null : 'Camille' });
const phrases = (project: string | null, workspace: string | null): MailPhrases => ({ project: level(project), workspace: level(workspace) });

const smtp: SendRoute = { kind: 'smtp', accountId: 'm1', label: 'Messagerie du projet — Boîte du projet (projet@exemple.test)' };
type FormProps = Parameters<typeof MinutesMailForm>[0];
const base: FormProps = {
  meetingId: 'r1',
  meetingTitle: 'Comité 3',
  projectName: 'Refonte',
  projectCode: 'P-12',
  editable: true,
  routes: [smtp],
  versions: [{ version: 2, publishedAt: '2026-11-18T10:00:00.000Z' }],
  minutes: 'published',
  onReload: () => undefined,
};
const mailText = (over: Partial<FormProps>) => {
  const html = renderToStaticMarkup(createElement(MinutesMailForm, { ...base, ...over }));
  return unescape(/<textarea id="[^"]+-body"[^>]*>([\s\S]*?)<\/textarea>/.exec(html)![1]!).replace(/^\n/, '');
};

describe('panneau « messagerie du projet » : prérempli de la phrase réglée (D-265)', () => {
  it('projet, sinon espace, sinon produit', () => {
    expect(mailText({ phrases: { project: PROJET, workspace: ESPACE } })).toBe('Bonjour l’équipe P-12 — Refonte : compte rendu « Comité 3 » (version 2 publiée le 18/11/2026).');
    expect(mailText({ phrases: { project: null, workspace: ESPACE } })).toBe('Madame, Monsieur,\n\nLe compte rendu de « Comité 3 » est joint.');
    expect(mailText({ phrases: null })).toContain('Vous trouverez ci-joint le compte rendu de la réunion « Comité 3 »');
  });

  it('les deux panneaux lisent la même phrase réglée, par la même aide, sans trace (Q6)', () => {
    for (const panel of [src('MinutesMailPanel.tsx'), src('MicrosoftMeetingPanel.tsx')]) {
      expect(panel).toMatch(/useMinutesPhrases\(/);
      expect(panel).toMatch(/minutesMailBody\([\s\S]*?\},\s*(?:props\.)?phrases\)/);
    }
    const hook = src('PhraseSettings.tsx');
    expect(hook).toMatch(/export function useMinutesPhrases[\s\S]*?call\('mailsend\.phrase', \{ projectId \}\)/);
    // L'aide du remplissage, elle, n'appelle toujours rien (garde de R-1).
    expect(src('phrase.tsx')).not.toMatch(/mailsend|\bcall\(/);
  });
});

describe('réglage de la phrase (projet et espace)', () => {
  it('projet sans réglage : point de départ = phrase de l’espace ; « Régler » inactif tant que rien n’est changé', () => {
    const html = unescape(renderToStaticMarkup(createElement(PhraseSettingsForm, { level: 'project', phrases: phrases(null, ESPACE), canSet: true, busy: false, error: null, notice: null, onSave: () => undefined })));
    expect(html).toContain('Phrase d’envoi du compte rendu (projet)');
    expect(html).toContain(`>${ESPACE}</textarea>`);
    expect(html).toContain('Phrase employée avec une pièce jointe : phrase de l’espace');
    expect(html).toContain('Rien n’est réglé ici : le champ montre la phrase de l’espace');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Régler pour ce projet<\/button>/);
    expect(html).not.toContain('Revenir à la phrase de l’espace');
    // v2 : la liste fermée et la règle des crochets, en une phrase près du champ.
    expect(html).toContain(PHRASE_SYNTAX_HELP);
    // Aucune clé technique à l'écran : les valeurs sont nommées par leur libellé (celui des communications), en boutons ; seul « {{nom}} » est écrit.
    expect(PHRASE_SYNTAX_HELP).not.toMatch(/[a-z]+_[a-z_]+/);
    expect(html).not.toContain('version_compte_rendu');
    expect(html).not.toContain('{{version');
    for (const l of ['Projet', 'Réunion', 'Version du compte rendu', 'Date']) expect(html).toMatch(new RegExp(`<button[^>]*>${l}</button>`));
    expect(PHRASE_SYNTAX_HELP).toContain('{{nom}}');
    expect(PHRASE_SYNTAX_HELP).toContain('les crochets qui entourent une variable ne sont jamais envoyés');
  });

  it('projet réglé : le champ porte la phrase du projet, « Revenir à la phrase de l’espace » proposé', () => {
    const html = unescape(renderToStaticMarkup(createElement(PhraseSettingsForm, { level: 'project', phrases: phrases(PROJET, ESPACE), canSet: true, busy: false, error: null, notice: null, onSave: () => undefined })));
    expect(html).toContain(`>${PROJET}</textarea>`);
    expect(html).toContain('Phrase employée avec une pièce jointe : phrase du projet');
    expect(html).toContain('par Camille');
    expect(html).toContain('Revenir à la phrase de l’espace');
  });

  it('espace : point de départ = phrase du produit ; « Revenir à la phrase du produit » quand elle est réglée', () => {
    const unset = unescape(renderToStaticMarkup(createElement(PhraseSettingsForm, { level: 'workspace', phrases: { project: null, workspace: level(null) }, canSet: true, busy: false, error: null, notice: null, onSave: () => undefined })));
    expect(unset).toContain(`>${MINUTES_MAIL_PHRASES.piece.body}</textarea>`);
    expect(unset).toContain('Régler pour l’espace');
    const set = unescape(renderToStaticMarkup(createElement(PhraseSettingsForm, { level: 'workspace', phrases: { project: null, workspace: level(ESPACE) }, canSet: true, busy: false, error: null, notice: null, onSave: () => undefined })));
    expect(set).toContain('Revenir à la phrase du produit');
  });

  it('sans droit de régler : phrase employée en lecture seule, aucun champ, le droit nommé', () => {
    const html = unescape(renderToStaticMarkup(createElement(PhraseSettingsForm, { level: 'project', phrases: phrases(PROJET, ESPACE), canSet: false, busy: false, error: null, notice: null, onSave: () => undefined })));
    expect(html).not.toContain('<textarea');
    expect(html).not.toContain('Régler pour');
    expect(html).toContain(`data-mailsend-phrase-readonly="true">${PROJET}</pre>`);
    expect(html).toContain('Régler la phrase du projet demande le droit de modifier les communications du projet.');
  });

  it('règle d’enregistrement : la même qu’au serveur ; texte inchangé = rien à enregistrer', () => {
    expect(phraseSaveBlock('Voir {{retards}}', null)).toBe('Variable non permise dans la phrase d’envoi : {{retards}}. Variables permises : projet, réunion, version du compte rendu, date.');
    expect(phraseSaveBlock(PROJET, PROJET)).toBe('Phrase inchangée : rien à enregistrer.');
    expect(phraseSaveBlock(PROJET, null)).toBeNull();
    expect(phraseView('project', phrases(null, null)).fallback.source).toBe('product');
  });

  it('relue quand une phrase est réglée (ici ou reçue) ou quand un droit change', () => {
    expect(phraseNotice([{ entityKind: 'mailsend_phrase', action: 'updated' }])).toBe(true);
    expect(phraseNotice([{ entityKind: 'access_account', action: 'access.selected' }])).toBe(true);
    expect(phraseNotice([{ entityKind: 'item', action: 'updated' }])).toBe(false);
  });

  it('m4 : une version reçue d’ailleurs pendant une modification garde le brouillon, le dit en une phrase et propose de la reprendre', () => {
    const form = (draft: { text: string; rev: number } | null) =>
      unescape(
        renderToStaticMarkup(
          createElement(PhraseSettingsForm, { level: 'project', phrases: { project: level(PROJET, 2), workspace: level(ESPACE) }, canSet: true, busy: false, error: null, notice: null, onSave: () => undefined, initialDraft: draft }),
        ),
      );
    const kept = form({ text: 'Mon brouillon : {{reunion}}', rev: 1 });
    expect(kept).toContain('>Mon brouillon : {{reunion}}</textarea>');
    expect(kept).toMatch(/data-mailsend-phrase-newer="true">Une version plus récente de cette phrase est arrivée \(réglée le [^)]+ par Camille\) : votre modification est gardée, et « Régler pour ce projet » la remplacerait\./);
    expect(kept).toContain('Reprendre la version reçue</button>');
    // « Régler » reste permis : il enregistre le brouillon sur la révision lue, en le sachant.
    expect(kept).not.toMatch(/<button[^>]*disabled=""[^>]*>Régler pour ce projet<\/button>/);
    // Brouillon commencé sur la révision lue : aucun avis ; brouillon égal à la version reçue : aucun avis.
    expect(form({ text: 'Mon brouillon : {{reunion}}', rev: 2 })).not.toContain('data-mailsend-phrase-newer');
    expect(form({ text: PROJET, rev: 1 })).not.toContain('data-mailsend-phrase-newer');
    expect(form(null)).not.toContain('data-mailsend-phrase-newer');
    expect(newerArrived({ text: 'x', rev: 1 }, { rev: 2, own: 'y' })).toBe(true);
    expect(newerArrived({ text: 'x', rev: 2 }, { rev: 2, own: 'y' })).toBe(false);
    // Garde de source : le formulaire n'est plus remonté à chaque révision (clé sans la révision).
    expect(src('PhraseSettings.tsx')).not.toMatch(/key=\{`\$\{props\.level\}-\$\{view\.rev\}`\}/);
    expect(src('PhraseSettings.tsx')).toMatch(/<PhraseSettingsForm key=\{`\$\{props\.level\}-\$\{projectId \?\? ''\}`\}/);
  });

  it('lecture et écriture directes (V1 locale sans comptes ni droits, D-428) ; placée dans les deux écrans', () => {
    const settings = src('PhraseSettings.tsx');
    expect(settings).toMatch(/\bcall\('mailsend\.phrase'/);
    expect(settings).toMatch(/\bcall\('mailsend\.setProjectPhrase'/);
    expect(settings).toMatch(/\bcall\('mailsend\.setWorkspacePhrase'/);
    expect(settings).not.toMatch(/decisionFor|callFor/);
    expect(src('CommunicationsTab.tsx')).toMatch(/<MinutesPhraseSettings level="project" projectId=\{projectId\} \/>/);
    expect(src('ConnectorsPage.tsx')).toMatch(/<MinutesPhraseSettings level="workspace" \/>/);
  });
});

describe('valeurs de la phrase : libellés des communications, jeton exact', () => {
  it('les libellés viennent de COMMUNICATION_VARIABLES (pas de seconde liste) ; le bouton insère le jeton exact', () => {
    expect(phraseVariables().map((v) => v.name)).toEqual(['projet', 'reunion', 'version_compte_rendu', 'date']);
    for (const v of phraseVariables()) expect(v.label).toBe(COMMUNICATION_VARIABLES.find((c) => c.name === v.name)!.label);
    expect(insertToken('Bonjour ', 'version_compte_rendu', null, null)).toEqual({ text: 'Bonjour {{version_compte_rendu}}', caret: 32 });
    expect(insertToken('A XX B', 'date', 2, 4).text).toBe('A {{date}} B');
  });
});

describe('audit du 18/12/2026 (C3, REG-05) : phrase lue en clair', () => {
  it('crochets retirés, chaque valeur nommée par son libellé ; le champ et la règle d’écriture repliés', async () => {
    const { readablePhraseParts } = await import('../../src/renderer/components/send-by-mail/PhraseSettings');
    const parts = readablePhraseParts('Compte rendu[ « {{reunion}} »][ ({{version_compte_rendu}})][, projet {{projet}}].');
    expect(parts.map((p) => ('label' in p ? `<${p.label}>` : p.text)).join('')).toBe('Compte rendu « <Réunion> » (<Version du compte rendu>), projet <Projet>.');
    const html = unescape(renderToStaticMarkup(createElement(PhraseSettingsForm, { level: 'project', phrases: phrases(null, ESPACE), canSet: true, busy: false, error: null, notice: null, onSave: () => undefined })));
    const preview = /data-mailsend-phrase-preview="true">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '';
    expect(preview).not.toMatch(/\{\{|\}\}/);
    expect(html).toMatch(/<details class="send-mail-phrase-edit"><summary>Modifier la phrase<\/summary>/);
    expect(html).toMatch(/<summary>Règles d’écriture<\/summary>/);
  });
});
