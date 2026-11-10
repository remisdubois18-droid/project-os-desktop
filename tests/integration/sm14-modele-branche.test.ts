/**
 * SM-14 — Demande S3 de SM-13 (D-192) : maintenant que le moteur lit le modèle interprété (`methods.model`), lire une vue, décider
 * un point ou une sortie et clôturer ne réécrit JAMAIS la définition stockée : texte et empreinte identiques à ceux de la ligne,
 * pour chacune des méthodes fournies installées et pour une méthode au format 2.
 * Mutation prévue au journal : une valeur par défaut écrite dans la définition à l'interprétation doit faire rougir cet essai.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const ligne = (key: string, version: string) => app.requireSession().db.get<{ definition: string; checksum: string }>('SELECT definition, checksum FROM method_versions WHERE method_key = ? AND version = ?', key, version)!;
/** La définition rendue par l'API (celle du cache du service) est, au caractère près, celle de la ligne, et son empreinte aussi. */
async function intacte(key: string, version: string, etape: string) {
  const row = ligne(key, version);
  const lue = (await app.call('methods.get', { key, version })).definition;
  expect(canonicalJson(lue), `${key}@${version} après ${etape}`).toBe(canonicalJson(JSON.parse(row.definition)));
  expect(checksumOf(lue), `${key}@${version} après ${etape}`).toBe(row.checksum);
  const model = app.requireSession().methods.model(key, version);
  expect(model.definition, `${key}@${version} : le modèle porte la définition stockée`).toBe(app.requireSession().methods.definition(key, version));
}

describe('SM-14 (S3 de SM-13) — le modèle branché ne réécrit pas la définition stockée', () => {
  it('chaque méthode fournie installée : vue des étapes, vue de clôture, décision et clôture laissent la définition telle quelle', async () => {
    const versions = (await app.call('methods.list', {})).filter((m) => m.status === 'published');
    expect(versions.length).toBeGreaterThanOrEqual(11);
    for (const m of versions) {
      const p = await app.call('projects.create', { name: `P ${m.key} ${m.version}`, methodKey: m.key, methodVersion: m.version });
      await intacte(m.key, m.version, 'création');
      await app.call('phases.overview', { projectId: p.id });
      await app.call('projects.closureOverview', { id: p.id });
      await intacte(m.key, m.version, 'lecture');
      const o = await app.call('phases.overview', { projectId: p.id });
      if (o.current) {
        const rev = (await app.call('projects.get', { id: p.id })).project.rev;
        await app.call('phases.decide', { projectId: p.id, rev, phaseKey: o.current, kind: 'rejected', comment: 'Essai' });
      }
      await intacte(m.key, m.version, 'décision');
    }
  });

  it('une méthode au format 2 à points : décisions de points, de sortie, clôture', async () => {
    const d: Souple = structuredClone(phasesMethod);
    d.key = 'user.sm14_s3';
    d.version = '1.0.0';
    d.formatVersion = 2;
    d.phases[0].points = [{ id: 'pt_info', label: 'Information', level: 'info', checks: [] }];
    await app.call('methods.importDefinition', { definition: d as MethodDefinition });
    const id = (await app.call('projects.create', { name: 'P', methodKey: d.key })).id;
    const rev = async () => (await app.call('projects.get', { id })).project.rev;
    await intacte(d.key, '1.0.0', 'création');
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'cadrage', pointKey: 'pt_info', kind: 'approved' } as never);
    await app.call('phases.overview', { projectId: id });
    await intacte(d.key, '1.0.0', 'décision de point');
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'cadrage', kind: 'derogation', comment: 'Urgence' });
    await app.call('projects.closureOverview', { id });
    await intacte(d.key, '1.0.0', 'décision de sortie');
  });
});
