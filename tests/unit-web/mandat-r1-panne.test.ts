/**
 * Mandat D-288, tranche r1-panne (RD-4b, suite de r1-public ; D-296) — panne du micro dite à la salle : un intervalle
 * `panne` resté ouvert (`CaptureSummary.gaps`, `to: null`) sur la capture la plus récente donne « interrompue », même si
 * le statut de la capture est encore `active` (ou `paused`, ce que laisse l'arrêt du périphérique). Les trois phrases et
 * le relais public ne changent pas.
 */
import { describe, expect, it } from 'vitest';
import type { CaptureStatus, CaptureSummary, CollectionGap } from '../../src/core/contracts/api/recordings';
import { bannerChange, COLLECTION_LABELS, collectionState } from '../../src/renderer/features/meetings/collection-state';

const capture = (status: CaptureStatus, startedAt = '2026-12-09T09:00:00Z', gaps?: CollectionGap[] | null): CaptureSummary => ({
  id: `c-${status}-${startedAt}`, meetingId: 'm1', status, mimeType: 'audio/webm', bytes: 10, chunks: 1, seconds: 3, startedAt,
  startedBy: 'Claire', endedAt: null, recordingId: null, note: null, keepable: false, ...(gaps === undefined ? {} : { gaps }),
});

const panneOuverte: CollectionGap = { kind: 'panne', from: '2026-12-09T09:05:00Z', to: null, atMs: 300_000 };
const panneFermee: CollectionGap = { kind: 'panne', from: '2026-12-09T09:05:00Z', to: '2026-12-09T09:07:00Z', atMs: 300_000 };
const pauseOuverte: CollectionGap = { kind: 'pause', from: '2026-12-09T09:10:00Z', to: null, atMs: 400_000 };
const pauseFermee: CollectionGap = { kind: 'pause', from: '2026-12-09T09:01:00Z', to: '2026-12-09T09:02:00Z', atMs: 60_000 };

describe('intervalle de panne ouvert : « interrompue »', () => {
  it('statut encore `active`', () => {
    expect(collectionState([capture('active', undefined, [panneOuverte])])).toBe('interrompue');
  });
  it('statut `paused` (arrêt du périphérique enregistré comme une pause, cause `device`)', () => {
    expect(collectionState([capture('paused', undefined, [panneOuverte])])).toBe('interrompue');
  });
  it('après d’autres intervalles fermés', () => {
    expect(collectionState([capture('paused', undefined, [pauseFermee, panneOuverte])])).toBe('interrompue');
  });
  it('capture interrompue avec la panne restée ouverte : toujours « interrompue »', () => {
    const interruption: CollectionGap = { kind: 'interruption', from: panneOuverte.from, to: null, atMs: panneOuverte.atMs };
    expect(collectionState([capture('interrupted', undefined, [panneOuverte, interruption])])).toBe('interrompue');
  });
});

describe('intervalle fermé ou d’un autre genre : le statut décide, comme avant', () => {
  it('panne fermée (reprise) : « active »', () => {
    expect(collectionState([capture('active', undefined, [panneFermee])])).toBe('active');
  });
  it('pause ouverte : « suspendue » (une pause n’est pas une panne)', () => {
    expect(collectionState([capture('paused', undefined, [pauseOuverte])])).toBe('suspendue');
  });
  it('panne fermée puis pause ouverte : « suspendue »', () => {
    expect(collectionState([capture('paused', undefined, [panneFermee, pauseOuverte])])).toBe('suspendue');
  });
  it('sans relevé (`gaps` nul ou absent, capture ancienne) : le statut seul', () => {
    expect(collectionState([capture('active', undefined, null)])).toBe('active');
    expect(collectionState([capture('paused')])).toBe('suspendue');
    expect(collectionState([capture('active', undefined, [])])).toBe('active');
  });
  it('capture terminée, abandonnée, non conservée ou reprise : rien, même avec une panne restée ouverte', () => {
    for (const s of ['finished', 'aborted', 'discarded', 'recovered'] as const) {
      expect(collectionState([capture(s, undefined, [panneOuverte])]), s).toBeNull();
    }
  });
});

describe('plusieurs captures : seule la plus récente compte', () => {
  it('panne ouverte sur une capture ancienne, capture récente en cours : « active »', () => {
    const old = capture('paused', '2026-12-09T08:00:00Z', [panneOuverte]);
    const recent = capture('active', '2026-12-09T09:30:00Z', []);
    expect(collectionState([old, recent])).toBe('active');
    expect(collectionState([recent, old])).toBe('active');
  });
  it('panne ouverte sur la plus récente : « interrompue », quel que soit l’ordre', () => {
    const old = capture('active', '2026-12-09T08:00:00Z', []);
    const recent = capture('paused', '2026-12-09T09:30:00Z', [panneOuverte]);
    expect(collectionState([old, recent])).toBe('interrompue');
    expect(collectionState([recent, old])).toBe('interrompue');
  });
});

describe('le relais public ne change pas', () => {
  it('trois phrases seulement, sans nom ni heure', () => {
    expect(COLLECTION_LABELS).toEqual({ active: 'Enregistrement en cours', suspendue: 'Enregistrement suspendu', interrompue: 'Enregistrement interrompu' });
  });
  it('panne puis reprise : le bandeau passe d’« interrompu » à « en cours »', () => {
    const enPanne = collectionState([capture('paused', undefined, [panneOuverte])]);
    expect(bannerChange('active', enPanne)).toEqual({ etat: 'interrompue', text: 'Enregistrement interrompu' });
    const reprise = collectionState([capture('active', undefined, [panneFermee])]);
    expect(bannerChange('interrompue', reprise)).toEqual({ etat: 'active', text: 'Enregistrement en cours' });
  });
});
