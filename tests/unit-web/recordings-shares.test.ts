/**
 * Écrans du partage de transcriptions (R-35, coordination CH-55) : conservation portée calculée à l'écran
 * (`retentionFromInputs`, MC33-M-1 — échéance comptée depuis l'heure du partage, justification exigée avec une durée,
 * application automatique jamais envoyée tant que le gestionnaire la refuse) ; couverture des libellés de tous les
 * refus et états du contrat `recordingShares`.
 */
import { describe, expect, it } from 'vitest';
import { RECORDING_SHARE_REFUSALS } from '../../src/core/contracts/api/recordingShares';
import { SHARED_CONTENT_STATES } from '../../src/core/contracts/capture';
import { COPY_STATE_LABELS, GRANT_STATE_LABELS, retentionFromInputs, SHARE_REFUSAL_LABELS, SHARE_STATE_LABELS } from '../../src/renderer/features/recordings/RecordingShares';
import { SHARED_COPY_STATES } from '../../src/core/contracts/capture';

const NOW = Date.parse('2026-10-10T12:00:00Z');

describe('conservation portée saisie à l’écran (MC33-M-1)', () => {
  it('durée vide : aucune règle portée, jamais automatique', () => {
    expect(retentionFromInputs('  ', 'tout', () => NOW)).toEqual({ durationDays: null, justification: 'tout', dueAt: null, automatic: false });
  });

  it('durée non entière : erreur de saisie', () => {
    expect(retentionFromInputs('2,5', 'fin de mission', () => NOW)).toEqual({ error: 'La durée de conservation doit être un nombre entier de jours.' });
  });

  it('durée sans justification : refusée (R-31)', () => {
    expect(retentionFromInputs('30', '  ', () => NOW)).toEqual({ error: 'La justification de la conservation est exigée avec une durée (R-31).' });
  });

  it('durée + justification : échéance comptée depuis le partage, jamais automatique', () => {
    expect(retentionFromInputs('30', 'fin de mission', () => NOW)).toEqual({
      durationDays: 30,
      justification: 'fin de mission',
      dueAt: '2026-11-09T12:00:00.000Z',
      automatic: false,
    });
  });

  it('retrait automatique coché : porté « automatic » avec une durée seulement (R-31, ADK9-7)', () => {
    expect(retentionFromInputs('30', 'fin de mission', () => NOW, true)).toEqual({
      durationDays: 30,
      justification: 'fin de mission',
      dueAt: '2026-11-09T12:00:00.000Z',
      automatic: true,
    });
    expect((retentionFromInputs('', 'tout', () => NOW, true) as { automatic: boolean }).automatic).toBe(false);
  });
});

describe('libellés des refus et états du contrat recordingShares', () => {
  it('chaque cause de refus du contrat a un libellé', () => {
    for (const r of RECORDING_SHARE_REFUSALS) expect(SHARE_REFUSAL_LABELS[r], `refus ${r} sans libellé`).toBeTruthy();
  });

  it('chaque état de contenu partagé a un libellé, plus « refused_at_point » de la lecture list', () => {
    for (const s of SHARED_CONTENT_STATES) expect(SHARE_STATE_LABELS[s], `état ${s} sans libellé`).toBeTruthy();
    expect(SHARE_STATE_LABELS.refused_at_point).toBeTruthy();
  });

  it('chaque état de copie a un libellé', () => {
    for (const s of SHARED_COPY_STATES) expect(COPY_STATE_LABELS[s], `copie ${s} sans libellé`).toBeTruthy();
  });

  it('chaque état de demande a un libellé', () => {
    for (const s of ['pending', 'accepted', 'refused'] as const) expect(GRANT_STATE_LABELS[s], `demande ${s} sans libellé`).toBeTruthy();
  });
});
