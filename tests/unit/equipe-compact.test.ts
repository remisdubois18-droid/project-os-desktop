/** D-683 : corps d'un lot réduit avant d'être fermé. Mêmes octets partout, anciens lots relus, développement borné. */
import { createHash, randomBytes } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { compact, expand } from '../../src/backend/modules/team/keys/compact';
import { closeAgain, isSignedBy, openOp, readEnvelope, sealOp } from '../../src/backend/modules/team/keys/envelope';
import { drawIdentity } from '../../src/backend/modules/team/keys/identity';
import { drawScopeKey } from '../../src/backend/modules/team/keys/scope-keys';
import { TEAM_ENVELOPE_VERSION, TEAM_LIMITS, type TeamHeader, type TeamOp } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const texte = (n: number): TeamOp => ({
  id: uuid(n), gestureId: uuid(n + 1), memberId: uuid(3), method: 'items.update', at: '2026-12-27T08:00:00.000Z', schema: 'b'.repeat(64), part: { n: 1, of: 1 },
  rows: [{ table: 'items', key: [uuid(9)], kind: 'update', cells: [{ column: 'title', value: `Écrire le cahier des charges n° ${n}` }, { column: 'updated_at', value: '2026-12-27T08:00:00.000Z' }] }], files: [], acts: [],
});
const octets = (op: TeamOp): Buffer => Buffer.from(JSON.stringify(op), 'utf8');
const empreinte = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

describe('corps réduit', () => {
  it('le format est figé : un lot refait ailleurs, ou dans un an, retrouve les octets signés', () => {
    // Une empreinte qui change ici, c'est un format qui change : les lots déjà signés ne se referaient plus. Il faut alors une nouvelle version d'enveloppe.
    const longs = Buffer.from(Array.from({ length: 3000 }, (_, i) => `${(i * 7919) % 1009} ${'abcdefgh'.slice(i % 8)}`).join(','), 'utf8');
    expect([empreinte(compact(octets(texte(1)))), empreinte(compact(longs)), empreinte(compact(new Uint8Array()))]).toMatchInlineSnapshot(`
      [
        "5ae0fca75e884f6d63352bcc9e3be36bd45b49ba170650b2b593be903d12983c",
        "2e2f60f25b166cf787fa0c8a362137b5f3b67dbb4dbc3a0b1d9ab08c69e763cb",
        "9b4fb24edd6d1d8830e272398263cdbf026b97392cc35387b991dc0248a628f9",
      ]
    `);
  });

  it('se rouvre à l’identique : vide, petit, répété, au hasard, plein', () => {
    const cas = [Buffer.alloc(0), Buffer.from('é'), octets(texte(2)), Buffer.alloc(300_000, 'ab'), randomBytes(200_000), Buffer.concat([randomBytes(40_000), Buffer.alloc(TEAM_LIMITS.opBytes - 40_000, 'x')])];
    for (const bytes of cas) expect(expand(compact(bytes)).equals(bytes)).toBe(true);
    for (let i = 0; i < 300; i++) {
      const bytes = Buffer.from(Array.from({ length: i * 3 }, () => 'aé{"'[Math.floor(Math.random() * 4)]).join(''), 'utf8');
      expect(expand(compact(bytes)).equals(bytes)).toBe(true);
    }
  });

  it('un petit lot prend moins de la moitié de sa place', () => {
    const op = octets(texte(3));
    expect(compact(op).length).toBeLessThan(op.length / 2);
  });

  it('un contenu qui se développerait sans fin n’est pas ouvert', () => {
    expect(() => expand(deflateRawSync(Buffer.alloc(TEAM_LIMITS.opBytes + 1, 'a')))).toThrow();
  });
});

describe('enveloppe', () => {
  const me = drawIdentity(new MemorySecretStore(), newId());
  const { keyId, key } = drawScopeKey();
  const entete = (version: 1 | 2): TeamHeader => ({
    format: 'project-os/team-op', version, teamId: me.teamId, scope: { kind: 'team' }, deviceId: me.deviceId, seq: 1, previous: null, stamp: `000000000000001:0000:${me.deviceId}`, seen: {}, teamSeen: {}, keyId,
  });

  it.each([1, 2] as const)('version %i : se relit, se vérifie, s’ouvre et se refait à l’identique', (version) => {
    const op = texte(4);
    const ferme = sealOp(me, entete(version), op, key);
    const lu = readEnvelope(ferme.bytes)!;
    expect(isSignedBy(lu.seal, me.signing.publicKey)).toBe(true);
    expect(openOp(lu.envelope, key)).toEqual(op);
    expect(closeAgain(ferme.seal, op, key, ferme.sha256)?.equals(ferme.bytes)).toBe(true);
  });

  it('la version écrite aujourd’hui est la réduite, et prend moins de place ; une version à venir ne se lit pas', () => {
    expect(TEAM_ENVELOPE_VERSION).toBe(2);
    expect(sealOp(me, entete(2), texte(5), key).bytes.length).toBeLessThan(sealOp(me, entete(1), texte(5), key).bytes.length);
    expect(readEnvelope(Buffer.from(sealOp(me, entete(2), texte(5), key).bytes.toString('utf8').replace('"version":2', '"version":3')))).toBeNull();
  });

  it('une version changée en route ne passe pas : elle est signée et liée au contenu', () => {
    const faux = readEnvelope(Buffer.from(sealOp(me, entete(2), texte(6), key).bytes.toString('utf8').replace('"version":2', '"version":1')))!;
    expect(isSignedBy(faux.seal, me.signing.publicKey)).toBe(false);
    expect(openOp(faux.envelope, key)).toBeNull();
  });
});
