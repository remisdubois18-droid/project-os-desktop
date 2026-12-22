/**
 * Lecture d'une archive `.tar.bz2` à la fabrication sans le `tar` du système (scripts/bzip2.mjs). Archives produites par le module
 * bz2 de Python, donc par la bibliothèque de référence ; l'archive réelle du moteur est contrôlée par ses empreintes épinglées.
 */
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { bunzip2, tarMember } from '../../scripts/bzip2.mjs';

const archive = (base64: string) => Buffer.from(base64, 'base64');
const VIDE = 'QlpoORdyRThQkAAAAAA=';
const REPETITIONS = 'QlpoOTFBWSZTWdpYjhkAAAXBAeAAPgAAgAAIIAAxBkxA2qep6A1KaMitUa2WfjGZoiozhdyRThQkNpYjhkA=';
const OCTETS = 'QlpoOTFBWSZTWaHE+7QAAAn/////////////////////////////////////////////0ANeAAAAJMABMAATAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABJgAJgACYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJMABMAATAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABJgAJgACYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSqqgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/4mAEwEmBEwMmCEwUmDEwcmEEwkmFEwsmGEw0mHEw8mIExEmJExMmKExUmLExcmMExkmNExsmOEx0mPEx8mQEyEmREyMmSEyUmTEycmUEykmVEysmWEy0mXEy8mYEzEmZEzMmaEzUmbEzcmcEzkmdEzsmeEz0mfEz8mgE0EmhE0MmiE0UmjE0cmkE0kmlE0smmE00mnE08moE1EmpE1MmqE1UmrE1cmsE1kmtE1smuE10mvE18mwE2EmxE2MmyE2UmzE2cm0E2km1E2sm2E20m3E28m4E3Em5E3Mm6E3Um7E3cm8E3km9E3sm+E30m/E38nAE4EnBE4MnCE4UnDE4cnEE4knFE4snGE40nHE48nIE5EnJE5MnKE5UnLE5cnME5knNE5snOE50nPE58nQE6EnRE6MnSE6UnTE6cnUE6knVE6snWE60nXE68nYE7EnZE7MnaE7UnbE7cncE7kndE7sneE70nfE78ngE8EnhE8MniE8UnjE8cnkE8knlE8snmE80nnE88noE9EnpE9MnqE9UnrE9cnsE9kntE9snuE90nvE98nwE+EnxE+MnyE+UnzE+cn0E+kn1E+sn2E+0n3E+8n4E/En5E/Mn6E/Un7E/cn8E/kn9E/sn+E/0n/E/8XckU4UJChxPu0';
const SUITE = 'QlpoOTFBWSZTWQCv6BgAAAKRgEAAAiJQACAAMMAIY0XoArhdyRThQkACv6BgQlpoOTFBWSZTWSaKAjQAAAKBgA4BiAAgACIYaDAHAphdyRThQkCaKAjQ';
const TAR = 'QlpoOTFBWSZTWT5uVKMAAO9/gsmAEAhAAf/AACQBwX6lnkAABAgIMADNtgkoQJpkGTagGRtBHoNITI0AAAeoAAFSVRgABMEYT0AnqR0fVi6t1jCtinQL7BtICRY+ZuYPDiBzklkcHwX4RQU9UVIJZkyWPyr+eVMSiMJQAIHndosiApQwpjai9NSAEmljiwDVGtKmgVqHCjJiWHmN4aVJAJ06yhSo0AgXogQozbifhIJhIS89kJYXS1aYyEzKITRjtM7aD/F3JFOFCQPm5Uow';

describe('bunzip2', () => {
  it('fichier vide', () => expect(bunzip2(archive(VIDE))).toHaveLength(0));

  it('répétitions de 3, 4, 259, 260 et 1 000 octets', () => {
    expect(bunzip2(archive(REPETITIONS)).toString()).toBe(`aaaabbb${'c'.repeat(259)}${'d'.repeat(260)}${'e'.repeat(1000)}aaaa`);
  });

  it('les 256 octets', () => {
    expect(bunzip2(archive(OCTETS)).equals(Buffer.concat(Array.from({ length: 20 }, () => Buffer.from(Array.from({ length: 256 }, (_, i) => i)))))).toBe(true);
  });

  it('deux flux à la suite', () => expect(bunzip2(archive(SUITE)).toString()).toBe('premier second'));

  it.skipIf(spawnSync('bzip2', ['--help']).error !== undefined)('plusieurs blocs : même contenu que celui donné à bzip2', () => {
    const lines = Buffer.from(Array.from({ length: 60_000 }, (_, i) => `ligne ${i * 7919 % 60_013}\n`).join(''));
    const packed = spawnSync('bzip2', ['-1', '-c'], { input: lines, maxBuffer: 64 * 1024 * 1024 }).stdout;
    expect(lines.length).toBeGreaterThan(500_000);
    expect(bunzip2(packed).equals(lines)).toBe(true);
  });

  it('archive tronquée ou d’un autre genre : refus, jamais un contenu partiel', () => {
    const whole = archive(REPETITIONS);
    expect(() => bunzip2(whole.subarray(0, whole.length - 8))).toThrow('fin de fichier inattendue');
    expect(() => bunzip2(Buffer.from('PK autre chose'))).toThrow('en-tête inconnu');
  });
});

describe('tarMember', () => {
  const tar = bunzip2(archive(TAR));
  it('rend le fichier demandé, nom long compris ; dossier ou nom absent : rien', () => {
    expect(tarMember(tar, 'a/un.txt')?.toString()).toBe('un');
    expect(tarMember(tar, 'a/lib.dll')?.toString()).toBe('contenu '.repeat(100));
    expect(tarMember(tar, `${'d'.repeat(90)}/${'e'.repeat(60)}/long.txt`)?.toString()).toBe('long');
    expect(tarMember(tar, 'a')).toBeNull();
    expect(tarMember(tar, 'a/deux.txt')).toBeNull();
  });
});
