/** Provisoires propres au poste, restes reconnus, refus du disque dits simplement (chantier `partage-coupe`, étape 3). */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));

import { copyFileAtomic, writeFileAtomic } from '../../src/backend/util/files';
import { writeNewFile } from '../../src/backend/modules/projectfile/write';
import { TEMP_SUFFIX, sweepLeftovers, temporaryFor } from '../../src/backend/util/temp-files';
import { partage, retablirPartage } from '../helpers/partage-coupe';

let r: string;
beforeEach(() => {
  r = mkdtempSync(join(tmpdir(), 'pos-provisoires-'));
});
afterEach(() => {
  retablirPartage();
  rmSync(r, { recursive: true, force: true });
});
/** Numéro d'un programme qui ne tourne plus. */
const mort = (): number => spawnSync(process.execPath, ['-e', '0']).pid;
/** Même nom que `temporaryFor`, écrit par un autre programme de ce poste. */
const resteDe = (cible: string, pid: number): string => temporaryFor(cible).replace(`-${process.pid.toString(36)}-`, `-${pid.toString(36)}-`);
const essai = (fn: () => unknown): any => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return null;
};

describe('nom provisoire', () => {
  it('jamais deux fois le même, à côté de la cible, et jamais plus long que ce que le système admet', () => {
    const cible = join(r, 'rapport.docx');
    const [a, b] = [temporaryFor(cible), temporaryFor(cible)];
    expect(a).not.toBe(b);
    expect(a.startsWith(`${cible}.`) && a.endsWith(TEMP_SUFFIX)).toBe(true);
    for (const nom of ['n'.repeat(255), 'é'.repeat(127), '📁'.repeat(63)]) expect(Buffer.byteLength(basename(temporaryFor(join(r, nom))))).toBeLessThanOrEqual(255);
  });

  it('un nom de 250 signes s’écrit, se copie et se dépose ; au-delà de la limite, le message le dit', async () => {
    const long = join(r, `${'n'.repeat(246)}.txt`);
    writeFileAtomic(long, 'un', { failure: 'échec' });
    writeFileAtomic(long, 'deux', { failure: 'échec' });
    expect(readFileSync(long, 'utf8')).toBe('deux');
    await copyFileAtomic(long, join(r, `${'c'.repeat(246)}.txt`), { failure: 'échec' });
    writeNewFile(join(r, `${'d'.repeat(246)}.txt`), Buffer.from('x'));
    expect(readdirSync(r)).toHaveLength(3);
    const trop = join(r, `${'t'.repeat(260)}.txt`);
    for (const e of [essai(() => writeFileAtomic(trop, 'x', { failure: 'échec' })), essai(() => writeNewFile(trop, Buffer.from('x'))), await copyFileAtomic(long, trop, { failure: 'échec' }).catch((x) => x)]) {
      expect(e).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/est trop long : rien n’a été écrit/) });
    }
    expect(readdirSync(r)).toHaveLength(3);
  });
});

