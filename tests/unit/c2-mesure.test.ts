/**
 * C2 (UC-31) — noyau pur du mode de mesure : ligne, rapport, médiane, anneau de cent lignes, résumé copiable. Des
 * nombres et des mots d'une liste fermée seulement : jamais de texte, de nom, de titre, de chemin ni de message brut.
 */
import { describe, expect, it } from 'vitest';
import { MEASURE_ERROR_KINDS, MEASURE_MAX_ROWS, appendMeasure, buildMeasure, measureOutcome, medianRatio, ratioText, sanitizeKind, summaryText } from '../../src/core/recordings/transcription-measure';

const base = { at: '2026-10-28T09:57:31.123Z', engine: 'poste' as const, audioSeconds: 600, decodeMs: 4000, engineMs: 240_000, totalMs: 250_000, passages: 42, characters: 5321, outcome: 'ok' as const, errorKind: null };

describe('C2 — ligne de mesure', () => {
  it('instant à la minute, durées en secondes, rapport = durée du moteur / durée du son', () => {
    const r = buildMeasure(base);
    expect(r).toEqual({ at: '2026-10-28T09:57', engine: 'poste', audioSeconds: 600, decodeSeconds: 4, engineSeconds: 240, totalSeconds: 250, ratio: 0.4, passages: 42, characters: 5321, outcome: 'ok', errorKind: null });
  });
  it('sans durée du son (service en ligne) : pas de rapport ; durée nulle : pas de division', () => {
    expect(buildMeasure({ ...base, engine: 'service', audioSeconds: null }).ratio).toBeNull();
    expect(buildMeasure({ ...base, audioSeconds: 0 }).ratio).toBeNull();
    expect(buildMeasure({ ...base, engineMs: null }).ratio).toBeNull();
  });
  it('un genre d’erreur hors de la liste fermée devient « inconnu » (aucun message brut ne passe)', () => {
    expect(sanitizeKind('timeout')).toBe('timeout');
    expect(sanitizeKind('cancelled')).toBe('cancelled');
    expect(sanitizeKind('auth')).toBe('auth');
    expect(sanitizeKind("C:\\Users\\Alice\\comité secret.wav introuvable")).toBe('inconnu');
    expect(sanitizeKind(null)).toBeNull();
    expect(buildMeasure({ ...base, outcome: 'échec', errorKind: 'C:\\Users\\Alice\\x' }).errorKind).toBe('inconnu');
    expect(MEASURE_ERROR_KINDS).toContain('crashed');
  });
  it('issue d’après le résultat ou l’erreur : ok, vide, annulée, délai, trop long, échec', () => {
    expect(measureOutcome({ text: 'Bonjour' })).toBe('ok');
    expect(measureOutcome({ text: '  ' })).toBe('vide');
    expect(measureOutcome({ error: { code: 'CANCELLED' } })).toBe('annulée');
    expect(measureOutcome({ error: { code: 'CONFLICT', details: { kind: 'timeout' } } })).toBe('délai');
    expect(measureOutcome({ error: { code: 'CONFLICT', details: { kind: 'too_long' } } })).toBe('trop long');
    expect(measureOutcome({ error: { code: 'CONFLICT', details: { kind: 'crashed' } } })).toBe('échec');
    expect(measureOutcome({ error: new Error('x') })).toBe('échec');
  });
  it('les champs sont bornés : nombres finis et positifs seulement', () => {
    const r = buildMeasure({ ...base, audioSeconds: Number.NaN, decodeMs: -5, passages: Infinity });
    expect(r.audioSeconds).toBeNull();
    expect(r.decodeSeconds).toBeNull();
    expect(r.passages).toBeNull();
  });
});

describe('C2 — médiane, anneau, résumé', () => {
  const row = (ratio: number | null, over: object = {}) => buildMeasure({ ...base, audioSeconds: 100, engineMs: ratio === null ? null : ratio * 100_000, ...over });
  it('médiane des rapports mesurés (moteur du poste, issue ok) ; aucune mesure : null', () => {
    expect(medianRatio([])).toBeNull();
    expect(medianRatio([row(0.3), row(0.5), row(0.4)])).toBe(0.4);
    expect(medianRatio([row(0.3), row(0.5)])).toBe(0.4);
    expect(medianRatio([row(0.3), row(9, { outcome: 'échec' }), row(9, { engine: 'service' }), row(null)])).toBe(0.3);
  });
  it('anneau de cent lignes : la cent unième chasse la première', () => {
    expect(MEASURE_MAX_ROWS).toBe(100);
    let rows = [] as ReturnType<typeof row>[];
    for (let i = 0; i < 100; i++) rows = appendMeasure(rows, row(0.3, { passages: i }));
    expect(rows).toHaveLength(100);
    rows = appendMeasure(rows, row(0.3, { passages: 100 }));
    expect(rows).toHaveLength(100);
    expect(rows[0]!.passages).toBe(1);
    expect(rows[99]!.passages).toBe(100);
  });
  it('rapport lisible : « 2 fois plus vite que le son », « 1,5 fois plus lent… », « aussi vite »', () => {
    expect(ratioText(0.5)).toBe('2 fois plus vite que le son');
    expect(ratioText(0.4)).toBe('2,5 fois plus vite que le son');
    expect(ratioText(1.5)).toBe('1,5 fois plus lent que le son');
    expect(ratioText(1)).toBe('aussi vite que le son');
    expect(ratioText(null)).toBe('—');
  });
  it('résumé copiable : poste, médiane et une ligne par transcription, des nombres seulement', () => {
    const rows = [row(0.4), row(null, { engine: 'service', audioSeconds: null }), row(null, { outcome: 'échec', errorKind: 'crashed' })];
    const t = summaryText({ enabled: true, rows, medianRatio: medianRatio(rows), station: { system: 'linux 6.1', cores: 4, memoryMb: 16000 } });
    expect(t).toContain('Poste : linux 6.1, 4 cœurs, 16000 Mo de mémoire');
    expect(t).toContain('Médiane : 0,4');
    expect(t.split('\n').filter((l) => l.startsWith('- ')).length).toBe(3);
    expect(t).toContain('échec (crashed)');
    expect(t).not.toMatch(/[A-Za-z]:\\|\.wav|\.mp3|@/);
  });
});
