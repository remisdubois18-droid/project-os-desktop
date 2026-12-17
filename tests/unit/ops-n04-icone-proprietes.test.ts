// OPS-N04 (audit du 16/12/2026, chantier C1, D-389) : l'installateur et l'exécutable Windows portent l'icône du produit
// et leurs propriétés (nom, version), sans signature tant que le propriétaire n'a pas décidé de la diffusion.
// La construction réelle depuis Linux (`electron-builder --win dir`, édition par resedit) a été relevée le 17/12/2026 :
// « Project OS.exe » porte les sept tailles de build/icon.ico et ProductName/FileVersion.
import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const yml = readFileSync('electron-builder.yml', 'utf8');
/** Valeur d'une clé dans une section de premier niveau du fichier (lecture sans dépendance YAML). */
function value(section: string, key: string): string | undefined {
  const bloc = yml.split(/\n(?=\S)/).find((b) => b.startsWith(`${section}:`)) ?? '';
  return new RegExp(`^  ${key}: *(.+)$`, 'm').exec(bloc)?.[1]?.trim();
}
const config = {
  win: { icon: value('win', 'icon'), signExecutable: value('win', 'signExecutable'), signAndEditExecutable: value('win', 'signAndEditExecutable') },
  nsis: { installerIcon: value('nsis', 'installerIcon'), uninstallerIcon: value('nsis', 'uninstallerIcon'), installerHeaderIcon: value('nsis', 'installerHeaderIcon') },
  linux: { icon: value('linux', 'icon') },
};
/** Largeurs des images d'un fichier .ico (en-tête ICONDIR : 0 vaut 256). */
function largeurs(buf: Buffer): number[] {
  expect(buf.readUInt16LE(2)).toBe(1);
  return Array.from({ length: buf.readUInt16LE(4) }, (_, i) => buf[6 + i * 16] || 256);
}

describe('icône et propriétés de l’exécutable (OPS-N04)', () => {
  it('écrit l’icône et les propriétés de l’exécutable, sans signer', () => {
    expect(config.win.icon).toBe('build/icon.ico');
    // signAndEditExecutable: false couperait aussi l'icône et les propriétés (seule la signature doit l'être).
    expect(config.win.signAndEditExecutable).toBeUndefined();
    expect(config.win.signExecutable).toBe('false');
  });

  it('donne la même icône à l’installateur et au désinstallateur', () => {
    expect(config.nsis.installerIcon).toBe('build/icon.ico');
    expect(config.nsis.uninstallerIcon).toBe('build/icon.ico');
    expect(config.nsis.installerHeaderIcon).toBe('build/icon.ico');
    expect(config.linux.icon).toBe('build/icon.png');
  });

  it('livre une icône Windows de 16 à 256 pixels, suivie par git', () => {
    for (const f of ['build/icon.ico', 'build/icon.png', 'build/icon.svg']) expect(existsSync(f), f).toBe(true);
    const tailles = largeurs(readFileSync('build/icon.ico')).sort((a, b) => a - b);
    expect(tailles).toEqual([16, 24, 32, 48, 64, 128, 256]);
    const ignore = readFileSync('.gitignore', 'utf8');
    for (const f of ['!build/icon.ico', '!build/icon.png', '!build/icon.svg']) expect(ignore).toContain(f);
  });
});
