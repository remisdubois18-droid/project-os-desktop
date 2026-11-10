/**
 * SM-13, étape tardive 2-T, faite par ORCH à l'intégration groupée SM-12 + SM-13 (D-190 bis) : un fichier de méthode dont la définition est d'un format inconnu
 * de ce poste est refusé par l'aperçu et par l'import avec la phrase unique, et chaque refus laisse UNE ligne `METHOD_FORMAT_UNKNOWN` au journal technique
 * (méthode d'API seulement : ni chemin, ni nom, ni valeur de la définition). Témoin : un fichier valide ne laisse aucune ligne.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';
import { INJECTION, definitionV2Essai, expectNoSensitive } from '../helpers/journal-technique';

const PHRASE = 'Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié.';
let env: TestEnv | null = null;
afterEach(() => { env?.cleanup(); env = null; });
afterAll(() => configureTechLog(null));
type Refus = { code: string; message: string };
const refus = (p: Promise<unknown>): Promise<Refus> => p.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const journal = (): Record<string, unknown>[] => readTechLog().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);

function fichier(dir: string, nom: string, def: MethodDefinition, envelope?: number): string {
  const meta = { exportedAt: '2026-11-10T00:00:00.000Z', author: 'essai', software: { name: 'Project OS', version: '0.0.0' } };
  let pack: Record<string, unknown> = { ...buildPack(def, meta as never, checksumOf) };
  if (envelope === 2) {
    // SM-18 : une enveloppe 2 porte tous ses membres, sous l'empreinte de toute l'enveloppe (écrite ici à la main, définition libre).
    const body = {
      format: 'project-os/method-pack', formatVersion: 2, exportedAt: meta.exportedAt, author: meta.author, software: meta.software,
      requires: { methodFormat: 2, modules: [] }, method: def, methodChecksum: checksumOf(def), release: { publishedAt: null, note: '' },
      about: { appliesTo: '' }, lineage: { uid: null, derivedFrom: null }, dependencies: [],
    };
    pack = { ...body, checksum: checksumOf(body) };
  } else if (envelope !== undefined) pack.formatVersion = envelope;
  const p = join(dir, nom);
  writeFileSync(p, serializePack(pack as never));
  return p;
}

describe('SM-13 2-T — fichier de méthode d’un format inconnu : phrase unique et une ligne au journal technique', () => {
  it('aperçu puis import d’un fichier dont la définition est au format 3 : refusés par la phrase unique, une ligne METHOD_FORMAT_UNKNOWN par refus, rien de sensible', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'ws'), name: 'WS' });
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm13-2t-')));
    const def3 = { ...definitionV2Essai('user.sm13_fichier'), formatVersion: 3, name: INJECTION.personne, description: INJECTION.cheminWindows } as unknown as MethodDefinition;
    const p = fichier(env.root, 'futur.json', def3, 2);
    const a = await refus(app.call('studio.readPack', { path: p }));
    expect(a).toMatchObject({ code: 'VALIDATION', message: PHRASE });
    const b = await refus(app.call('studio.importPack', { path: p, checksum: checksumOf(def3) }));
    expect(b).toMatchObject({ code: 'VALIDATION', message: PHRASE });
    const lignes = journal().filter((l) => l.code === 'METHOD_FORMAT_UNKNOWN');
    expect(lignes.map((l) => l.method)).toEqual(['studio.readPack', 'studio.importPack']);
    expectNoSensitive(readTechLog());
    expect(readTechLog()).not.toContain('futur.json');
    expect(readTechLog()).not.toContain('sm13_fichier');
  });

  it('témoin : un fichier valide (méthode v1) ne laisse aucune ligne METHOD_FORMAT_UNKNOWN', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'ws'), name: 'WS' });
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm13-2t-')));
    const def1 = { ...structuredClone(phasesMethod), key: 'user.sm13_v1', version: '1.0.0', name: 'Méthode v1' } as MethodDefinition;
    const p = fichier(env.root, 'v1.json', def1);
    await app.call('studio.readPack', { path: p });
    expect(journal().filter((l) => l.code === 'METHOD_FORMAT_UNKNOWN')).toEqual([]);
  });
});
