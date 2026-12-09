/**
 * Mandat D-288, tranche r3-micro (RD-1b, partie micro ; D-304) — règle pure du niveau du son et contrat du test du micro.
 * - niveau mesuré en RMS (moyenne quadratique des échantillons, de -1 à 1) → « bon », « faible », « aucun son » ;
 * - seuils nommés, bornes comprises dans l'état supérieur ;
 * - textes de l'état, jamais la couleur seule ; aucun « (s) » ;
 * - contrat `recordings.testMicrophone` : `start` sans identifiant, `stop` avec l'identifiant du test ; 30 secondes au plus.
 */
import { describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { MICROPHONE_TEST_MAX_MS } from '../../src/core/contracts/api/recordings';
import { MICROPHONE_MAX_ARM_MS } from '../../src/backend/app/media-gate';
import {
  MIC_LEVEL_LABELS,
  MIC_LEVEL_SENTENCES,
  MIC_RMS_GOOD,
  MIC_RMS_SILENCE,
  micLevelOf,
  rmsOf,
} from '../../src/core/recordings/mic-level';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('r3-micro — niveau du son (règle pure)', () => {
  it('RMS d’un bloc d’échantillons : silence 0, signal constant à sa valeur absolue, sinusoïde ≈ amplitude / √2', () => {
    expect(rmsOf(new Float32Array(0))).toBe(0);
    expect(rmsOf(new Float32Array(128))).toBe(0);
    expect(rmsOf(Float32Array.from({ length: 64 }, () => -0.5))).toBeCloseTo(0.5, 6);
    const sine = Float32Array.from({ length: 4800 }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 440 * i) / 48_000));
    expect(rmsOf(sine)).toBeCloseTo(0.4 / Math.SQRT2, 2);
    // Valeur hors du domaine (NaN) : ignorée, jamais un niveau « bon » inventé.
    expect(rmsOf(Float32Array.from([Number.NaN, Number.NaN]))).toBe(0);
  });

  it('seuils nommés : en dessous de MIC_RMS_SILENCE « aucun son », jusqu’à MIC_RMS_GOOD « faible », au-delà « bon »', () => {
    expect(MIC_RMS_SILENCE).toBe(0.01);
    expect(MIC_RMS_GOOD).toBe(0.05);
    expect(micLevelOf(0)).toBe('aucun son');
    expect(micLevelOf(0.0099)).toBe('aucun son');
    expect(micLevelOf(MIC_RMS_SILENCE)).toBe('faible');
    expect(micLevelOf(0.049)).toBe('faible');
    expect(micLevelOf(MIC_RMS_GOOD)).toBe('bon');
    expect(micLevelOf(0.8)).toBe('bon');
    expect(micLevelOf(Number.NaN)).toBe('aucun son');
    expect(micLevelOf(-1)).toBe('aucun son');
  });

  it('textes : étiquette et phrase pour chaque état, en français, sans « (s) »', () => {
    expect(MIC_LEVEL_LABELS).toEqual({ bon: 'Bon', faible: 'Faible', 'aucun son': 'Aucun son' });
    expect(MIC_LEVEL_SENTENCES.bon).toBe('Niveau bon : votre voix est bien reçue.');
    expect(MIC_LEVEL_SENTENCES.faible).toBe('Niveau faible : rapprochez-vous du micro ou parlez plus fort.');
    expect(MIC_LEVEL_SENTENCES['aucun son']).toBe('Aucun son reçu : vérifiez que le micro est branché et choisi dans les réglages du système.');
    for (const s of [...Object.values(MIC_LEVEL_LABELS), ...Object.values(MIC_LEVEL_SENTENCES)]) expect(s).not.toContain('(s)');
  });
});

describe('r3-micro — contrat recordings.testMicrophone (D-304)', () => {
  const schema = (API_PARAM_SCHEMAS as Record<string, { safeParse(x: unknown): { success: boolean } }>)['recordings.testMicrophone'];

  it('30 secondes au plus, sous la borne de la garde du micro', () => {
    expect(MICROPHONE_TEST_MAX_MS).toBe(30_000);
    expect(MICROPHONE_TEST_MAX_MS).toBeLessThan(MICROPHONE_MAX_ARM_MS);
  });

  it('paramètres : réunion, action start | stop, identifiant du test facultatif ; rien d’autre', () => {
    expect(schema).toBeDefined();
    expect(schema!.safeParse({ meetingId: ID, action: 'start' }).success).toBe(true);
    expect(schema!.safeParse({ meetingId: ID, action: 'stop', testId: ID }).success).toBe(true);
    expect(schema!.safeParse({ meetingId: ID, action: 'renew', testId: ID }).success).toBe(false);
    expect(schema!.safeParse({ meetingId: ID, action: 'start', ttlMs: 60_000 }).success).toBe(false);
    expect(schema!.safeParse({ action: 'start' }).success).toBe(false);
  });

  it('droit : une écriture des enregistrements, portée par la réunion (comme startCapture)', () => {
    const entry = CAPABILITY_PRECISIONS['recordings.testMicrophone'];
    expect(entry).toBeDefined();
    const capture = CAPABILITY_PRECISIONS['recordings.startCapture']!;
    expect(entry!.nature).toBe('write');
    expect(entry!.group).toBe('recordings');
    expect(entry!.target).toEqual(capture.target);
  });
});
