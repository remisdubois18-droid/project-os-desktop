import { describe, expect, it } from 'vitest';
import { MICROPHONE_MAX_ARM_MS, MicrophoneGate, scopedMediaGate } from '../../src/backend/app/media-gate';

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
