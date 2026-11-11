/** Revue adverse SM-26 : fichier du projet — la table neuve passe-t-elle sans perte ? */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { phasesMethod } from '../../src/core/methods/builtin';
import { poste, testEnv, type TestEnv } from './f1a-montage';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p); // eslint-disable-line @typescript-eslint/no-explicit-any
const KEY = 'user.zrf';
let env: TestEnv;

beforeAll(() => {
  env = testEnv();
});
afterAll(() => env?.cleanup());

describe('revue SM-26 — fichier du projet', () => {
  it('F0 témoin : un projet migré sans élément resté derrière voyage', () => scenario(false));
  it('F1 les décisions (migration_resolutions) voyagent sans perte (fichier accepté, décisions et attendus identiques)', () => scenario(true));
});

async function scenario(avecDecisions: boolean): Promise<void> {
  {
    const out = join(env.root, 'echanges');
    mkdirSync(out, { recursive: true });
    const tag = avecDecisions ? 'x' : 'y';
    const a = (await poste(env, `Paul${tag}`)).app;
    const b = (await poste(env, `Marie${tag}`)).app;
    const d: Souple = structuredClone(phasesMethod);
    Object.assign(d, { key: KEY, version: '1.0.0', name: 'M', formatVersion: 2 });
    d.phases = [
      { key: 'cadrage', label: 'Cadrage', exit: { id: 's1', label: 'S1', derogable: true, checks: [] } },
      { key: 'real', label: 'Réal', exit: { id: 's2', label: 'S2', derogable: true, checks: [] } },
    ];
    d.closure = { id: 'fin', derogable: true, checks: [] };
    d.deliverables = [];
    d.expectedMeetings = [];
    await call(a, 'methods.importDefinition', { definition: d });
    const id = (await call(a, 'projects.create', { name: 'P', methodKey: KEY })).id as string;
    const rev = async (x: BackendApp) => (await call(x, 'projects.get', { id })).project.rev as number;
    await call(a, 'phases.decide', { projectId: id, rev: await rev(a), phaseKey: 'cadrage', kind: 'approved' });
    const draft = await call(a, 'methods.createDraft', { from: { key: KEY, version: '1.0.0' } });
    const def: Souple = structuredClone(draft.definition);
    if (avecDecisions) def.phases.unshift({ key: 'etude', label: 'Étude', exit: { id: 's0', label: 'S0', derogable: true, checks: [] } });
    (def.deliverables ??= []).push({ id: 'doc_c', label: 'Charte', phase: avecDecisions ? 'cadrage' : 'real', typeKey: 'livrable', obligation: 'required' });
    await call(a, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await call(a, 'methods.publish', { key: draft.key, version: draft.version });
    if (avecDecisions) {
      await call(a, 'projects.migrate', { id, rev: await rev(a), toVersion: draft.version, resolutions: { 'phase:etude': 'not_applicable', 'deliverable:doc_c': 'complete' } });
      await call(a, 'projects.resolveLeftBehind', { id, rev: await rev(a), key: 'phase:etude', decision: 'complete' });
    } else await call(a, 'projects.migrate', { id, rev: await rev(a), toVersion: draft.version });
    // Marie reçoit les deux versions de la méthode puis le projet
    await call(b, 'methods.importDefinition', { definition: d });
    const full = await call(a, 'methods.get', { key: KEY, version: draft.version });
    await call(b, 'methods.importDefinition', { definition: full.definition });
    const f = join(out, `p${tag}.posprojet`);
    await call(a, 'projectfile.build', { projectId: id, filePath: f, plain: true });
    const insp = await call(b, 'projectfile.inspect', { filePath: f }).catch((e: any) => { console.log('ERR', JSON.stringify(e.details), e.message); throw e; });
    await call(b, 'projectfile.apply', { filePath: f, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const da = await call(a, 'projects.resolutions', { id });
    const db = await call(b, 'projects.resolutions', { id });
    expect(db).toEqual(da);
    expect(db).toHaveLength(avecDecisions ? 3 : 0);
    const ea = (await call(a, 'phases.overview', { projectId: id })).expected;
    const eb = (await call(b, 'phases.overview', { projectId: id })).expected;
    expect(eb).toEqual(ea);
  }
}
