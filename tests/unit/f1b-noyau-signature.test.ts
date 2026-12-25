/**
 * F1B étape 1 — message signé et forme du membre `signature` (noyau pur). Essais écrits dans la même passe que le code :
 * le rouge a été constaté avant le code (module absent), voir le Journal de la fiche.
 */
import { generateKeyPairSync, sign, verify, createPublicKey } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PROJECT_FILE_FORMAT, PROJECT_FILE_FORMAT_VERSION, PROJECT_FILE_LIMITS } from '../../src/core/contracts/project-file';
import { PLACEHOLDER_SIGNATURE_MEMBER, PROJECT_SIGNATURE_DOMAIN, SIGNATURE_BYTES, SIGNATURE_PUBLIC_KEY_BYTES } from '../../src/core/contracts/project-signature';
import { parseProjectFileHeader } from '../../src/core/domain/project-file';
import { parseSignatureMember, signedMessage } from '../../src/core/domain/project-signature';

const SHA = 'a'.repeat(64);
const baseHeader = (): Record<string, any> => ({
  format: PROJECT_FILE_FORMAT,
  formatVersion: PROJECT_FILE_FORMAT_VERSION,
  createdAt: '2026-10-29T10:00:00.000Z',
  createdBy: { id: '0192f0aa-0000-7000-8000-000000000001', name: 'Paul' },
  appVersion: '1.0.0',
  origin: { workspaceId: '0192f0aa-0000-7000-8000-000000000002', workspaceName: 'Espace de Paul' },
  project: { id: '0192f0aa-0000-7000-8000-000000000003', name: 'Déménagement', code: 'DEM', status: 'active', methodKey: 'simple', methodVersion: '1.0.0' },
  schema: { migrations: ['core.0001_init'] },
  history: { events: 2, head: { eventId: '0192f0aa-0000-7000-8000-000000000004', at: '2026-10-29T09:00:00.000Z' } },
  counts: { projects: 1, items: 3 },
  body: { bytes: 120, sha256: SHA },
  relay: { v: 1, relayId: 'r1', to: 'Marie', until: '2026-12-01', headEventId: 'e1', from: { id: 'p', name: 'Paul' } },
});
const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const line = (h: object): Uint8Array => enc(`${JSON.stringify(h)}\n{"x":1}`);

function realMember(h: object) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const sig = sign(null, Buffer.from(signedMessage(h), 'utf8'), privateKey);
  return { member: { v: 1, alg: 'ed25519', publicKey: spki.toString('base64'), signature: sig.toString('base64') }, publicKey, spki, sig };
}

