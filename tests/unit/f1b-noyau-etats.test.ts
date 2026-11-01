/** F1B étape 1 — `signerState` : les six états (noyau pur). */
import { describe, expect, it } from 'vitest';
import { SIGNER_STATES } from '../../src/core/contracts/project-signature';
import { canResume, shortFingerprint, shortSignerName, signerState } from '../../src/core/domain/project-signature';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const C = 'c'.repeat(64);

describe('F1B — signerState', () => {
  it('mine : l’empreinte du fichier est celle de la clé du coffre, sans aucune ligne de table', () => {
    expect(signerState({ formatVersion: 2, evidence: { kind: 'valid', fingerprint: A }, recognized: [], own: A })).toBe('mine');
  });
  it('mine l’emporte sur une ligne (la clé propre n’en a pas, mais une ligne forgée ne la retire pas)', () => {
    expect(signerState({ formatVersion: 2, evidence: { kind: 'valid', fingerprint: A }, recognized: [{ fingerprint: A, retired: true }], own: A })).toBe('mine');
  });
  it('recognized : signataire reconnu', () => {
    expect(signerState({ formatVersion: 2, evidence: { kind: 'valid', fingerprint: B }, recognized: [{ fingerprint: B, retired: false }], own: A })).toBe('recognized');
  });
  it('retired : l’emporte sur recognized, quel que soit l’ordre', () => {
    const rows = [{ fingerprint: B, retired: false }, { fingerprint: B, retired: true }];
    expect(signerState({ formatVersion: 2, evidence: { kind: 'valid', fingerprint: B }, recognized: rows, own: null })).toBe('retired');
    expect(signerState({ formatVersion: 2, evidence: { kind: 'valid', fingerprint: B }, recognized: [...rows].reverse(), own: null })).toBe('retired');
  });
  it('unknown : signature juste, signataire inconnu ; own null (coffre verrouillé) ne rend jamais mine', () => {
    expect(signerState({ formatVersion: 2, evidence: { kind: 'valid', fingerprint: C }, recognized: [{ fingerprint: B, retired: false }], own: A })).toBe('unknown');
    expect(signerState({ formatVersion: 2, evidence: { kind: 'valid', fingerprint: A }, recognized: [], own: null })).toBe('unknown');
  });
  it('unsigned : v1 sans membre, v2 sans membre', () => {
    expect(signerState({ formatVersion: 1, evidence: { kind: 'absent' }, recognized: [], own: A })).toBe('unsigned');
    expect(signerState({ formatVersion: 2, evidence: { kind: 'absent' }, recognized: [], own: A })).toBe('unsigned');
  });
  it('invalid : membre mal formé ou faux ; v1 portant un membre ; empreinte mal formée', () => {
    expect(signerState({ formatVersion: 2, evidence: { kind: 'invalid' }, recognized: [{ fingerprint: B, retired: false }], own: A })).toBe('invalid');
    expect(signerState({ formatVersion: 1, evidence: { kind: 'invalid' }, recognized: [], own: null })).toBe('invalid');
    expect(signerState({ formatVersion: 1, evidence: { kind: 'valid', fingerprint: B }, recognized: [{ fingerprint: B, retired: false }], own: null })).toBe('invalid');
    for (const bad of ['', 'AA', 'A'.repeat(64), `${B}0`, '__proto__']) expect(signerState({ formatVersion: 2, evidence: { kind: 'valid', fingerprint: bad }, recognized: [], own: null })).toBe('invalid');
  });
  it('seuls mine et recognized laissent reprendre', () => {
    expect(SIGNER_STATES.filter(canResume)).toEqual(['mine', 'recognized']);
  });
});

describe('F1B — identifiant court et nom affiché', () => {
  it('shortFingerprint : 12 signes en majuscules par groupes de quatre ; vide si la forme est fausse', () => {
    expect(shortFingerprint('0123456789abcdef'.repeat(4))).toBe('0123 4567 89AB');
    expect(shortFingerprint('x')).toBe('');
    expect(shortFingerprint('A'.repeat(64))).toBe('');
  });
  it('shortSignerName est idempotent, y compris sur des paires de substituts', () => {
    for (const raw of ['Paul', ' Marie   Dupont ', 'x'.repeat(200), '😀'.repeat(100), 'é'.repeat(41), `${'a'.repeat(38)} bbbbbbbbbb`]) {
      const once = shortSignerName(raw);
      expect(shortSignerName(once)).toBe(once);
      expect([...once].length).toBeLessThanOrEqual(40);
    }
  });
});
