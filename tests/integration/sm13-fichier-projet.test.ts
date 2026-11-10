/**
 * SM-13 — fichier du projet d'un projet sur une méthode au format 2 (UC-42 ; ARBITRAGE (11), ARB-R-35 ; fiche point 11).
 * Le fichier du projet reste au format 2 ; sa méthode passe par le juge « tel que déclaré ». Une méthode d'un format INCONNU de ce
 * poste (format 3, ou clé inconnue d'une déclarée 2) est refusée par la phrase « …version plus récente… » de `verify.ts`
 * (`schema_differs`, `file-newer`), jamais « hostile » ; une méthode v2 hors bornes est reprise « à vérifier ».
 * TÉMOIN : une méthode seulement mal formée (sans `formatVersion`, `0`, texte) reste « hostile », comme aujourd'hui.
 * Modèle : `sm04-relais.test.ts`. Postes simulés, jamais deux PC.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { demenagementMethod, forge, setForgeSigner } from './f1a-montage';
import { call, failure, headerOf, signKit, takeFile, type SignKit, type SignStation } from './f1b-montage';

type Json = Record<string, any>;
/** Définition d'essai : forme libre (membres neufs posés et lus sans contrainte de type) ; le contrat la juge à l'exécution. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Souple = any;
const PLUS_RECENTE = 'Ce fichier a été fabriqué avec une version plus récente de Project OS que la vôtre : mettez le logiciel à jour ici, puis recommencez. Rien n’a été modifié.';

let kit: SignKit;
beforeAll(async () => {
  kit = await signKit();
  await call(kit.paul.app, 'projectfile.createSigner', {});
  // Fichiers réécrits par l'essai : resignés par le poste de Paul, que Marie reconnaît (le jugement, lui, reste le vrai).
  setForgeSigner(kit.paul.vault.inner);
}, 240_000);
afterAll(() => {
  configureTechLog(null);
  kit?.env.cleanup();
});

/** v2 : la méthode du montage, avec des membres neufs. */
function v2(key: string): Souple {
  const d: Souple = structuredClone(demenagementMethod());
  d.key = key;
  d.version = '1.0.0';
  d.formatVersion = 2;
  d.durationUnit = 'work';
  d.deliverables = [{ id: 'doc_bilan', label: 'Bilan', phase: null, typeKey: d.objectTypes[0]!.key, obligation: 'optional' }];
  d.conditionalRules = [{ id: 'regle_un', label: 'Règle', when: { op: 'filled', field: 'title' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }] }];
  return d;
}
const inserer = (s: SignStation, def: Json) =>
  s.app.requireSession().db.run(
    `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
     VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, '2026-10-01T00:00:00.000Z', 'test', '2026-10-01T00:00:00.000Z', 'test')`,
    def.key, def.version, def.name, def.description ?? '', JSON.stringify(def), checksumOf(def),
  );
let n = 0;
const projet = async (s: SignStation, key: string) => (await call(s.app, 'projects.create', { name: `Projet ${key}`, code: `S${++n}`, methodKey: key })).id as string;
/** Paul dépose le fichier ; Marie le reconnaît. Rend le chemin du fichier chez Marie. */
async function donner(projectId: string): Promise<string> {
  const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId, plain: true });
  const path = join(kit.reserved, dep.fileName);
  await call(kit.marie.app, 'projectfile.recognize', { filePath: path, name: 'Paul' }).catch(() => undefined);
  return path;
}
const etat = (s: SignStation) => {
  const db = s.app.requireSession().db;
  return JSON.stringify([db.all('SELECT method_key, version, checksum FROM method_versions ORDER BY 1, 2'), db.all('SELECT id FROM projects ORDER BY 1'), db.get('SELECT COUNT(*) AS n FROM events')]);
};

describe('SM-13 — ARBITRAGE (11) : projet sur une méthode v2 donné puis repris', () => {
  it('même empreinte de méthode chez Marie ; le fichier du projet est au format 2', async () => {
    const def = v2('user.sm13_donne');
    const r = await call(kit.paul.app, 'methods.importDefinition', { definition: def });
    const id = await projet(kit.paul, def.key);
    const path = await donner(id);
    expect(headerOf(path).formatVersion).toBe(2);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.blockers ?? []).toEqual([]);
    expect(JSON.stringify(insp.warnings ?? [])).not.toMatch(/à vérifier/);
    const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
    expect(taken.projectId).toBe(id);
    const recue = await call(kit.marie.app, 'methods.get', { key: def.key, version: '1.0.0' });
    expect(recue.checksum).toBe(r.record.checksum);
    expect(recue.checksum).toBe(checksumOf(def));
    expect(recue.definition).toEqual(def);
  }, 120_000);
});

