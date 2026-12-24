/** Signe passager (D-540) : seul son auteur peut l'écrire, seuls ceux qui ont la clé d'une portée y lisent ce qui la concerne. */
import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { drawPair } from '../../src/backend/modules/team/keys/curves';
import { closePulse, openBox, readPulse, type PulseBox } from '../../src/backend/modules/team/life/pulse';
import { TEAM_LIMITS } from '../../src/core/contracts/team';

const moi = drawPair('ed25519');
const ici = { teamId: randomUUID(), deviceId: randomUUID(), at: 1_800_000_000_000 };
const de = { teamId: ici.teamId, deviceId: ici.deviceId, signKey: moi.publicKey };
const [cleEquipe, cleProjet] = [randomBytes(32), randomBytes(32)];
const ouvert = (n: number): PulseBox['opened'] => Array.from({ length: n }, () => ({ projectId: randomUUID(), itemId: randomUUID(), kind: 'item' as const, editing: true, since: '2026-12-24T08:00:00.000Z' }));
const equipe = { key: cleEquipe, box: { scope: 'team', opened: [] } };
const projet = { key: cleProjet, box: { scope: 'project.a', opened: ouvert(1) } };

describe('signe passager', () => {
  it('chacun n’ouvre que la case dont il a la clé', () => {
    const lu = readPulse(closePulse(ici, moi, [equipe, projet]), de)!;
    expect(lu.at).toBe(ici.at);
    const ouvre = (scope: string, cle: Buffer) => lu.boxes.map((b) => openBox(b, ici, scope, cle)).filter((b) => b !== null);
    expect(ouvre('project.a', cleProjet)).toEqual([projet.box]);
    expect(ouvre('team', cleEquipe)).toEqual([equipe.box]);
    expect(ouvre('project.a', cleEquipe)).toEqual([]);
    expect(ouvre('project.b', cleProjet)).toEqual([]);
  });

  it('ne dit pas de dehors si un projet est ouvert, ni lequel', () => {
    const [sans, avec] = [closePulse(ici, moi, [equipe]), closePulse(ici, moi, [equipe, projet])];
    expect(sans.length).toBe(avec.length);
    expect(avec.toString('utf8')).not.toContain('project.a');
    expect(avec.toString('utf8')).not.toContain(projet.box.opened[0]!.itemId);
  });

  it('refuse un signe refait, changé, d’une autre équipe, d’un autre ordinateur ou d’une autre heure', () => {
    const bytes = closePulse(ici, moi, [equipe, projet]);
    expect(readPulse(bytes, de)).not.toBeNull();
    expect(readPulse(bytes, { ...de, signKey: drawPair('ed25519').publicKey })).toBeNull();
    expect(readPulse(bytes, { ...de, teamId: randomUUID() })).toBeNull();
    expect(readPulse(bytes, { ...de, deviceId: randomUUID() })).toBeNull();
    const change = (fait: (p: Record<string, unknown>) => void): Buffer => {
      const p = JSON.parse(bytes.toString('utf8')) as Record<string, unknown>;
      fait(p);
      return Buffer.from(JSON.stringify(p));
    };
    expect(readPulse(change((p) => (p.at = ici.at + 60_000)), de)).toBeNull();
    expect(readPulse(change((p) => (p.boxes as string[]).pop()), de)).toBeNull();
    expect(readPulse(change((p) => (p.plus = 1)), de)).toBeNull();
    expect(readPulse(Buffer.from('{"a":'), de)).toBeNull();
    // Une case reprise dans un autre signe ne s'ouvre pas : elle est liée à son heure.
    const [case0] = readPulse(bytes, de)!.boxes;
    expect(openBox(case0!, ici, 'team', cleEquipe)).not.toBeNull();
    expect(openBox(case0!, { ...ici, at: ici.at + 1 }, 'team', cleEquipe)).toBeNull();
  });

  it('reste sous la taille permise, à l’écriture comme à la lecture', () => {
    const lourd = Array.from({ length: 12 }, (_, i) => ({ key: cleProjet, box: { scope: `project.${i}`, opened: ouvert(20) } }));
    const bytes = closePulse(ici, moi, [equipe, ...lourd]);
    expect(bytes.length).toBeLessThanOrEqual(TEAM_LIMITS.pulseBytes);
    expect(openBox(readPulse(bytes, de)!.boxes[0]!, ici, 'team', cleEquipe)).not.toBeNull();
    expect(readPulse(Buffer.concat([bytes, Buffer.alloc(TEAM_LIMITS.pulseBytes, 0x20)]), de)).toBeNull();
  });
});
