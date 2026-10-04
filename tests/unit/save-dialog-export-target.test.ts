/**
 * EC-51 (décision R-41, mécanisme commun V7-08 ; lot R3 du chantier R) : destination d'un export — jamais dans
 * l'espace, remplacement seulement confirmé, atomique, fichier protégé jamais remplacé, droits gardés.
 */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copyExportFile, prepareExportTarget, writeExportFile } from '../../src/backend/util/export-target';

let root: string;
let ws: string;
let out: string;
const opts = (overwrite?: boolean) => ({ workspaceDir: ws, overwrite, what: 'L’export', example: '/dossier/export.csv' });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-export-'));
  ws = join(root, 'espace');
  out = join(root, 'sorties');
  mkdirSync(ws);
  mkdirSync(out);
});
afterEach(() => {
  for (const f of readdirSync(out)) if (existsSync(join(out, f))) chmodSync(join(out, f), 0o644);
  rmSync(root, { recursive: true, force: true });
});

describe('destination d’un export (EC-51)', () => {
  it('nouveau fichier : créé ; nom existant sans confirmation : refusé, fichier intact', () => {
    const target = prepareExportTarget(join(out, 'a.csv'), opts());
    expect(target.replacing).toBe(false);
    expect(writeExportFile(target, 'v1', 'échec')).toEqual({
      path: join(out, 'a.csv'),
      size: 2,
      sha256: createHash('sha256').update('v1').digest('hex'),
      replaced: false,
    });
    expect(readFileSync(join(out, 'a.csv'), 'utf8')).toBe('v1');
    expect(() => prepareExportTarget(join(out, 'a.csv'), opts())).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(join(out, 'a.csv'), 'utf8')).toBe('v1');
  });

  it('remplacement confirmé : atomique, droits gardés, aucun temporaire laissé', () => {
    writeFileSync(join(out, 'a.csv'), 'ancien');
    chmodSync(join(out, 'a.csv'), 0o600);
    // Droits tels que le système les rapporte avant le remplacement : sous Windows (NTFS), Node ne voit que l'attribut
    // lecture seule ; `chmod 0o600` y laisse un fichier inscriptible, rapporté `0o666` (RW-R-1, recette du 2026-10-04).
    const before = statSync(join(out, 'a.csv')).mode & 0o777;
    const target = prepareExportTarget(join(out, 'a.csv'), opts(true));
    expect(target.replacing).toBe(true);
    expect(writeExportFile(target, 'nouveau', 'échec')).toMatchObject({ size: 7, replaced: true });
    expect(readFileSync(join(out, 'a.csv'), 'utf8')).toBe('nouveau');
    if (process.platform === 'win32') {
      // Ce que Windows garde réellement : l'état de l'attribut lecture seule (ici absent, fichier inscriptible) ; un
      // fichier en lecture seule n'est jamais remplacé (test « fichier protégé en écriture »).
      expect(statSync(join(out, 'a.csv')).mode & 0o777).toBe(before);
      expect(before & 0o200).toBe(0o200);
    } else {
      expect(statSync(join(out, 'a.csv')).mode & 0o777).toBe(0o600);
    }
    expect(readdirSync(out)).toEqual(['a.csv']);
  });

  it('fichier apparu après le contrôle sans confirmation : rien n’est remplacé', () => {
    const target = prepareExportTarget(join(out, 'b.csv'), opts());
    writeFileSync(join(out, 'b.csv'), 'autre programme');
    expect(() => writeExportFile(target, 'export', 'échec')).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(join(out, 'b.csv'), 'utf8')).toBe('autre programme');
  });

  it('fichier protégé en écriture : jamais remplacé, même confirmé', async () => {
    writeFileSync(join(out, 'p.csv'), 'protégé');
    chmodSync(join(out, 'p.csv'), 0o444);
    const target = prepareExportTarget(join(out, 'p.csv'), opts(true));
    expect(() => writeExportFile(target, 'x', 'échec')).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    writeFileSync(join(root, 'source.bin'), 'x');
    await expect(copyExportFile(join(root, 'source.bin'), target, 'échec')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(join(out, 'p.csv'), 'utf8')).toBe('protégé');
    // MC55-R-6 : la protection reste posée après le refus (attribut lecture seule sous Windows).
    expect(statSync(join(out, 'p.csv')).mode & 0o200).toBe(0);
    expect(readdirSync(out)).toEqual(['p.csv']);
  });

  it('jamais dans l’espace ouvert, même par un lien ; chemin relatif, dossier absent, dossier cible refusés', () => {
    expect(() => prepareExportTarget(join(ws, 'workspace.sqlite'), opts(true))).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    symlinkSync(ws, join(out, 'lien'));
    expect(() => prepareExportTarget(join(out, 'lien', 'x.csv'), opts(true))).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => prepareExportTarget('relatif.csv', opts())).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => prepareExportTarget(join(root, 'absent', 'x.csv'), opts())).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(() => prepareExportTarget(out, opts(true))).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    // Sans espace ouvert, seule la règle du remplacement s'applique.
    expect(prepareExportTarget(join(ws, 'libre.csv'), { ...opts(), workspaceDir: null }).replacing).toBe(false);
  });

  it('copie en flux : création puis remplacement confirmé, empreinte rendue', async () => {
    writeFileSync(join(root, 'archive.zip'), Buffer.alloc(3 * 1024 * 1024, 7));
    const first = await copyExportFile(join(root, 'archive.zip'), prepareExportTarget(join(out, 'z.zip'), opts()), 'échec');
    expect(first).toMatchObject({ replaced: false, size: 3 * 1024 * 1024 });
    writeFileSync(join(root, 'archive.zip'), 'plus court');
    const second = await copyExportFile(join(root, 'archive.zip'), prepareExportTarget(join(out, 'z.zip'), opts(true)), 'échec');
    expect(second).toMatchObject({ replaced: true, size: 10 });
    expect(readFileSync(join(out, 'z.zip'), 'utf8')).toBe('plus court');
    expect(readdirSync(out)).toEqual(['z.zip']);
  });

  it('échec au milieu du remplacement : l’ancien fichier reste intact, aucun temporaire laissé', async () => {
    writeFileSync(join(out, 'a.csv'), 'ancien');
    // Copie : source illisible (absente) au moment de la copie.
    await expect(copyExportFile(join(root, 'absente.zip'), prepareExportTarget(join(out, 'a.csv'), opts(true)), 'Copie impossible.')).rejects.toMatchObject({
      code: 'INTERNAL',
      message: 'Copie impossible.',
    });
    expect(readFileSync(join(out, 'a.csv'), 'utf8')).toBe('ancien');
    expect(readdirSync(out)).toEqual(['a.csv']);
  });

  it('deux remplacements simultanés : fichier final complet (l’un ou l’autre, jamais mélangé), aucun temporaire', async () => {
    writeFileSync(join(out, 'z.bin'), 'ancien');
    const a = Buffer.alloc(4 * 1024 * 1024, 0x61);
    const b = Buffer.alloc(3 * 1024 * 1024 + 17, 0x62);
    writeFileSync(join(root, 'a.bin'), a);
    writeFileSync(join(root, 'b.bin'), b);
    const [ra, rb] = await Promise.all([
      copyExportFile(join(root, 'a.bin'), prepareExportTarget(join(out, 'z.bin'), opts(true)), 'échec'),
      copyExportFile(join(root, 'b.bin'), prepareExportTarget(join(out, 'z.bin'), opts(true)), 'échec'),
    ]);
    expect(ra.replaced && rb.replaced).toBe(true);
    const final = readFileSync(join(out, 'z.bin'));
    expect(final.equals(a) || final.equals(b)).toBe(true);
    expect(readdirSync(out)).toEqual(['z.bin']);
  });

  it('MC18-L-8 : un fichier de la personne nommé « <cible>.project-os-tmp » n’est jamais supprimé par un remplacement', async () => {
    writeFileSync(join(out, 'a.csv'), 'ancien');
    writeFileSync(join(out, 'a.csv.project-os-tmp'), 'à la personne');
    expect(writeExportFile(prepareExportTarget(join(out, 'a.csv'), opts(true)), 'nouveau', 'échec')).toMatchObject({ replaced: true });
    writeFileSync(join(root, 'source.bin'), 'copie');
    await copyExportFile(join(root, 'source.bin'), prepareExportTarget(join(out, 'a.csv'), opts(true)), 'échec');
    expect(readFileSync(join(out, 'a.csv'), 'utf8')).toBe('copie');
    expect(readFileSync(join(out, 'a.csv.project-os-tmp'), 'utf8')).toBe('à la personne');
    expect(readdirSync(out).sort()).toEqual(['a.csv', 'a.csv.project-os-tmp']);
  });

  it('MC18-VSDX-7 : extension attendue ajoutée quand elle manque ; MC18-VSDX-8 : lien pendant refusé au message propre', () => {
    const ext = (p: string) => prepareExportTarget(join(out, p), { ...opts(), extension: '.vsdx' }).path;
    expect(ext('graphe')).toBe(join(out, 'graphe.vsdx'));
    expect(ext('graphe.txt')).toBe(join(out, 'graphe.txt.vsdx'));
    expect(ext('graphe.VSDX')).toBe(join(out, 'graphe.VSDX'));
    expect(prepareExportTarget(join(out, 'sans-option'), opts()).path).toBe(join(out, 'sans-option')); // option absente : inchangé
    // Nom complété déjà pris, sans confirmation : refusé.
    writeFileSync(join(out, 'pris.vsdx'), 'x');
    expect(() => prepareExportTarget(join(out, 'pris'), { ...opts(), extension: '.vsdx' })).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    // MC20-R-3 : même confirmé (la confirmation portait sur « pris »), le nom complété n'est jamais remplacé.
    writeFileSync(join(out, 'pris'), 'autre');
    expect(() => prepareExportTarget(join(out, 'pris'), { ...opts(true), extension: '.vsdx' })).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readFileSync(join(out, 'pris.vsdx'), 'utf8')).toBe('x');
    // Nom déjà complet et confirmé : remplacement normal.
    expect(prepareExportTarget(join(out, 'pris.vsdx'), { ...opts(true), extension: '.vsdx' }).replacing).toBe(true);
    symlinkSync(join(root, 'absent.vsdx'), join(out, 'pendant.vsdx'));
    for (const overwrite of [false, true]) {
      expect(() => prepareExportTarget(join(out, 'pendant.vsdx'), opts(overwrite))).toThrow(
        expect.objectContaining({ code: 'CONFLICT', message: '« pendant.vsdx » est un lien vers un emplacement absent : rien n’a été écrit. Choisissez un autre nom.' }),
      );
    }
    expect(existsSync(join(root, 'absent.vsdx'))).toBe(false);
  });

  it('R-7 : sans remplacement confirmé, une entrée apparue au dernier moment n’est jamais remplacée', () => {
    // Lien symbolique cassé : invisible pour le contrôle d'existence, présent au moment de publier.
    const target = prepareExportTarget(join(out, 'course.csv'), opts());
    expect(target.replacing).toBe(false);
    symlinkSync(join(root, 'nulle-part.csv'), join(out, 'course.csv'));
    expect(() => writeExportFile(target, 'export', 'échec')).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
    expect(readlinkSync(join(out, 'course.csv'))).toBe(join(root, 'nulle-part.csv'));
    expect(readdirSync(out)).toEqual(['course.csv']);
  });
});
