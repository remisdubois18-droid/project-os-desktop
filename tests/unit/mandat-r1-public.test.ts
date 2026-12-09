/**
 * Mandat D-288, tranche r1-public (D-296, RD-4b partie V1, UC-30) : l'état de la collecte relayé à l'écran public de la
 * salle. `parsePublicState` garde `collecte` (trois valeurs seulement) ; `collectionState` (règle pure) lit la capture la
 * plus récente de la réunion.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CaptureStatus, CaptureSummary } from '../../src/core/contracts/api/recordings';
import { parsePublicState, type PublicState } from '../../src/main/public-screen';
import { bannerChange, COLLECTION_LABELS, collectionState } from '../../src/renderer/features/meetings/collection-state';

const state = (over: Record<string, unknown> = {}) => ({
  titre: 'Tablettes',
  minuteur: { enMarche: false, secondesDeBase: 0, horodatage: 1_000 },
  noir: false,
  ...over,
});

const capture = (id: string, status: CaptureStatus, startedAt: string): CaptureSummary => ({
  id, meetingId: 'm1', status, mimeType: 'audio/webm', bytes: 10, chunks: 1, seconds: 3, startedAt, startedBy: 'Claire',
  endedAt: null, recordingId: null, note: null, keepable: false,
});

describe('D-296 : parsePublicState garde l’état de la collecte', () => {
  it('les trois valeurs sont gardées', () => {
    for (const c of ['active', 'suspendue', 'interrompue'] as const) {
      expect(parsePublicState(state({ collecte: c }))).toEqual({ ...state(), collecte: c });
    }
  });
  it('valeur inconnue ou d’un autre type : état invalide (même rigueur que la diapositive)', () => {
    for (const bad of ['en panne', 'paused', 'Enregistrement en cours', '', null, 1, true, {}, ['active']]) {
      expect(parsePublicState(state({ collecte: bad })), JSON.stringify(bad)).toBeNull();
    }
  });
  it('absente : état inchangé, sans champ `collecte`', () => {
    const parsed = parsePublicState(state());
    expect(parsed).toEqual(state());
    expect(parsed && 'collecte' in parsed).toBe(false);
  });
  it('un champ inconnu reste retiré à côté de la collecte (ni nom, ni heure, ni titre de réunion)', () => {
    const parsed = parsePublicState(state({ collecte: 'active', reunion: 'Comité Tablettes', par: 'Claire', depuis: '10:42' }));
    expect(Object.keys(parsed!).sort()).toEqual(['collecte', 'minuteur', 'noir', 'titre']);
    const typed: PublicState = parsed!;
    expect(typed.collecte).toBe('active');
  });
});

describe('collectionState : capture la plus récente de la réunion', () => {
  it('chaque statut', () => {
    const expected: Record<CaptureStatus, string | null> = {
      active: 'active', paused: 'suspendue', interrupted: 'interrompue',
      finished: null, aborted: null, discarded: null, recovered: null,
    };
    for (const [status, want] of Object.entries(expected)) {
      expect(collectionState([capture('c1', status as CaptureStatus, '2026-12-09T09:00:00Z')]), status).toBe(want);
    }
  });
  it('la plus récente l’emporte, quel que soit l’ordre de la liste', () => {
    const old = capture('c1', 'interrupted', '2026-12-08T09:00:00Z');
    const recent = capture('c2', 'active', '2026-12-09T09:00:00Z');
    expect(collectionState([old, recent])).toBe('active');
    expect(collectionState([recent, old])).toBe('active');
    expect(collectionState([capture('c3', 'finished', '2026-12-09T10:00:00Z'), old])).toBeNull();
  });
  it('liste vide ou absente : rien', () => {
    expect(collectionState([])).toBeNull();
    expect(collectionState(null)).toBeNull();
  });
  it('trois phrases seulement, sans autre donnée', () => {
    expect(COLLECTION_LABELS).toEqual({ active: 'Enregistrement en cours', suspendue: 'Enregistrement suspendu', interrompue: 'Enregistrement interrompu' });
  });
});

describe('relance 1 — R1 : une seule écriture des trois phrases (CH-12)', () => {
  it('la page publique importe COLLECTION_LABELS (par bannerChange) et n’écrit aucune des phrases elle-même', () => {
    const src = readFileSync('src/renderer/public.tsx', 'utf8');
    expect(src).toMatch(/from '\.\/features\/meetings\/collection-state'/);
    for (const phrase of Object.values(COLLECTION_LABELS)) expect(src, phrase).not.toContain(phrase);
    const console = readFileSync('src/renderer/features/meetings/SessionConsole.tsx', 'utf8');
    for (const phrase of Object.values(COLLECTION_LABELS)) expect(console, phrase).not.toContain(phrase);
  });
});

describe('relance 1 — R2 : bandeau réécrit seulement quand l’état change', () => {
  it('même état : aucun changement (pas de nouvelle annonce du `role="status"`)', () => {
    expect(bannerChange('active', 'active')).toBeNull();
    expect(bannerChange(null, undefined)).toBeNull();
    expect(bannerChange(null, 'inconnu')).toBeNull();
  });
  it('état changé : nouvelle phrase, ou bandeau retiré', () => {
    expect(bannerChange(null, 'active')).toEqual({ etat: 'active', text: 'Enregistrement en cours' });
    expect(bannerChange('active', 'suspendue')).toEqual({ etat: 'suspendue', text: 'Enregistrement suspendu' });
    expect(bannerChange('suspendue', undefined)).toEqual({ etat: null, text: '' });
    expect(bannerChange('interrompue', 'toString')).toEqual({ etat: null, text: '' });
  });
});
