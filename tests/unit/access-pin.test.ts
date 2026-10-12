/**
 * Empreinte locale d'un code de compte (CH-96, SEC-B-15) : `pin.ts` — aller-retour code/empreinte scrypt,
 * sel unique par pose, comparaison en temps constant, refus borné d'un enregistrement illisible ou hostile.
 * Le code en clair ne figure jamais dans l'empreinte.
 */
import { describe, expect, it } from 'vitest';
import { PIN_KDF, makePinVerifier, verifyPin } from '../../src/backend/modules/access/pin';
import { PosError } from '../../src/core/contracts/errors';

describe('empreinte du code local d’un compte (CH-96)', () => {
  it('le bon code est vérifié, un code différent est refusé', () => {
    const v = makePinVerifier('mon code 42');
    expect(verifyPin('mon code 42', v)).toBe(true);
    expect(verifyPin('mon code 43', v)).toBe(false);
    expect(verifyPin('', v)).toBe(false);
    expect(verifyPin('MON CODE 42', v)).toBe(false);
  });

  it('deux poses du même code donnent deux empreintes différentes (sel aléatoire)', () => {
    const a = makePinVerifier('code identique');
    const b = makePinVerifier('code identique');
    expect(a).not.toBe(b);
    expect(verifyPin('code identique', a)).toBe(true);
    expect(verifyPin('code identique', b)).toBe(true);
  });

  it('l’empreinte est un enregistrement scrypt borné : jamais le code en clair', () => {
    const v = makePinVerifier('sésame-ouvert');
    expect(v).not.toContain('sésame-ouvert');
    const rec = JSON.parse(v) as { v: number; algo: string; N: number; r: number; p: number; salt: string; hash: string };
    expect(rec.v).toBe(1);
    expect(rec.algo).toBe('scrypt');
    expect(rec.N).toBe(PIN_KDF.N);
    expect(rec.r).toBe(PIN_KDF.r);
    expect(rec.p).toBe(PIN_KDF.p);
    expect(Buffer.from(rec.salt, 'base64').length).toBe(PIN_KDF.saltBytes);
    expect(Buffer.from(rec.hash, 'base64').length).toBe(PIN_KDF.hashBytes);
  });

  it('un enregistrement illisible ou hostile est refusé (`VALIDATION`, jamais faux ni vrai silencieux)', () => {
    const bad = (stored: string) => {
      try {
        verifyPin('x', stored);
        return null;
      } catch (e) {
        return e as PosError;
      }
    };
    for (const stored of [
      '',
      'pas du json',
      'null',
      '{}',
      '{"v":2,"algo":"scrypt","N":32768,"r":8,"p":1,"salt":"AA==","hash":"AA=="}',
      '{"v":1,"algo":"pbkdf2","N":32768,"r":8,"p":1,"salt":"AA==","hash":"AA=="}',
      // N hors bornes (2^30 : dérivation démesurée refusée avant allocation)
      JSON.stringify({ v: 1, algo: 'scrypt', N: 2 ** 30, r: 8, p: 1, salt: Buffer.alloc(16).toString('base64'), hash: Buffer.alloc(32).toString('base64') }),
      // N non puissance de deux
      JSON.stringify({ v: 1, algo: 'scrypt', N: 3000, r: 8, p: 1, salt: Buffer.alloc(16).toString('base64'), hash: Buffer.alloc(32).toString('base64') }),
      // sel trop court, empreinte d'une autre taille, base64 tronqué
      JSON.stringify({ v: 1, algo: 'scrypt', N: 2 ** 15, r: 8, p: 1, salt: Buffer.alloc(4).toString('base64'), hash: Buffer.alloc(32).toString('base64') }),
      JSON.stringify({ v: 1, algo: 'scrypt', N: 2 ** 15, r: 8, p: 1, salt: Buffer.alloc(16).toString('base64'), hash: Buffer.alloc(8).toString('base64') }),
      '{"v":1,"algo":"scrypt","N":32768,"r":8,"p":1,"salt":"%%%","hash":"%%%"}',
    ]) {
      const e = bad(stored);
      expect(e, stored).toBeInstanceOf(PosError);
      expect(e!.code).toBe('VALIDATION');
      expect((e!.details as { accountCode?: string }).accountCode).toBe('unreadable');
    }
  });

  it('une empreinte modifiée (sel ou hash altéré) refuse le code', () => {
    const rec = JSON.parse(makePinVerifier('le bon')) as { salt: string; hash: string; v: number; algo: string; N: number; r: number; p: number };
    rec.hash = Buffer.alloc(32, 7).toString('base64');
    expect(verifyPin('le bon', JSON.stringify(rec))).toBe(false);
    rec.salt = Buffer.alloc(16, 3).toString('base64');
    expect(verifyPin('le bon', JSON.stringify(rec))).toBe(false);
  });
});