describe('restes d’une écriture interrompue', () => {
  it('seul le reste d’un programme arrêté de ce poste est retiré', () => {
    const cible = join(r, 'projet.posprojet');
    const mien = resteDe(cible, mort());
    const gardes = [
      resteDe(cible, process.ppid), // un autre programme de ce poste, qui tourne
      join(r, `projet.posprojet.0123abcd-${mort().toString(36)}-0${TEMP_SUFFIX}`), // un autre poste
      `${cible}${TEMP_SUFFIX}`, // un nom qui n'est pas de cette forme
      join(r, 'à la personne.txt'),
    ];
    for (const f of [mien, ...gardes]) writeFileSync(f, 'reste');
    writeNewFile(cible, Buffer.from('neuf'));
    expect(existsSync(mien)).toBe(false);
    for (const f of gardes) expect(readFileSync(f, 'utf8')).toBe('reste');
    expect(readFileSync(cible, 'utf8')).toBe('neuf');
  });

  it('un reste ne bloque pas une écriture, même s’il ne peut pas être reconnu', () => {
    const cible = join(r, 'a.txt');
    writeFileSync(`${cible}${TEMP_SUFFIX}`, 'reste');
    writeNewFile(cible, Buffer.from('neuf'));
    writeFileAtomic(cible, 'encore', { failure: 'échec' });
    expect(readFileSync(cible, 'utf8')).toBe('encore');
  });

  it('coupure pendant l’écriture, puis retour : même nom accepté, reste retiré, sans relancer l’application', () => {
    const cible = join(r, 'projet.posprojet');
    partage.racine = r;
    const e = essai(() => writeNewFile(cible, Buffer.from('un'), { beforePublish: () => (partage.coupe = true) }));
    expect(e).toMatchObject({ code: 'UNKNOWN' });
    partage.coupe = false;
    expect(readdirSync(r)).toHaveLength(1); // le reste, que la coupure a empêché de retirer
    writeNewFile(cible, Buffer.from('deux'));
    expect(readdirSync(r)).toEqual(['projet.posprojet']);
    expect(readFileSync(cible, 'utf8')).toBe('deux');
  });

  it('un dossier illisible à cet instant est repris à l’écriture suivante', () => {
    const cible = join(r, 'b.txt');
    const mien = resteDe(cible, mort());
    writeFileSync(mien, 'reste');
    partage.racine = r;
    partage.coupe = true;
    sweepLeftovers(r);
    partage.coupe = false;
    sweepLeftovers(r);
    expect(existsSync(mien)).toBe(false);
  });
});

describe('refus du disque', () => {
  it('fichier ouvert par un autre programme : dit, ancien contenu gardé, aucun reste, nouvel essai possible', () => {
    const cible = join(r, 'rapport.docx');
    writeFileSync(cible, 'ancien');
    Object.assign(partage, { racine: r, tenu: cible });
    const e = essai(() => writeFileAtomic(cible, 'nouveau', { failure: 'échec' }));
    expect(e).toMatchObject({ code: 'STORAGE', message: 'Le fichier « rapport.docx » est ouvert par un autre programme, ou protégé. Son ancien contenu est gardé. Fermez-le, puis réessayez.' });
    expect(readFileSync(cible, 'utf8')).toBe('ancien');
    expect(readdirSync(r)).toEqual(['rapport.docx']);
    partage.tenu = '';
    writeFileAtomic(cible, 'nouveau', { failure: 'échec' });
    expect(readFileSync(cible, 'utf8')).toBe('nouveau');
  });

  it('partage coupé à chaque étape d’un remplacement : « injoignable », l’ancien fichier ou le nouveau, jamais un mélange', () => {
    const cible = join(r, 'etat.bin');
    writeFileSync(cible, 'ancien');
    partage.racine = r;
    writeFileAtomic(cible, 'ancien', { failure: 'échec' });
    const etapes = partage.appels.length;
    expect(etapes).toBeGreaterThan(5);
    for (let n = 1; n <= etapes; n++) {
      Object.assign(partage, { appels: [], coupeAu: n, coupe: false });
      const e = essai(() => writeFileAtomic(cible, 'nouveau', { failure: 'échec' }));
      Object.assign(partage, { coupeAu: 0, coupe: false });
      if (e !== null) expect(e, `étape ${n}`).toMatchObject({ code: 'STORAGE', message: expect.stringMatching(/est injoignable : il ne répond plus/) });
      expect(['ancien', 'nouveau'], `étape ${n}`).toContain(readFileSync(cible, 'utf8'));
      if (e !== null) expect(readFileSync(cible, 'utf8'), `étape ${n}`).toBe('ancien');
      writeFileAtomic(cible, 'ancien', { failure: 'échec' });
      expect(readdirSync(r), `étape ${n}`).toEqual(['etat.bin']);
    }
  });

  it('un dossier déjà là n’est jamais recréé : la racine d’un partage refuse d’être créée', () => {
    partage.racine = r;
    writeFileAtomic(join(r, 'a.txt'), 'x', { failure: 'échec' });
    expect(partage.appels).not.toContain('mkdirSync');
    writeFileAtomic(join(r, 'neuf', 'a.txt'), 'x', { failure: 'échec' });
    expect(partage.appels).toContain('mkdirSync');
    mkdirSync(join(r, 'x'));
  });
});
