import { expect, it } from 'vitest';
// @ts-expect-error Coordination script has no general declaration file.
import { isPermissive, ONE_MPL_EXCEPTION, oneLicenseProblems } from '../../scripts/licences-lib.mjs';
import { ONE_ENGINE_REVISION } from '../../src/core/documents/one';

const graph = () => ({ schema: 'project-os-one-dependencies/1', packages: ['onenote_parser', 'onenote_parser-macros'].map((name) => ({
  name, version: '2.0.0', license: 'MPL-2.0', source: 'pinned MPL source archive',
  revision: ONE_ENGINE_REVISION, archive: ONE_MPL_EXCEPTION.archive as string, sha256: ONE_MPL_EXCEPTION.sha256 as string,
  notices: ['licenses/MPL-2.0.txt'],
})) });
const files = () => [{ path: ONE_MPL_EXCEPTION.archive as string, role: 'source', sha256: ONE_MPL_EXCEPTION.sha256 as string },
  { path: 'licenses/MPL-2.0.txt', role: 'license', sha256: ONE_MPL_EXCEPTION.licenseSha256 as string }];

it('MPL reste refusée globalement et seule la paire ONE auditée est reconnue', () => {
  expect(isPermissive('MPL-2.0')).toBe(false);
  expect(isPermissive('MIT AND MPL-2.0')).toBe(false);
  expect(oneLicenseProblems(graph(), files())).toEqual([]);
});

it('refuse une autre identité MPL, révision, version ou archive de sources', () => {
  for (const change of [{ name: 'autre-lecteur' }, { version: '2.0.1' }, { revision: 'b'.repeat(40) },
    { sha256: 'b'.repeat(64) }, { archive: 'sources/autre.tar.gz' }, { license: 'MPL-2.0 OR GPL-3.0' }]) {
    const value = graph(); Object.assign(value.packages[0]!, change);
    expect(oneLicenseProblems(value, files()).length).toBeGreaterThan(0);
  }
});

it('sources, notices et inventaire complet sont obligatoires', () => {
  expect(oneLicenseProblems(graph(), files().slice(1)).length).toBeGreaterThan(0);
  expect(oneLicenseProblems(graph(), files().slice(0, 1)).length).toBeGreaterThan(0);
  const changed = files(); changed[1]!.sha256 = 'b'.repeat(64);
  expect(oneLicenseProblems(graph(), changed).length).toBeGreaterThan(0);
  const value = graph(); value.packages.pop();
  expect(oneLicenseProblems(value, files()).length).toBeGreaterThan(0);
  expect(oneLicenseProblems({ ...graph(), packages: [] }, files()).length).toBeGreaterThan(0);
});