describe('F1B — signedMessage', () => {
  it('commence par l’étiquette de domaine et ne contient jamais le membre signature', () => {
    const m = signedMessage({ ...baseHeader(), signature: { v: 1, alg: 'ed25519', publicKey: 'x', signature: 'y' } });
    expect(m.startsWith(PROJECT_SIGNATURE_DOMAIN)).toBe(true);
    expect(m).not.toContain('"signature"');
    expect(signedMessage(baseHeader())).toBe(m);
  });
  it('est déterministe et indépendant de l’ordre des clés, à toute profondeur', () => {
    const a = baseHeader();
    const b: Record<string, any> = {};
    for (const k of Object.keys(a).reverse()) b[k] = a[k];
    b.createdBy = { name: 'Paul', id: a.createdBy.id };
    b.relay = { headEventId: 'e1', until: '2026-12-01', to: 'Marie', relayId: 'r1', v: 1, from: { name: 'Paul', id: 'p' } };
    expect(signedMessage(b)).toBe(signedMessage(a));
    expect(signedMessage(a)).toBe(signedMessage(a));
  });
  const changes: [string, (h: Record<string, any>) => void][] = [
    ['createdAt', (h) => (h.createdAt = '2026-10-29T10:00:01.000Z')],
    ['createdBy.id', (h) => (h.createdBy.id = 'autre')],
    ['createdBy.name', (h) => (h.createdBy.name = 'Pau1')],
    ['appVersion', (h) => (h.appVersion = '1.0.1')],
    ['origin', (h) => (h.origin.workspaceName = 'Autre')],
    ['project.id', (h) => (h.project.id = 'autre')],
    ['project.name', (h) => (h.project.name = 'Autre')],
    ['project.code', (h) => (h.project.code = 'X')],
    ['project.status', (h) => (h.project.status = 'closed')],
    ['project.methodKey', (h) => (h.project.methodKey = 'autre')],
    ['project.methodVersion', (h) => (h.project.methodVersion = '2.0.0')],
    ['schema', (h) => h.schema.migrations.push('projectfile.0002_project_signers')],
    ['history', (h) => (h.history.events = 3)],
    ['counts', (h) => (h.counts.items = 4)],
    ['body.bytes', (h) => (h.body.bytes = 121)],
    ['body.sha256', (h) => (h.body.sha256 = 'b'.repeat(64))],
    ['relay.to', (h) => (h.relay.to = 'Léa')],
    ['relay.until', (h) => (h.relay.until = '2027-01-01')],
    ['relay.relayId', (h) => (h.relay.relayId = 'r2')],
    ['relay.headEventId', (h) => (h.relay.headEventId = 'e2')],
    ['relay retiré', (h) => delete h.relay],
    ['relay ajouté', (h) => (h.relay.extra = 1)],
  ];
  for (const [name, change] of changes)
    it(`change si un seul champ change : ${name}`, () => {
      const h = baseHeader();
      change(h);
      expect(signedMessage(h)).not.toBe(signedMessage(baseHeader()));
    });
  it('refuse les clés __proto__, constructor et prototype à toute profondeur', () => {
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      const top = JSON.parse(`{"${key}":1}`);
      expect(() => signedMessage(top)).toThrow();
      const deep = baseHeader();
      deep.relay = JSON.parse(`{"a":[{"b":{"${key}":1}}]}`);
      expect(() => signedMessage(deep)).toThrow();
    }
  });
  it('relay libre : nombres limites, Unicode, substituts isolés, ordre des clés — déterminisme', () => {
    const h = baseHeader();
    h.relay = { n: [0, -0, 1e21, 1.5e-7, Number.MAX_SAFE_INTEGER], s: 'é́😀', z: 1, a: { y: 1, x: 2 } };
    const first = signedMessage(h);
    const reordered = { ...h, relay: { a: { x: 2, y: 1 }, z: 1, s: 'é́😀', n: [0, -0, 1e21, 1.5e-7, Number.MAX_SAFE_INTEGER] } };
    expect(signedMessage(reordered)).toBe(first);
    // Un substitut isolé passe par JSON.stringify en échappement \udXXX : stable, et différent d'un autre texte.
    const lone = { ...h, relay: { s: '\ud800' } };
    expect(signedMessage(lone)).toBe(signedMessage({ ...h, relay: { s: '\ud800' } }));
    expect(signedMessage(lone)).not.toBe(signedMessage({ ...h, relay: { s: '\ud801' } }));
  });
  it('JSON.parse garde la dernière de deux clés dupliquées : le message suit l’objet jugé, pas le texte', () => {
    const parsed = JSON.parse('{"format":"x","relay":{"a":1,"a":2}}');
    expect(signedMessage(parsed)).toBe(signedMessage({ format: 'x', relay: { a: 2 } }));
  });
});

