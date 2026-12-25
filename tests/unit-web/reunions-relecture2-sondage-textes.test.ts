/**
 * Relecture des réunions, phrases des sondages : l'avertissement avant l'ajout au compte rendu ne promet aucune remise aux invités
 * (G-reunions-7), et les consignes nomment les boutons et les onglets tels qu'ils sont à l'écran (G-reunions-21).
 */
import { describe, expect, it } from 'vitest';
import meetingSource from '../../src/renderer/features/meetings/MeetingView.tsx?raw';
import minutesSource from '../../src/renderer/features/meetings/MinutesPanel.tsx?raw';
import proposalSource from '../../src/renderer/features/meetings/ProposalDialog.tsx?raw';
import { NO_DRAFT_NOTE, minutesWarning } from '../../src/renderer/features/surveys/MeetingSurveysPanel';
import * as messages from '../../src/renderer/features/surveys/messages';

describe('phrases des sondages', () => {
  it('l’avertissement dit que le compte rendu part par un geste, jamais tout seul', () => {
    for (const mode of ['named', 'anonymous'] as const) {
      const text = minutesWarning(mode);
      expect(text).toContain('Rien n’est remis tout seul aux invités.');
      for (const way of ['Word', 'page web', 'courriel', 'par un geste']) expect(text).toContain(way);
      expect(text).not.toMatch(/reçoivent/);
    }
  });

  it('sans brouillon, la consigne reprend le bouton et l’onglet de la réunion', () => {
    for (const [name, source] of [
      ['Commencer le compte rendu', minutesSource],
      ['Compte rendu', meetingSource],
    ] as const) {
      expect(source).toContain(name);
      expect(NO_DRAFT_NOTE).toContain(`« ${name} »`);
    }
  });

  it('une proposition s’examine dans l’onglet « Propositions » de la réunion', () => {
    expect(meetingSource).toMatch(/key: 'review', label: `Propositions/);
    expect(proposalSource).toContain('dans l’onglet « Propositions » de la réunion');
    expect(proposalSource).not.toContain('rubrique « Propositions »');
  });

  it('les phrases neuves restent courtes', () => {
    const { CLOSE_WITHOUT_RESULTS, DRAFT_CHOICE_HINT, DRAFT_OPENED_NOTE, READ_RESPONSE_NOTE, REMOVE_OPEN_ELSEWHERE, URN_ELSEWHERE_NOTE } = messages;
    for (const text of [CLOSE_WITHOUT_RESULTS, DRAFT_CHOICE_HINT, DRAFT_OPENED_NOTE, READ_RESPONSE_NOTE, REMOVE_OPEN_ELSEWHERE, URN_ELSEWHERE_NOTE, NO_DRAFT_NOTE, minutesWarning('named'), minutesWarning('anonymous')]) {
      for (const sentence of text.split(/(?<=[.?!]) /)) expect([sentence, sentence.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length <= 25]).toEqual([sentence, true]);
    }
  });
});
