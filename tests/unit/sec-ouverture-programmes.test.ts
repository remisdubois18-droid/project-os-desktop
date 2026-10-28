/**
 * SEC-OUVERTURE-PROGRAMMES : l'aide pure (une seule liste) et le refus d'ouverture de `shell.openPath`, avant tout appel au
 * système (double d'essai d'`electron`, `shell.openPath` jamais appelé pour un programme).
 */
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const openPath = vi.hoisted(() => vi.fn(async (_p: string) => ''));
vi.mock('electron', () => ({
  clipboard: {},
  ClipboardItem: class {},
  dialog: {},
  shell: { openPath, showItemInFolder: vi.fn() },
}));

import { isProgramFile, normalizedExtension, PROGRAM_EXTENSIONS, PROGRAM_IMPORT_REFUSAL, PROGRAM_OPEN_REFUSAL } from '../../src/core/documents/program-files';
import { SecretClipboard } from '../../src/main/secret-clipboard';
import { createShellHandlers } from '../../src/main/shell-handlers';

const workspace = mkdtempSync(join(tmpdir(), 'pos-sec-ouverture-'));
mkdirSync(join(workspace, 'files'), { recursive: true });
const file = (name: string) => {
  const path = join(workspace, 'files', name);
  writeFileSync(path, 'x');
  return path;
};
const clipboard = new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined });
const handlers = () => createShellHandlers(() => null, () => workspace, clipboard);

beforeEach(() => openPath.mockClear());

describe('aide pure : une seule liste', () => {
  it('la liste de départ d’A2 est conservée, les ajouts sont présents', () => {
    for (const e of ['.exe', '.bat', '.lnk', '.js', '.hta', '.msi', '.appimage', '.url', '.msp', '.gadget', '.application', '.appref-ms', '.scf', '.inf', '.ws', '.mjs']) expect(PROGRAM_EXTENSIONS).toContain(e);
    expect(new Set(PROGRAM_EXTENSIONS).size).toBe(PROGRAM_EXTENSIONS.length);
  });
  it.each(['rapport.exe', 'RAPPORT.EXE', 'rapport.Exe', 'rapport.exe.', 'rapport.exe..', 'rapport.exe ', 'rapport.exe. .', 'rapport.exe:Zone.Identifier', 'rapport.exe::$DATA', 'facture.pdf.exe', 'C:\\x\\a.bat', '/x/a.PS1', 'a:b.exe'])('%s est un programme', (name) => {
    expect(isProgramFile(name)).toBe(true);
  });
  it.each(['rapport.pdf', 'a.docx', 'a.xlsx', 'a.pptx', 'a.odt', 'a.png', 'a.txt', 'facture.exe.pdf', 'LISEZMOI', '.exe', 'a.pdf:Zone.Identifier', ''])('%s n’est pas un programme', (name) => {
    expect(isProgramFile(name)).toBe(false);
  });
  it('extension normalisée', () => {
    expect(normalizedExtension('x/rapport.EXE. ')).toBe('.exe');
    expect(normalizedExtension('rapport.exe:Zone.Identifier')).toBe('.exe');
  });
  it('phrases en français clair', () => {
    expect(PROGRAM_OPEN_REFUSAL).toBe('Ce fichier est un programme : l’application ne l’ouvre pas. Pour le consulter, retrouvez-le dans son dossier.');
    expect(PROGRAM_IMPORT_REFUSAL).toBe('Ce fichier est un programme : l’application ne l’ouvre pas.');
  });
});

describe('shell.openPath', () => {
  it.each(['rapport.exe', 'RAPPORT.EXE', 'rapport.exe.', 'rapport.exe ', 'rapport.exe:Zone.Identifier', 'facture.pdf.exe', 'a.bat', 'a.lnk', 'a.js', 'a.hta', 'a.msi', 'a.url'])('refuse %s (FORBIDDEN) avant tout appel au système', async (name) => {
    await expect(handlers()['shell.openPath']!({ path: file(name) } as never)).rejects.toMatchObject({ code: 'FORBIDDEN', message: PROGRAM_OPEN_REFUSAL });
    expect(openPath).not.toHaveBeenCalled();
  });
  it.each(['a.pdf', 'a.docx', 'a.xlsx', 'a.pptx', 'a.odt', 'a.png', 'a.txt', 'facture.exe.pdf'])('ouvre %s comme avant', async (name) => {
    await handlers()['shell.openPath']!({ path: file(name) } as never);
    expect(openPath).toHaveBeenCalledTimes(1);
  });
  it.skipIf(process.platform === 'win32')('refuse un lien nommé .pdf dont la cible est un programme de l’espace', async () => {
    const link = join(workspace, 'files', 'innocent.pdf');
    symlinkSync(file('cible.exe'), link);
    await expect(handlers()['shell.openPath']!({ path: link } as never)).rejects.toMatchObject({ code: 'FORBIDDEN', message: PROGRAM_OPEN_REFUSAL });
    expect(openPath).not.toHaveBeenCalled();
  });
  it('un fichier hors espace reste refusé pour son emplacement, pas pour son extension', async () => {
    await expect(handlers()['shell.openPath']!({ path: join(tmpdir(), 'dehors.pdf') } as never)).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('Seuls les fichiers') });
  });
});
