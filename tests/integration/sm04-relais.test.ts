/**
 * SM-04, étape 1 — relais du fichier du projet (UC-42, D-139 Q-RELAIS, ARB-R-21) : une méthode reçue dans un fichier du projet
 * échappe aux nouveaux bloquants. Le projet est repris comme aujourd'hui, avec un avertissement « à vérifier » et une ligne au
 * journal technique du poste (SM-05, écrite à l'intégration de SM-04 : code, méthode d'API, clé et version, nombre ; aucun texte).
 * (9) une version à clé `__proto__` d'avant SM-04 : son fichier du projet est repris.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { demenagementMethod } from './f1a-montage';
import { call, signKit, takeFile, type SignKit, type SignStation } from './f1b-montage';
import { join } from 'node:path';

let kit: SignKit;
beforeAll(async () => {
  kit = await signKit();
}, 240_000);
afterAll(() => {
  configureTechLog(null);
  kit?.env.cleanup();
});

/** Insère une version publiée directement (comme une version d'avant SM-04) et crée un projet qui l'utilise. */
async function projetAvecMethode(s: SignStation, texte: string, key: string, version: string): Promise<string> {
  const db = s.app.requireSession().db;
  const def = JSON.parse(texte) as MethodDefinition;
  db.run(
    `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
     VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-10-01T00:00:00.000Z', 'test', '2026-10-01T00:00:00.000Z', 'test')`,
    key, version, def.name, def.description, texte, checksumOf(def),
  );
  const p = await call(s.app, 'projects.create', { name: 'Projet relais', code: key.slice(-3).toUpperCase(), methodKey: key });
  return p.id as string;
}

/** Le poste de Marie reconnaît Paul, voit le fichier déposé, puis le reprend. */
async function donnerEtReprendre(projectId: string) {
  await call(kit.paul.app, 'projectfile.createSigner', {});
  const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId, plain: true });
  const path = join(kit.reserved, dep.fileName);
  await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' });
  const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
  const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
  return { insp, taken };
}

describe('SM-04 (6) — fichier du projet à bloc invalide : repris avec avertissement', () => {
  it('la méthode au bloc de départ invalide est reçue, le projet est repris, l’avertissement « à vérifier » est montré', async () => {
    const def = structuredClone(demenagementMethod()) as MethodDefinition;
    def.key = 'user.relais_bloc';
    def.version = '1.0.0';
    def.modules = { ...(def.modules ?? {}), starter: { items: [{ key: 'x', typeKey: 'type_inexistant', title: 'Départ' }] } } as never;
    const id = await projetAvecMethode(kit.paul, JSON.stringify(def), 'user.relais_bloc', '1.0.0');
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm04-journal-')));
    const { insp, taken } = await donnerEtReprendre(id);
    // Journal technique du poste : code, méthode d'API, clé et version, nombre ; ni phrase, ni nom, ni chemin.
    const lignes = readTechLog().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
    const aVerifier = lignes.filter((l) => l.code === 'METHOD_TO_VERIFY');
    expect(aVerifier.length).toBeGreaterThan(0);
    for (const l of aVerifier) {
      expect(l).toMatchObject({ ref: 'user.relais_bloc@1.0.0', method: expect.stringMatching(/^projectfile\./) });
      expect(Object.keys(l).sort()).toEqual(['at', 'code', 'count', 'method', 'ref']);
    }
    expect(insp.blockers ?? []).toEqual([]);
    expect(JSON.stringify(insp.warnings)).toMatch(/à vérifier/);
    expect(taken.projectId).toBe(id);
    const db = kit.marie.app.requireSession().db;
    expect(db.get('SELECT 1 AS x FROM projects WHERE id = ?', id)).toBeTruthy();
    expect(db.get('SELECT 1 AS x FROM method_versions WHERE method_key = ? AND version = ?', 'user.relais_bloc', '1.0.0')).toBeTruthy();
  });
});

describe('SM-04 (9) — version à clé __proto__ d’avant SM-04 : lue, et son projet n’est jamais accepté en silence', () => {
  it('la version reste lisible ; la fabrication du fichier du projet qui l’utilise est refusée par une phrase (garde existante du fichier du projet, non affaiblie)', async () => {
    const def = structuredClone(demenagementMethod()) as MethodDefinition;
    def.key = 'user.relais_proto';
    def.version = '1.0.0';
    const texte = JSON.stringify(def).replace(/}$/, ',"modules":{"autre":{"__proto__":{"x":1}}}}');
    const id = await projetAvecMethode(kit.paul, texte, 'user.relais_proto', '1.0.0');
    const lue = await call(kit.paul.app, 'methods.get', { key: 'user.relais_proto', version: '1.0.0' });
    expect(lue.checksum).toBe(checksumOf(JSON.parse(texte)));
    await call(kit.paul.app, 'projectfile.createSigner', {});
    const refus = await call(kit.paul.app, 'projectfile.deposit', { projectId: id, plain: true }).then(() => null, (e: { code: string; message: string }) => e);
    expect(refus).not.toBeNull();
    expect(refus!.code).not.toBe('INTERNAL');
    expect(refus!.message).toMatch(/fichier du projet/);
  });
});
