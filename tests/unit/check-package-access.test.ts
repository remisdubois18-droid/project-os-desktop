import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { inspectAccessComponent } from '../../scripts/check-package.mjs';

const built = join(__dirname, '../../build/access');
const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function copyComponent() {
  const dir = mkdtempSync(join(tmpdir(), 'access-package-')); dirs.push(dir);
  cpSync(built, dir, { recursive: true }); return dir;
}

it('distingue un composant facultatif absent et un composant exigé', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'access-absent-')), 'absent'); dirs.push(join(dir, '..'));
  expect(inspectAccessComponent(dir)).toEqual([]);
  expect(inspectAccessComponent(dir, true)).not.toEqual([]);
});

// Recette du vrai JAR, sans substituer une signature ou un manifeste factice au moteur officiel.
describe.skipIf(!existsSync(built))('composant Access réellement préparé (npm run prepare:access)', () => {
  it('accepte le composant complet et ses avis', () => expect(inspectAccessComponent(copyComponent(), true)).toEqual([]));

  it('refuse un moteur modifié même si son manifeste annonce encore la bonne identité', () => {
    const dir = copyComponent(); const path = join(dir, 'jackcess-5.0.3.jar');
    const changed = readFileSync(path); changed[changed.length - 1] = changed[changed.length - 1]! ^ 1; writeFileSync(path, changed);
    expect(inspectAccessComponent(dir)).toContain('access : empreinte Jackcess incorrecte.');
  });

  it('refuse une passerelle altérée après compilation', () => {
    const dir = copyComponent(); writeFileSync(join(dir, 'project-os-access.jar'), 'corrompu');
    expect(inspectAccessComponent(dir)).toContain('access : empreinte de passerelle incorrecte.');
  });

  it('refuse une base de test ajoutée au paquet et des avis supprimés', () => {
    const dir = copyComponent(); writeFileSync(join(dir, 'exemple.accdb'), 'fixture');
    rmSync(join(dir, 'THIRD_PARTY_NOTICES.txt'));
    expect(inspectAccessComponent(dir)).toEqual(expect.arrayContaining([
      'access/exemple.accdb : entrée inattendue.',
      'access/THIRD_PARTY_NOTICES.txt : fichier ordinaire absent.',
    ]));
  });
});
