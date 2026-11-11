/**
 * SM-20 (3) — contrôle des présences : option de la méthode (`modules.meetings.attendanceCheck`), active par défaut (ARB-R-30). Essai sous
 * Demande D2 de la fiche (écriture de `api/meetings.ts`, `core/meetings/config.ts`, `meetings/service.ts`). Application réelle.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string };
let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const refus = (p: Promise<unknown>): Promise<Refus> => p.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);

/** `presences` : valeur de l'option ; `undefined` : option absente (comme toute méthode d'avant). */
function methode(key: string, presences?: boolean): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.formatVersion = 2;
  d.modules = {
    meetings: {
      meetingTypes: [{ key: 'copil', label: 'Comité de pilotage', sections: [{ key: 'participants', kind: 'participants', title: 'Participants' }] }],
      ...(presences === undefined ? {} : { attendanceCheck: presences }),
    },
  };
  return d as MethodDefinition;
}
/** Réunion planifiée avec un participant dont la présence n'est pas qualifiée. */
async function reunion(def: MethodDefinition): Promise<Json> {
  await app.call('methods.importDefinition', { definition: def });
  const projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key })).id as string;
  const m = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-11-20' });
  await app.call('meetings.addParticipant', { meetingId: m.meeting.id, name: 'Zoé' });
  return m.meeting;
}
const tenir = (m: Json) => app.call('items.transition', { id: m.id, rev: m.rev, to: 'tenue' });

describe('SM-20 (3) — fin d’une réunion et présences', () => {
  it('option absente : le contrôle reste actif (rien ne change pour une méthode d’avant) ; la phrase nomme le participant', async () => {
    const m = await reunion(methode('user.sm20_defaut'));
    const r = await refus(tenir(m));
    expect(r.code).toBe('TRANSITION_BLOCKED');
    expect(r.message).toMatch(/présence de ce participant n’est pas qualifiée : Zoé/);
  });
  it('option à « vrai » : actif aussi', async () => {
    const m = await reunion(methode('user.sm20_vrai', true));
    expect((await refus(tenir(m))).code).toBe('TRANSITION_BLOCKED');
  });
  it('option désactivée : la fin passe sans qualifier les présences ; la présence reste « inconnue » ; aucune autre garde ne bouge', async () => {
    const m = await reunion(methode('user.sm20_faux', false));
    const fin = (await tenir(m)) as Json;
    expect(fin.state).toBe('tenue');
    const detail = await app.call('meetings.get', { meetingId: m.id });
    expect(detail.participants[0]!.attendance).toBe('unknown');
  });
  it('la lecture de la configuration rend l’option : « faux » quand elle est désactivée, absente sinon ; la source reste « method »', async () => {
    await app.call('methods.importDefinition', { definition: methode('user.sm20_cfg', false) });
    await app.call('methods.importDefinition', { definition: methode('user.sm20_cfg2') });
    const p1 = (await app.call('projects.create', { name: 'P1', methodKey: 'user.sm20_cfg' })).id as string;
    const p2 = (await app.call('projects.create', { name: 'P2', methodKey: 'user.sm20_cfg2' })).id as string;
    const off = await app.call('meetings.config', { projectId: p1 });
    expect(off.source).toBe('method');
    expect(off.config.attendanceCheck).toBe(false);
    expect((await app.call('meetings.config', { projectId: p2 })).config).not.toHaveProperty('attendanceCheck');
  });
});
