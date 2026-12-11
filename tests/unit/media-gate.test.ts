import { describe, expect, it } from 'vitest';
import { displayMediaGrant, MICROPHONE_MAX_ARM_MS, MicrophoneGate, scopedMediaGate } from '../../src/backend/app/media-gate';

describe('accès au micro (R-31, D2-3, P3-3)', () => {
  it('refus par défaut ; audio seul pendant une capture armée ; jamais la vidéo ni une autre permission', () => {
    let now = 1_000;
    const gate = new MicrophoneGate(() => now);
    expect(gate.allows('media', ['audio'])).toBe(false);
    gate.armMicrophone('c1', 60_000);
    expect(gate.allows('media', ['audio'])).toBe(true);
    expect(gate.allows('media', ['audio', 'video'])).toBe(false);
    expect(gate.allows('media', ['video'])).toBe(false);
    expect(gate.allows('media', [])).toBe(false);
    expect(gate.allows('media', undefined)).toBe(false);
    for (const p of ['notifications', 'geolocation', 'clipboard-read', 'display-capture']) expect(gate.allows(p, ['audio'])).toBe(false);
    now += 60_000;
    expect(gate.allows('media', ['audio'])).toBe(false);
  });

  it('renouvellement par la même capture, refus d’une autre capture armée, retrait ciblé, durée bornée', () => {
    let now = 0;
    const gate = new MicrophoneGate(() => now);
    gate.armMicrophone('c1', 10_000);
    expect(() => gate.armMicrophone('c2', 10_000)).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    now = 9_000;
    gate.armMicrophone('c1', 10_000);
    now = 15_000;
    expect(gate.isMicrophoneArmed()).toBe(true);
    gate.disarmMicrophone('c2');
    expect(gate.isMicrophoneArmed()).toBe(true);
    gate.disarmMicrophone('c1');
    expect(gate.isMicrophoneArmed()).toBe(false);
    expect(() => gate.armMicrophone('c1', 0)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => gate.armMicrophone('c1', MICROPHONE_MAX_ARM_MS + 1)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => gate.armMicrophone('', 1_000)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
  });

  it('seul le module d’enregistrement arme le micro', () => {
    const gate = new MicrophoneGate();
    expect(() => scopedMediaGate(gate, 'meetings').armMicrophone('c', 1_000)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(() => scopedMediaGate(gate, 'extensions').disarmMicrophone('c')).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    scopedMediaGate(gate, 'recordings').armMicrophone('c', 1_000);
    expect(gate.isMicrophoneArmed()).toBe(true);
  });
});

/**
 * Mandat D-288, tranche rd-0e (RD-0e) — son du poste pendant une visio tenue dans l'outil d'un autre : la demande d'écran
 * (`getDisplayMedia`, qu'Electron présente comme `media` sans type) n'est accordée que pendant une capture armée **avec le
 * son du poste** ; le gestionnaire du processus principal n'accorde que le son `loopback` et, si Chromium exige une image,
 * la seule fenêtre de Project OS (jamais l'écran ni la fenêtre d'une autre application).
 */
describe('son du poste (rd-0e)', () => {
  it('demande d’écran refusée hors capture armée, et pendant une capture du micro seul', () => {
    let now = 0;
    const gate = new MicrophoneGate(() => now);
    expect(gate.allows('media', [])).toBe(false);
    expect(gate.isSystemAudioArmed()).toBe(false);
    gate.armMicrophone('c1', 10_000);
    expect(gate.allows('media', ['audio'])).toBe(true);
    expect(gate.allows('media', [])).toBe(false);
    expect(gate.isSystemAudioArmed()).toBe(false);
  });

  it('capture armée avec le son du poste : micro et demande d’écran accordés ; jamais la vidéo ; expiration, retrait', () => {
    let now = 0;
    const gate = new MicrophoneGate(() => now);
    gate.armMicrophone('c1', 10_000, { systemAudio: true });
    expect(gate.allows('media', ['audio'])).toBe(true);
    expect(gate.allows('media', ['video'])).toBe(false);
    expect(gate.allows('media', [])).toBe(true);
    // Usage unique par capture : seconde demande refusée, même après renouvellement ou retrait puis réarmement.
    expect(gate.allows('media', [])).toBe(false);
    gate.armMicrophone('c1', 10_000, { systemAudio: true });
    expect(gate.allows('media', [])).toBe(false);
    gate.disarmMicrophone('c1');
    gate.armMicrophone('c1', 10_000, { systemAudio: true });
    expect(gate.allows('media', [])).toBe(false);
    expect(gate.isSystemAudioArmed()).toBe(true);
    expect(gate.allows('media', ['video'])).toBe(false);
    expect(gate.allows('media', ['audio', 'video'])).toBe(false);
    expect(gate.allows('media', undefined)).toBe(false);
    expect(gate.allows('display-capture', [])).toBe(false);
    // Renouvellement sans le son du poste : retiré (la source suit chaque armement).
    gate.armMicrophone('c1', 10_000);
    expect(gate.isSystemAudioArmed()).toBe(false);
    gate.armMicrophone('c1', 10_000, { systemAudio: true });
    now = 10_000;
    expect(gate.allows('media', [])).toBe(false);
    expect(gate.isSystemAudioArmed()).toBe(false);
    gate.armMicrophone('c1', 10_000, { systemAudio: true });
    gate.disarmMicrophone('c1');
    expect(gate.allows('media', [])).toBe(false);
    // Une nouvelle capture a sa propre demande ; expirée ou retirée, elle n'en a plus.
    now = 20_000;
    gate.armMicrophone('c2', 10_000, { systemAudio: true });
    gate.disarmMicrophone('c2');
    expect(gate.allows('media', [])).toBe(false);
    gate.armMicrophone('c3', 10_000, { systemAudio: true });
    expect(gate.allows('media', [])).toBe(true);
  });

  it('décision du gestionnaire de demande d’écran : son `loopback` seulement, image de la seule fenêtre de Project OS', () => {
    const ok = { trusted: true, audioRequested: true, videoRequested: true, ownTopFrame: true };
    expect(displayMediaGrant(ok, true)).toEqual({ audio: 'loopback', ownWindowVideo: true });
    expect(displayMediaGrant({ ...ok, videoRequested: false }, true)).toEqual({ audio: 'loopback', ownWindowVideo: false });
    expect(displayMediaGrant(ok, false)).toBeNull();
    expect(displayMediaGrant({ ...ok, trusted: false }, true)).toBeNull();
    expect(displayMediaGrant({ ...ok, audioRequested: false }, true)).toBeNull();
    expect(displayMediaGrant({ ...ok, ownTopFrame: false }, true)).toBeNull();
  });
});
