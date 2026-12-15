/**
 * D-341 (réponse du propriétaire à IMP-MPP-Q1, 2026-12-15) — lecteur `.mpp` livré dans l'installateur et MPXJ
 * remplaçable par la personne (LGPL-2.1 § 6) : un `mpxj.jar` déposé dans `<réglages du poste>/composants/mpp/` remplace
 * le MPXJ livré ; les autres bibliothèques et la passerelle restent contrôlées ; un remplacement incompatible est dit.
 *
 * Exige le composant préparé (`npm run prepare:mpp`, JDK 21) et ses fichiers d'essai, comme `imp-mpp-lecteur.test.ts` ;
 * absents, les essais s'ignorent avec ce motif (PROJECT_OS_REQUIRE_MPP=1 en fait un échec).
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi, type TestContext } from 'vitest';

let packaged = false;
vi.mock('../../src/backend/app/packaged', () => ({ appIsPackaged: () => packaged }));

import { PosError } from '../../src/core/contracts/errors';
import { configureMppReplacement, MPP_LIBRARY_HASHES, MPP_REPLACEMENT_FILE, MPP_REPLACEMENT_SUBDIR, mppStatus, readMpp } from '../../src/backend/modules/imports/mpp';

const component = resolve('build/mpp');
const samples = resolve('build/mpp-echantillons');
function requireMpp(context: TestContext): void {
  if (existsSync(join(component, 'component.json')) && existsSync(join(samples, 'mpp14relations.mpp'))) return;
  const why = 'composant .mpp ou fichiers d’essai absents (build/mpp, build/mpp-echantillons ; npm run prepare:mpp -- --echantillons, JDK 21)';
  if (process.env.PROJECT_OS_REQUIRE_MPP === '1') throw new Error(`PROJECT_OS_REQUIRE_MPP=1 : ${why}.`);
  context.skip(`${why} : essai .mpp réel non exécuté, rien n’est prouvé`);
}
const sample = (name: string) => new Uint8Array(readFileSync(join(samples, name)));
/** MPXJ « modifié » : le JAR officiel avec un commentaire d'archive ajouté (autre empreinte, mêmes classes). */
function modifiedMpxj(): Buffer {
  const jar = readFileSync(join(component, 'lib', 'mpxj-16.11.0.jar'));
  const eocd = jar.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0 || jar.readUInt16LE(eocd + 20) !== 0) throw new Error('JAR de MPXJ inattendu (fin d’archive).');
  const comment = Buffer.from('version modifiee pour un essai de remplacement');
  const out = Buffer.concat([jar, comment]);
  out.writeUInt16LE(comment.length, eocd + 20);
  return out;
}
async function refused(promise: Promise<unknown>): Promise<PosError> {
  try { await promise; } catch (e) { if (e instanceof PosError) return e; throw e; }
  throw new Error('aucun refus');
}