describe('F1B — membre signature', () => {
  it('accepte un vrai membre (clé de 44 octets, signature de 64 octets) et la signature se vérifie avec node:crypto', () => {
    const h = baseHeader();
    const { member, publicKey, sig, spki } = realMember(h);
    expect(spki.length).toBe(SIGNATURE_PUBLIC_KEY_BYTES);
    expect(sig.length).toBe(SIGNATURE_BYTES);
    expect(parseSignatureMember(member)).toEqual(member);
    expect(verify(null, Buffer.from(signedMessage(h), 'utf8'), createPublicKey({ key: spki, format: 'der', type: 'spki' }), sig)).toBe(true);
    void publicKey;
  });
  it('le membre fictif a la même longueur encodée qu’un vrai membre', () => {
    const { member } = realMember(baseHeader());
    expect(JSON.stringify(PLACEHOLDER_SIGNATURE_MEMBER).length).toBe(JSON.stringify(member).length);
    expect(parseSignatureMember(PLACEHOLDER_SIGNATURE_MEMBER)).not.toBeNull();
  });
  it('refuse tout écart de forme', () => {
    const { member } = realMember(baseHeader());
    const bad: [string, unknown][] = [
      ['v inconnu', { ...member, v: 2 }],
      ['alg autre', { ...member, alg: 'ed448' }],
      ['alg absent', { ...member, alg: undefined }],
      ['champ en plus', { ...member, extra: 1 }],
      ['clé trop courte', { ...member, publicKey: member.publicKey.slice(0, 56) + '=' }],
      ['clé trop longue', { ...member, publicKey: member.publicKey.replace('=', 'AAAA') }],
      ['signature courte', { ...member, signature: member.signature.slice(0, 80) + '==' }],
      ['base64 non canonique (bits de bourrage non nuls)', { ...member, publicKey: member.publicKey.slice(0, 58) + 'B=' }],
      ['base64 avec espace', { ...member, signature: ' ' + member.signature.slice(1) }],
      ['base64url', { ...member, signature: member.signature.replace(/\+/g, '-') + (member.signature.includes('+') ? '' : '') }],
      ['chaînes non texte', { ...member, publicKey: 12 }],
      ['tableau', [member]],
      ['null', null],
      ['texte', 'abc'],
    ];
    for (const [name, v] of bad) {
      // Le cas base64url n'est un cas faux que si la signature tirée contenait un « + » ; sinon il est identique au bon membre.
      if (name === 'base64url' && !member.signature.includes('+')) continue;
      expect(parseSignatureMember(v), name).toBeNull();
    }
  });
  it('un base64 non canonique n’est jamais accepté même si node le décode : bits de bourrage non nuls', () => {
    const { member } = realMember(baseHeader());
    const last = member.signature[85]!;
    const other = last === 'B' ? 'C' : 'B';
    expect(parseSignatureMember({ ...member, signature: member.signature.slice(0, 85) + other + '==' })).toBeNull();
  });
});

describe('F1B — versions du fichier', () => {
  it('v1 sans signature, v2 sans signature : en-tête lu (le jugement est unsigned, par signerState)', () => {
    const v1 = baseHeader();
    v1.formatVersion = 1;
    expect(parseProjectFileHeader(line(v1)).ok).toBe(true);
    expect(parseProjectFileHeader(line(baseHeader())).ok).toBe(true);
  });
  it('v2 avec membre signature (même mal formé) : en-tête lu, jugé plus tard (invalid), jamais not_project_file', () => {
    const h = baseHeader();
    h.signature = { n: 'importe quoi' };
    const r = parseProjectFileHeader(line(h));
    expect(r.ok).toBe(true);
  });
  it('v4 : too_new, avant tout', () => {
    const h = baseHeader();
    h.formatVersion = PROJECT_FILE_FORMAT_VERSION + 1;
    expect(parseProjectFileHeader(line(h))).toMatchObject({ ok: false, reason: 'too_new' });
  });
  it('la version du contrat est 3', () => {
    expect(PROJECT_FILE_FORMAT_VERSION).toBe(3);
  });
  it('la place d’un membre signature fictif tient dans la borne de l’en-tête avec la marge de relay maximale', () => {
    const h = baseHeader();
    h.relay = { x: 'y'.repeat(PROJECT_FILE_LIMITS.relayBytes - 20) };
    h.signature = PLACEHOLDER_SIGNATURE_MEMBER;
    expect(JSON.stringify(h).length).toBeLessThan(PROJECT_FILE_LIMITS.headerBytes);
  });
});
