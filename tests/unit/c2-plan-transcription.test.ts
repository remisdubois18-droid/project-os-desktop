/**
 * C2 (UC-31) — noyau pur de la durée d'une transcription : niveaux et bornes, délai du moteur, estimation prudente,
 * durées écrites. **Tous les seuils sont des hypothèses non mesurées sur le poste du propriétaire** (voir le fichier).
 */
import { describe, expect, it } from 'vitest';
import { LOCAL_STT_MAX_SECONDS } from '../../src/core/providers/localStt';
import { engineTimeoutMs, estimateSeconds, formatDuration, planDuration, TRANSCRIPTION_PLAN } from '../../src/core/recordings/transcription-plan';

const min = (m: number, s = 0) => m * 60 + s;

describe('C2 — niveaux de durée', () => {
  it('bornes exactes : 0 s, 59 min 59 s, 60 min, 120 min, 240 min, 240 min 1 s', () => {
    expect(planDuration(0).level).toBe('ok');
    expect(planDuration(min(59, 59)).level).toBe('ok');
    expect(planDuration(min(60)).level).toBe('long');
    expect(planDuration(min(119, 59)).level).toBe('long');
    expect(planDuration(min(120)).level).toBe('very_long');
    expect(planDuration(min(240)).level).toBe('very_long');
    expect(planDuration(min(240, 1)).level).toBe('refused');
  });

  it('la borne de refus est celle du moteur (une seule source)', () => {
    expect(TRANSCRIPTION_PLAN.refuseAboveSeconds).toBe(LOCAL_STT_MAX_SECONDS);
  });

  it('messages : aucun avertissement sous une heure, une phrase claire ensuite, sans jargon ni « (s) »', () => {
    expect(planDuration(min(30)).message).toBeNull();
    for (const s of [min(60), min(120), min(241)]) {
      const m = planDuration(s).message!;
      expect(m.length).toBeGreaterThan(30);
      expect(m).not.toMatch(/\(s\)|sherpa|onnx|whisper|décod|inférence|processus|WAV/i);
    }
    expect(planDuration(min(120)).message).toMatch(/mémoire/);
    expect(planDuration(min(241)).message).toMatch(/4 h/);
  });

  it('une durée invalide (NaN, négative) est traitée comme nulle, jamais comme un refus', () => {
    expect(planDuration(Number.NaN).level).toBe('ok');
    expect(planDuration(-5).level).toBe('ok');
  });
});

describe('C2 — délai du moteur', () => {
  it('deux fois la durée, au moins une heure, au plus huit heures', () => {
    expect(engineTimeoutMs(60)).toBe(60 * 60 * 1000);
    expect(engineTimeoutMs(min(30))).toBe(60 * 60 * 1000);
    expect(engineTimeoutMs(min(60))).toBe(2 * 60 * 60 * 1000);
    expect(engineTimeoutMs(min(120))).toBe(4 * 60 * 60 * 1000);
    expect(engineTimeoutMs(min(240))).toBe(8 * 60 * 60 * 1000);
    expect(engineTimeoutMs(min(600))).toBe(8 * 60 * 60 * 1000);
    expect(engineTimeoutMs(Number.NaN)).toBe(60 * 60 * 1000);
  });
});

describe('C2 — estimation prudente', () => {
  it('sans mesure : 0,8 fois la durée ; avec une médiane mesurée : la médiane', () => {
    expect(estimateSeconds(1000, null)).toBe(800);
    expect(estimateSeconds(1000, 0.35)).toBe(350);
    expect(estimateSeconds(1000, 0)).toBe(800);
    expect(estimateSeconds(0, null)).toBe(0);
  });
});

describe('C2 — durées écrites', () => {
  it('« 1 h 12 », « 8 min », « moins d’une minute »', () => {
    expect(formatDuration(min(72) + 0)).toBe('1 h 12');
    expect(formatDuration(min(8))).toBe('8 min');
    expect(formatDuration(min(120))).toBe('2 h');
    expect(formatDuration(min(65))).toBe('1 h 05');
    expect(formatDuration(20)).toBe('moins d’une minute');
    expect(formatDuration(Number.NaN)).toBe('moins d’une minute');
  });
});