let scratch: string;
let settings: string;
let replacement: string;
const saved = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'd341-mpp-'));
  settings = join(scratch, 'reglages');
  replacement = join(settings, MPP_REPLACEMENT_SUBDIR);
  configureMppReplacement(settings);
});
afterEach(() => {
  packaged = false;
  configureMppReplacement(null);
  (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath = saved;
  rmSync(scratch, { recursive: true, force: true });
});

describe('lecteur .mpp livré et MPXJ remplaçable (D-341)', () => {
  it('application installée avec resources/mpp : lecteur disponible, planning lu', async (context) => {
    requireMpp(context);
    const resources = join(scratch, 'resources');
    cpSync(component, join(resources, 'mpp'), { recursive: true });
    (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath = resources;
    packaged = true;
    const status = await mppStatus({}, true);
    expect(status.state, status.message).toBe('available');
    expect(status.message).toContain('MPXJ 16.11.0');
    const { result } = await readMpp(sample('mpp14relations.mpp'), 5001);
    expect(result.tasks.length).toBeGreaterThan(0);
  });

  it('mpxj.jar déposé par la personne : employé à la place du MPXJ livré, dit avec son empreinte', async (context) => {
    requireMpp(context);
    mkdirSync(replacement, { recursive: true });
    // Version modifiée de MPXJ (empreinte différente du JAR livré) : employée à la place du fichier livré.
    const jar = modifiedMpxj();
    writeFileSync(join(replacement, MPP_REPLACEMENT_FILE), jar);
    const hash = createHash('sha256').update(jar).digest('hex');
    expect(hash).not.toBe(MPP_LIBRARY_HASHES['mpxj-16.11.0.jar']);
    // Sans relance forcée : l'état mémorisé du MPXJ livré ne masque pas le remplacement (clé du cache).
    await mppStatus({ componentDirectory: component }, true);
    rmSync(join(replacement, MPP_REPLACEMENT_FILE));
    expect((await mppStatus({ componentDirectory: component })).message).toContain('MPXJ 16.11.0');
    writeFileSync(join(replacement, MPP_REPLACEMENT_FILE), jar);
    const status = await mppStatus({ componentDirectory: component });
    expect(status.state, status.message).toBe('available');
    expect(status.message).toContain(`MPXJ remplacé sur ce poste (mpxj.jar, empreinte ${hash.slice(0, 12)}…)`);
    const read = await readMpp(sample('mpp14relations.mpp'), 5001, { componentDirectory: component });
    expect(read.result.tasks.length).toBeGreaterThan(0);
    expect(read.replacement).toBe(hash);
    // Retiré : retour au MPXJ livré, sans relance forcée.
    rmSync(join(replacement, MPP_REPLACEMENT_FILE));
    expect((await mppStatus({ componentDirectory: component })).message).toContain('MPXJ 16.11.0');
    expect((await readMpp(sample('mpp14relations.mpp'), 5001, { componentDirectory: component })).replacement).toBeNull();
  });

  it('remplacement incompatible : témoin en échec, cause dite, aucune lecture', async (context) => {
    requireMpp(context);
    mkdirSync(replacement, { recursive: true });
    writeFileSync(join(replacement, MPP_REPLACEMENT_FILE), 'pas un jar');
    const status = await mppStatus({ componentDirectory: component }, true);
    expect(status.state).toBe('incomplete');
    expect(status.message).toContain('MPXJ de remplacement');
    const e = await refused(readMpp(sample('mpp14relations.mpp'), 5001, { componentDirectory: component }));
    expect(e.code).toBe('UNSUPPORTED');
    expect(e.message).toContain(join(replacement, MPP_REPLACEMENT_FILE));
  });

  it('le remplacement ne couvre que MPXJ : une autre bibliothèque altérée reste refusée ; lien symbolique refusé', async (context) => {
    requireMpp(context);
    const copy = join(scratch, 'mpp');
    cpSync(component, copy, { recursive: true });
    const jar = join(copy, 'lib', 'poi-5.5.1.jar');
    const bytes = readFileSync(jar); bytes[bytes.length - 1] = bytes[bytes.length - 1]! ^ 0xff; writeFileSync(jar, bytes);
    mkdirSync(replacement, { recursive: true });
    writeFileSync(join(replacement, MPP_REPLACEMENT_FILE), readFileSync(join(component, 'lib', 'mpxj-16.11.0.jar')));
    const altered = await mppStatus({ componentDirectory: copy }, true);
    expect(altered.state).toBe('incomplete');
    expect(altered.message).toContain('empreinte');
    rmSync(join(replacement, MPP_REPLACEMENT_FILE));
    symlinkSync(join(component, 'lib', 'mpxj-16.11.0.jar'), join(replacement, MPP_REPLACEMENT_FILE));
    const linked = await mppStatus({ componentDirectory: component }, true);
    expect(linked.state).toBe('incomplete');
    expect(linked.message).toContain('n’est pas un fichier ordinaire');
  });
});
