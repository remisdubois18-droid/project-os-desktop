/**
 * « Ouvrir le document », « Ouvrir la réunion », « Ouvrir dans Schémas », une fiche de l'Aide : la demande survit à un premier affichage
 * que React recommence (écran chargé à la demande, ordinateur occupé), puis s'oublie une fois l'écran affiché.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useAskedOnce } from '../../src/renderer/components/asked-once';
import { peekOpenRequest, requestOpenDiagram, takeOpenRequest } from '../../src/renderer/components/diagram/open-request';
import { peekRequestedDocument, requestDocument, takeRequestedDocument } from '../../src/renderer/shell/menu/document-request';
import { peekHelpRequest, requestGuideChapter, requestHelpTopic, takeHelpRequest } from '../../src/renderer/shell/menu/help-request';
import { peekRequestedMeeting, requestMeeting, takeRequestedMeeting } from '../../src/renderer/shell/menu/meeting-request';

const CASES: [string, () => void, () => unknown, () => unknown, () => unknown][] = [
  ['document', () => requestDocument('p1', 'd1', 'v1'), () => peekRequestedDocument('p1'), () => takeRequestedDocument('p1'), () => peekRequestedDocument('p2')],
  ['réunion', () => requestMeeting('p1', 'r1'), () => peekRequestedMeeting('p1'), () => takeRequestedMeeting('p1'), () => peekRequestedMeeting('p2')],
  ['schéma', () => requestOpenDiagram('p1', 'd1'), () => peekOpenRequest('p1'), () => takeOpenRequest('p1'), () => peekOpenRequest('p2')],
  ['chapitre du guide', () => requestGuideChapter('MODELES-RGPD'), () => peekHelpRequest(), () => takeHelpRequest(), () => peekHelpRequest(Date.now() + 60_000)],
  ['aide', () => requestHelpTopic('sauvegarder'), () => peekHelpRequest(), () => takeHelpRequest(), () => peekHelpRequest(Date.now() + 60_000)],
];

describe('demande d’ouverture', () => {
  it.each(CASES)('%s : gardée quand le premier affichage recommence, puis oubliée', (_name, ask, peek, take, elsewhere) => {
    const Screen = () => createElement('p', null, JSON.stringify(useAskedOnce(peek, take)));
    ask();
    const first = renderToStaticMarkup(createElement(Screen));
    expect(first).not.toContain('null');
    expect(renderToStaticMarkup(createElement(Screen))).toBe(first);
    expect(elsewhere()).toBeNull();
    expect(take()).not.toBeNull();
    expect(peek()).toBeNull();
    expect(take()).toBeNull();
  });
});
