/** D-533 : identité d'un ordinateur dans une équipe (coffre du poste seulement) et code d'invitation. */
import { describe, expect, it } from 'vitest';
import { MemorySecretStore, scopedSecrets, vaultLockedError, type SecretStore } from '../../src/backend/app/secrets';
import { agree, drawPair, pairFrom, secretOf, signBytes, verifyBytes } from '../../src/backend/modules/team/keys/curves';
import { drawIdentity, forgetIdentity, readIdentity } from '../../src/backend/modules/team/keys/identity';
import { controlWords, drawInvitationCode, fromCode, readInvitationCode } from '../../src/backend/modules/team/members/invitation-code';

const TEAM = '00000000-0000-7000-8000-000000000001';
const OTHER = '00000000-0000-7000-8000-000000000002';
const message = Buffer.from('lot');

describe('courbes', () => {
  it('relit une clé gardée, signe et contrôle', () => {
    const pair = drawPair('ed25519');
    const again = pairFrom('ed25519', secretOf(pair));
    expect(again.publicKey).toBe(pair.publicKey);
    expect(Buffer.from(pair.publicKey, 'base64')).toHaveLength(32);
    const signature = signBytes(again, message);
    expect(verifyBytes(pair.publicKey, message, signature)).toBe(true);
    expect(verifyBytes(pair.publicKey, Buffer.from('lots'), signature)).toBe(false);
    expect(verifyBytes(drawPair('ed25519').publicKey, message, signature)).toBe(false);
    expect(verifyBytes('abc', message, signature)).toBe(false);
  });
  it('donne le même secret des deux côtés, et refuse un point d’ordre faible', () => {
    const [a, b] = [drawPair('x25519'), drawPair('x25519')];
    expect(agree(a, b.publicKey)).toEqual(agree(b, a.publicKey));
    expect(() => agree(a, Buffer.alloc(32).toString('base64'))).toThrow();
  });
  it('suit les exemples publiés (RFC 8032 et RFC 7748)', () => {
    const b64 = (hex: string) => Buffer.from(hex, 'hex').toString('base64');
    const signer = pairFrom('ed25519', b64('9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60'));
    expect(signer.publicKey).toBe(b64('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a'));
    const nine = `09${'00'.repeat(31)}`;
    expect(agree(pairFrom('x25519', b64(nine)), b64(nine)).toString('hex')).toBe('422c8e7a6227d7bca1350b3e2bb7279f7897b87bb6854b783c60e80311ae3079');
  });
});

describe('identité', () => {
  it('ne vit que dans la vue « team » du coffre, une entrée par ordinateur déclaré', () => {
    const store = new MemorySecretStore();
    const secrets = scopedSecrets(store, 'team');
    const one = drawIdentity(secrets, TEAM);
    const two = drawIdentity(secrets, TEAM);
    expect(store.keys()).toEqual([`team/${TEAM}.${one.deviceId}`, `team/${TEAM}.${two.deviceId}`].sort());
    const read = readIdentity(secrets, TEAM, one.deviceId);
    expect(read.state === 'ready' && [read.identity.signing.publicKey, read.identity.exchange.publicKey]).toEqual([one.signing.publicKey, one.exchange.publicKey]);
    expect(readIdentity(secrets, OTHER, one.deviceId)).toEqual({ state: 'none' });
    expect(forgetIdentity(secrets, TEAM, one.deviceId)).toBe(true);
    expect(readIdentity(secrets, TEAM, one.deviceId)).toEqual({ state: 'none' });
    expect(readIdentity(secrets, TEAM, two.deviceId).state).toBe('ready');
  });
  it('coffre verrouillé : le dit, et n’écrit rien', () => {
    const locked: SecretStore = { available: () => true, keys: () => [], get: () => { throw vaultLockedError(); }, set: () => { throw vaultLockedError(); }, delete: () => { throw vaultLockedError(); } };
    expect(readIdentity(locked, TEAM, OTHER)).toEqual({ state: 'locked' });
    expect(() => drawIdentity(locked, TEAM)).toThrow(/verrouillé/);
  });
  it('coffre hors service ou entrée abîmée : jamais une identité de remplacement', () => {
    expect(() => drawIdentity(new MemorySecretStore(false), TEAM)).toThrow(/coffre/i);
    const store = new MemorySecretStore();
    store.set(`team/${TEAM}.${OTHER}`, '{"v":1,"signing":"abc","exchange":"abc"}');
    expect(readIdentity(store, TEAM, OTHER)).toEqual({ state: 'unavailable' });
  });
});

describe('code d’invitation', () => {
  it('se relit malgré la casse, les espaces et les signes voisins', () => {
    const code = drawInvitationCode();
    expect(code).toMatch(/^([0-9A-Z]{4}-){6}[0-9A-Z]{4}$/);
    expect(readInvitationCode(` ${code.toLowerCase().replace(/-/g, ' ')}\n`)).toBe(code);
    expect(readInvitationCode(code.replace(/0/g, 'o').replace(/1/g, 'l'))).toBe(code);
    expect(readInvitationCode(code.replace(/-/g, '–'))).toBe(code);
  });
  it('dit une faute de frappe et un code coupé', () => {
    const refused = Array.from({ length: 200 }, () => {
      const code = drawInvitationCode();
      const typo = (code[0] === 'A' ? 'B' : 'A') + code.slice(1);
      try {
        readInvitationCode(typo);
        return false;
      } catch {
        return true;
      }
    }).filter(Boolean).length;
    expect(refused).toBeGreaterThan(195);
    expect(() => readInvitationCode(drawInvitationCode().slice(0, -1))).toThrow(/faute de frappe/);
    expect(() => readInvitationCode('')).toThrow(/faute de frappe/);
  });
  it('donne une valeur par usage, et des mots qui dépendent de tout l’échange', () => {
    const code = drawInvitationCode();
    expect(fromCode(code, 'nom').equals(fromCode(code, 'cle'))).toBe(false);
    expect(controlWords(Buffer.from('a'))).toBe(controlWords(Buffer.from('a')));
    expect(controlWords(Buffer.from('a'))).not.toBe(controlWords(Buffer.from('b')));
    expect(controlWords(Buffer.from('a')).split(' · ')).toHaveLength(3);
  });
});
