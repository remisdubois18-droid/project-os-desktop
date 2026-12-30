/**
 * D-1252 : Project OS dit que tous les droits sont réservés, dans le dépôt, dans le paquet et dans l'Aide, sans rien retirer aux logiciels
 * libres livrés. Le titulaire est nommé par un nom déjà public dans le dépôt, sans autre information personnelle.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PRODUCT_LICENCE, inspectProductLicence } from '../../scripts/check-package.mjs';

const read = (path: string) => readFileSync(resolve(path), 'utf8');
const licence = read('LICENSE');
const HOLDER = 'remisdubois18-droid';

describe('texte de la licence', () => {
  it('tous droits réservés, au nom du propriétaire du dépôt, sans adresse ni téléphone', () => {
    expect(licence).toContain(`© 2026 ${HOLDER}. Tous droits réservés.`);
    // Le nom est déjà public : c'est celui du dépôt, que le README et l'avis des logiciels libres donnent.
    expect(read('README.md')).toContain(`github.com/${HOLDER}/project-os-desktop`);
    expect(licence).not.toMatch(/@|\+?\d{2}(?: ?\d{2}){4}/);
  });

  it('les licences des logiciels libres l’emportent ; les fichiers cités sont livrés', () => {
    expect(licence).toMatch(/Chacun reste sous sa propre licence, qui l'emporte sur ce texte/);
    const packaged = read('electron-builder.yml');
    for (const name of ['LOGICIELS-LIBRES.txt', 'THIRD_PARTY_NOTICES.txt']) {
      expect(licence).toContain(name);
      expect(packaged).toContain(`to: ${name}`);
    }
    expect(read('resources/LOGICIELS-LIBRES.txt')).toContain("pratiquer l'ingénierie inverse de Project OS dans la seule mesure nécessaire");
  });

  it('même mention dans le programme Windows, le README et package.json', () => {
    expect(read('electron-builder.yml')).toContain(`\ncopyright: © 2026 ${HOLDER}. Tous droits réservés.\n`);
    expect(read('README.md')).toContain('[LICENSE](LICENSE)');
    expect((JSON.parse(read('package.json')) as { license: string }).license).toBe('UNLICENSED');
  });
});

describe('licence livrée avec l’application', () => {
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
  const folder = (content?: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'licence-'));
    dirs.push(dir);
    if (content !== undefined) writeFileSync(join(dir, PRODUCT_LICENCE), content);
    return dir;
  };

  it('absente ou différente : le paquet est refusé', () => {
    expect(inspectProductLicence(folder(licence), true)).toEqual([]);
    expect(inspectProductLicence(folder(), true)).toEqual([expect.stringContaining('absente du paquet') as string]);
    expect(inspectProductLicence(folder(`${licence} `), true)).toEqual([expect.stringContaining('contenu différent de LICENSE') as string]);
  });

  it('elle est dans tous les paquets, et écrite à la construction', () => {
    expect(read('electron-builder.yml')).toMatch(/^extraResources:[\s\S]*?\n {2}- from: dist\/LICENCE-PROJECT-OS\.txt\n {4}to: LICENCE-PROJECT-OS\.txt\n/m);
    expect(read('scripts/build.mjs')).toContain("copyFileSync('LICENSE', 'dist/LICENCE-PROJECT-OS.txt')");
  });
});
