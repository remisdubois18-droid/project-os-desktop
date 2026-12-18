/**
 * Aperçu d'un .docx lent sous Windows (recette du 18/12/2026, 30 à 90 s) : `soffice.exe --version` ne rend pas la main et
 * la détection attendait le délai de 30 s. La version est lue par la console `soffice.com` installée à côté ; sans elle,
 * elle n'est pas lue du tout (aucune attente).
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { versionProgram } from '../../src/backend/modules/documents/converter';

const dir = mkdtempSync(join(tmpdir(), 'version-lo-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('programme qui lit la version de LibreOffice', () => {
  it('Windows : la console soffice.com à côté de soffice.exe', () => {
    const exe = join(dir, 'soffice.exe');
    writeFileSync(exe, '');
    writeFileSync(join(dir, 'soffice.com'), '');
    expect(versionProgram(exe, 'win32')).toBe(join(dir, 'soffice.com'));
  });

  it('Windows sans console : version non lue, rien n’attend le délai', () => {
    const seul = mkdtempSync(join(dir, 'seul-'));
    writeFileSync(join(seul, 'soffice.exe'), '');
    expect(versionProgram(join(seul, 'soffice.exe'), 'win32')).toBeNull();
  });

  it('Windows, programme désigné sans .exe (soffice.com) et autres systèmes : le programme lui-même', () => {
    expect(versionProgram(join(dir, 'soffice.com'), 'win32')).toBe(join(dir, 'soffice.com'));
    expect(versionProgram('/usr/bin/soffice', 'linux')).toBe('/usr/bin/soffice');
  });
});
