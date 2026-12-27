/** D-749, D-750 : demandes d'un proxy lues, réponses calculées. Exemples des normes RFC 7616 et RFC 7617. */
import { describe, expect, it } from 'vitest';
import { basicProof, digestProof, parseChallenges } from '../../src/backend/util/proxy-challenge';
import { carriesNtlm, windowsAccount } from '../../src/backend/util/windows-login';

const lu = (...v: string[]) => parseChallenges(v).map((c) => [c.scheme, c.token, { ...c.params }]);

describe('demandes d’un proxy', () => {
  it('une par ligne, ou plusieurs sur la même', () => {
    const attendu = [['negotiate', null, {}], ['ntlm', null, {}], ['basic', null, { realm: 'a, "b"' }]];
    expect(lu('Negotiate', 'NTLM', 'Basic realm="a, \\"b\\""')).toEqual(attendu);
    expect(lu('Negotiate, NTLM, Basic realm="a, \\"b\\""')).toEqual(attendu);
    expect(lu('negotiate TlRM/+==, Digest realm=x , nonce="n",qop="auth"')).toEqual([['negotiate', 'TlRM/+==', {}], ['digest', null, { realm: 'x', nonce: 'n', qop: 'auth' }]]);
  });
  it('genre inconnu passé, texte illisible ou caractère de commande écarté', () => {
    expect(lu('Bearer realm="x", Basic realm="y"')).toEqual([['basic', null, { realm: 'y' }]]);
    expect(lu('', ',,', '=', 'Basic realm="a\rb"')).toEqual([]);
    expect(lu('Digest __proto__="x", nonce="n"')).toEqual([['digest', null, { ['__proto__']: 'x', nonce: 'n' }]]);
  });
});

describe('réponses', () => {
  it('Basic', () => expect(basicProof('Aladdin', 'open sesame')).toBe('Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ=='));
  it('Digest, exemples de la norme', () => {
    const demande = (algorithm: string) => parseChallenges([`Digest realm="http-auth@example.org", qop="auth, auth-int", algorithm=${algorithm}, nonce="7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v", opaque="FQhe/qaU925kfnzjCev0ciny7QMkPqMAFRtzCUYo5tdS"`])[0]!;
    const calcule = (a: string) => digestProof(demande(a), { username: 'Mufasa', password: 'Circle of Life' }, { method: 'GET', uri: '/dir/index.html' }, 1, 'f2/wE4q74E6zIJEtWaHKaf5wv/H5QzzpXusqGemxURZJ');
    expect(calcule('MD5')).toContain('response="8ca523f5e9506fed4657c9700eebdbec"');
    expect(calcule('SHA-256')).toContain('response="753927fa0e85d155564e2e272a28d1802ca10daf4496794697cf8db5856cb6c1"');
    expect(calcule('SHA-512-256')).toBeNull();
  });
  it('rien de ce que donne le proxy ne peut ouvrir un autre en-tête', () => {
    const c = parseChallenges(['Digest realm="a\\\\\\"b", nonce="n\\"x"'])[0]!;
    const r = digestProof(c, { username: 'no"m', password: 'p' }, { method: 'CONNECT', uri: 'h:443' })!;
    expect(r).toContain('realm="a\\\\\\"b"');
    expect(r).toContain('username="no\\"m"');
    expect(r).not.toMatch(/\p{Cc}/u);
  });
});

describe('compte Windows', () => {
  it('formes d’un identifiant', () => {
    expect(windowsAccount('ORG\\camille')).toEqual({ user: 'camille', domain: 'ORG' });
    expect(windowsAccount('camille@exemple.test')).toEqual({ user: 'camille@exemple.test', domain: '' });
  });
  it('empreinte NTLM reconnue, seule ou dans une enveloppe', () => {
    expect(carriesNtlm(Buffer.from('NTLMSSP\0\x01'))).toBe(true);
    expect(carriesNtlm(Buffer.from('\x60\x48\x06NTLMSSP\0\x01', 'latin1'))).toBe(true);
    expect(carriesNtlm(Buffer.from('\x60\x82ticket', 'latin1'))).toBe(false);
  });
});