describe('SM-13 — méthode d’un format inconnu de ce poste : « version plus récente », jamais « hostile », rien d’écrit', () => {
  const cas: [string, (d: Json) => Json][] = [
    ['format 3', (d) => ({ ...d, formatVersion: 3 })],
    ['déclarée 2 à clé inconnue', (d) => ({ ...d, cleFuture: { a: 1 } })],
  ];
  for (const [nom, change] of cas) {
    it(nom, async () => {
      const key = `user.sm13_futur_${cas.findIndex(([c]) => c === nom)}`;
      // Le projet est donné sur une v2 lisible ; le fichier est ensuite réécrit comme l'aurait fabriqué un logiciel plus récent
      // (méthode portée au format inconnu), puis resigné par Paul : une version publiée ne se modifie pas en base (`core.0014`).
      const lisible = v2(key);
      inserer(kit.paul, lisible);
      const id = await projet(kit.paul, key);
      const path = await donner(id);
      writeFileSync(path, forge(readFileSync(path), (body) => void (body.method = change(body.method as Json)), { recount: false }));
      const avant = etat(kit.marie);
      for (const appel of [() => call(kit.marie.app, 'projectfile.inspect', { filePath: path }), () => takeFile(kit.marie, path, 'Reprise')]) {
        const e = await failure(appel());
        expect(e.code).toBe('VALIDATION');
        expect(e.message).toBe(PLUS_RECENTE);
        expect(e.details).toMatchObject({ reason: 'schema_differs', side: 'file-newer' });
      }
      expect(etat(kit.marie)).toBe(avant);
    }, 120_000);
  }
});

describe('SM-13 (7) — méthode v2 hors bornes dans un fichier du projet : reprise « à vérifier »', () => {
  it('une règle à 21 effets : le projet est repris, avertissement « à vérifier », ligne `METHOD_TO_VERIFY`, jamais « hostile »', async () => {
    const def = v2('user.sm13_effets');
    def.conditionalRules[0].then = Array.from({ length: 21 }, () => ({ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }));
    inserer(kit.paul, def);
    const id = await projet(kit.paul, def.key);
    const path = await donner(id);
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm13-journal-')));
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.blockers ?? []).toEqual([]);
    expect(JSON.stringify(insp.warnings)).toMatch(/à vérifier/);
    expect(JSON.stringify(insp.warnings)).toMatch(/21 effets : 20 effets au plus par règle/);
    const taken = await takeFile(kit.marie, path, 'Paul est absent, je reprends son projet');
    expect(taken.projectId).toBe(id);
    const lignes = readTechLog().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Json).filter((l) => l.code === 'METHOD_TO_VERIFY');
    expect(lignes.length).toBeGreaterThan(0);
    expect(lignes[0]).toMatchObject({ ref: 'user.sm13_effets@1.0.0' });
    expect((await call(kit.marie.app, 'methods.get', { key: def.key, version: '1.0.0' })).checksum).toBe(checksumOf(def));
    configureTechLog(null);
  }, 120_000);
});

describe('SM-13 — TÉMOIN : méthode seulement mal formée → « hostile », comme aujourd’hui', () => {
  const cas: [string, (d: Json) => void][] = [
    ['sans formatVersion', (d) => delete d.formatVersion],
    ['formatVersion 0', (d) => (d.formatVersion = 0)],
    ['formatVersion « 2 »', (d) => (d.formatVersion = '2')],
    ['déclarée 1 porteuse d’un membre v2', (d) => Object.assign(d, { formatVersion: 1, durationUnit: 'work' })],
  ];
  for (const [nom, change] of cas) {
    it(nom, async () => {
      const def: Souple = structuredClone(demenagementMethod());
      def.key = `user.sm13_malformee_${cas.findIndex(([c]) => c === nom)}`;
      def.version = '1.0.0';
      change(def);
      inserer(kit.paul, def);
      const id = await projet(kit.paul, def.key);
      const path = await donner(id);
      const avant = etat(kit.marie);
      const e = await failure(call(kit.marie.app, 'projectfile.inspect', { filePath: path }));
      expect(e.code).not.toBe('INTERNAL');
      expect(e.details).toMatchObject({ reason: 'hostile' });
      expect(e.message).not.toBe(PLUS_RECENTE);
      expect(etat(kit.marie)).toBe(avant);
    }, 120_000);
  }
});
