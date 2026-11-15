/**
 * Mission 4 de L, FMT-4 et FMT-5 : convertisseur facultatif du poste (`src/backend/modules/documents/converter.ts`).
 * Détection (variable, `PATH`), bornes (taille), arguments d'isolement ; essai avec le **vrai** LibreOffice seulement
 * s'il sait convertir les textes (sinon ignoré : conversion réelle non vérifiée ici).
 */
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { PreviewStore } from '../../src/backend/modules/documents/conversions';
import { conversionArgs, convertFile, CONVERTER_ENV, converterFamilyOf, converterLimits, converterStatus, locateConverter, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { withPrivateTmp } from '../fixtures/formats/private-tmp';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

const dir = mkdtempSync(join(tmpdir(), 'formats-conversion-'));
const saved = { converter: process.env[CONVERTER_ENV], mode: process.env['FAKE_CONVERTER_MODE'] };
afterEach(() => {
  if (saved.converter === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = saved.converter;
  if (saved.mode === undefined) delete process.env['FAKE_CONVERTER_MODE'];
  else process.env['FAKE_CONVERTER_MODE'] = saved.mode;
  converterLimits.maxBytes = 50 * 1024 * 1024;
  resetConverterCache();
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function errorOf(p: Promise<unknown>): Promise<(Error & { code?: string }) | undefined> {
  try {
    await p;
  } catch (e) {
    return e as Error & { code?: string };
  }
  return undefined;
}

describe('détection du convertisseur', () => {
  it('variable : chemin exécutable retenu ; `none` : aucun ; fichier non exécutable : introuvable (hors Windows) ; sous Windows, existence seule (F_OK)', () => {
    const fake = writeFakeConverter(mkdtempSync(join(dir, 'a-')));
    process.env[CONVERTER_ENV] = fake;
    expect(locateConverter()).toEqual({ path: fake, disabled: false, configured: true });
    process.env[CONVERTER_ENV] = 'NONE';
    expect(locateConverter()).toEqual({ path: null, disabled: true, configured: true });
    const plain = join(dir, 'pas-executable');
    writeFileSync(plain, '#!/bin/sh\n');
    chmodSync(plain, 0o644);
    process.env[CONVERTER_ENV] = plain;
    // Windows n'a pas de bit d'exécution : un fichier existant est retenu (`F_OK`, comme `soffice.exe`), puis la
    // conversion témoin dit ce qu'il sait faire (MC36-L-2 c) ; ailleurs, il faut le droit d'exécution (`X_OK`).
    expect(locateConverter()).toEqual({ path: process.platform === 'win32' ? plain : null, disabled: false, configured: true });
    // Chemin absent : introuvable sur toute plateforme.
    process.env[CONVERTER_ENV] = join(dir, 'absent', 'soffice.exe');
    expect(locateConverter()).toEqual({ path: null, disabled: false, configured: true });
    // Dossier : introuvable sur toute plateforme.
    process.env[CONVERTER_ENV] = dir;
    expect(locateConverter()).toEqual({ path: null, disabled: false, configured: true });
  });

  it('famille d’un fichier d’après son extension ; arguments d’isolement', () => {
    expect(converterFamilyOf('a.DOCX')).toBe('text');
    expect(converterFamilyOf('a.rtf')).toBe('text');
    expect(converterFamilyOf('a.xls')).toBe('spreadsheet');
    expect(converterFamilyOf('a.pps')).toBe('presentation');
    expect(converterFamilyOf('a.pdf')).toBeNull();
    const args = conversionArgs('/tmp/profil', 'pdf', '/tmp/sortie', ['/tmp/entree/source.docx']);
    // Adresse du profil : `file:///tmp/profil` ; sous Windows, `/tmp/profil` est relatif au lecteur courant (MC36-L-2).
    if (process.platform === 'win32') expect(args[0]).toMatch(/^-env:UserInstallation=file:\/\/\/[A-Za-z]:\/tmp\/profil$/u);
    else expect(args[0]).toBe('-env:UserInstallation=file:///tmp/profil');
    expect(args).toEqual(expect.arrayContaining(['--headless', '--norestore', '--nolockcheck', '--nodefault', '--convert-to', 'pdf', '--outdir', '/tmp/sortie']));
    expect(args.at(-1)).toBe('/tmp/entree/source.docx');
  });
});

describe('bornes de la conversion', () => {
  it('résultat plus grand que la borne : refusé, rien gardé', async () => {
    const fake = writeFakeConverter(mkdtempSync(join(dir, 'b-')));
    process.env['FAKE_CONVERTER_MODE'] = 'huge';
    converterLimits.maxBytes = 1024 * 1024;
    const e = await errorOf(convertFile(fake, join(CORPUS_DIR, 'texte/note.docx'), 'pdf', 'Essai'));
    expect(e).toMatchObject({ code: 'VALIDATION', message: 'Essai : le fichier converti dépasse la taille maximale de 1 Mo ; il n’a pas été gardé.' });
  });

  it('entrée introuvable : erreur, aucun dossier temporaire laissé (dossier temporaire privé de l’essai, MC23-P-2)', async () => {
    const fake = writeFakeConverter(mkdtempSync(join(dir, 'c-')));
    // Seuls les dossiers de cet essai comptent (jamais le /tmp partagé avec d'autres essais) ; la création est observée.
    const { result, tmp, created } = await withPrivateTmp(dir, () => errorOf(convertFile(fake, join(dir, 'absent.docx'), 'pdf', 'Essai')));
    expect(result).toBeDefined();
    expect(created.some((n) => n.startsWith('project-os-conversion-'))).toBe(true);
    expect(readdirSync(tmp)).toEqual([]);
  });
});

describe('arrêt au délai de tout le groupe de processus (MC11-L-2)', () => {
  it('le petit-enfant lancé par le convertisseur (comme soffice.bin) est arrêté avec lui', async () => {
    const fake = writeFakeConverter(mkdtempSync(join(dir, 'g-')));
    const pidFile = join(dir, 'petit-enfant.pid');
    process.env['FAKE_CONVERTER_MODE'] = 'hang-child';
    process.env['FAKE_CONVERTER_PID'] = pidFile;
    converterLimits.timeoutMs = 1500;
    try {
      const e = await errorOf(convertFile(fake, join(CORPUS_DIR, 'texte/note.docx'), 'pdf', 'Essai'));
      expect(e).toMatchObject({ code: 'INTERNAL', message: expect.stringContaining('dans le délai de 2 s') });
      const pid = Number(readFileSync(pidFile, 'utf8'));
      const alive = () => {
        try { process.kill(pid, 0); }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false;
          throw error;
        }
        // Un zombie Linux a déjà cessé toute exécution ; PID 1 peut tarder à le récolter dans un conteneur.
        // Une erreur de permission ne doit jamais passer pour un processus arrêté.
        if (process.platform === 'linux') {
          try {
            const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
            return !/^[ZX] /.test(stat.slice(stat.lastIndexOf(')') + 2));
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
            throw error;
          }
        }
        return true;
      };
      for (let k = 0; k < 40 && alive(); k++) await new Promise((r) => setTimeout(r, 50));
      expect(alive()).toBe(false);
    } finally {
      converterLimits.timeoutMs = 120_000;
      delete process.env['FAKE_CONVERTER_PID'];
    }
  }, 30_000);
});

describe('aperçus fidèles : dossier privé de la session (MC10-L-1)', () => {
  it('deux sessions : deux dossiers privés distincts (MC11-L-2)', () => {
    const a = new PreviewStore();
    const b = new PreviewStore();
    try {
      a.write('x-v1.pdf', Buffer.from('%PDF-a'));
      b.write('x-v1.pdf', Buffer.from('%PDF-b'));
      expect(a.directory).not.toBe(b.directory);
      expect(readFileSync(join(a.directory!, 'x-v1.pdf'), 'utf8')).toBe('%PDF-a');
    } finally {
      a.dispose();
      b.dispose();
    }
  });

  it('toute plateforme : aperçu écrit, remplacé (même nom), purge du dossier privé', () => {
    const store = new PreviewStore();
    const first = store.write('e-v1.pdf', Buffer.from('%PDF-1'));
    const privateDir = store.directory!;
    expect(dirname(first)).toBe(privateDir);
    expect(readFileSync(first, 'utf8')).toBe('%PDF-1');
    // Un fichier présent sous ce nom est retiré puis réécrit (jamais complété).
    expect(store.write('e-v1.pdf', Buffer.from('%PDF-2'))).toBe(first);
    expect(readFileSync(first, 'utf8')).toBe('%PDF-2');
    // Dossier remplacé par un fichier : refus, rien d'écrit.
    rmSync(privateDir, { recursive: true });
    writeFileSync(privateDir, 'pas un dossier');
    expect(() => store.write('e-v2.pdf', Buffer.from('%PDF-3'))).toThrow(/dossier privé des aperçus a été remplacé ou ouvert/);
    expect(readFileSync(privateDir, 'utf8')).toBe('pas un dossier');
    rmSync(privateDir);
    store.dispose();
    expect(store.directory).toBeNull();
  });

  // Droits POSIX (0700, 0600, dossier ouvert) et liens symboliques (droit ou mode développeur requis sous Windows) :
  // essai propre aux systèmes POSIX, inchangé ; sous Windows, le produit ne contrôle pas les bits de mode (sans objet)
  // et l'essai précédent couvre l'écriture, le remplacement et la purge (MC36-L-2 d).
  it.skipIf(process.platform === 'win32')('dossier 0700 et fichiers 0600 ; lien préparé sous le nom d’un aperçu retiré, jamais suivi ; dossier remplacé par un lien ou ouvert : refus ; purge', () => {
    const store = new PreviewStore();
    const first = store.write('d-v1.pdf', Buffer.from('%PDF-1'));
    const privateDir = store.directory!;
    expect(lstatSync(privateDir).mode & 0o777).toBe(0o700);
    expect(lstatSync(first).mode & 0o777).toBe(0o600);
    // Lien préparé à la place d'un aperçu : retiré, la cible n'est jamais écrite.
    const victim = join(dir, 'victime.txt');
    writeFileSync(victim, 'intact');
    const planted = join(privateDir, 'd-v2.pdf');
    symlinkSync(victim, planted);
    store.write('d-v2.pdf', Buffer.from('%PDF-2'));
    expect(readFileSync(victim, 'utf8')).toBe('intact');
    expect(lstatSync(planted).isSymbolicLink()).toBe(false);
    // Dossier ouvert à d'autres comptes : refus, rien d'écrit.
    chmodSync(privateDir, 0o755);
    expect(() => store.write('d-v3.pdf', Buffer.from('%PDF-3'))).toThrow(/dossier privé des aperçus a été remplacé ou ouvert/);
    expect(existsSync(join(privateDir, 'd-v3.pdf'))).toBe(false);
    chmodSync(privateDir, 0o700);
    // Dossier remplacé par un lien vers un autre dossier : refus, rien d'écrit.
    const moved = `${privateDir}-deplace`;
    renameSync(privateDir, moved);
    const elsewhere = join(dir, 'ailleurs');
    mkdirSync(elsewhere);
    symlinkSync(elsewhere, privateDir);
    expect(() => store.write('d-v4.pdf', Buffer.from('%PDF-4'))).toThrow(/dossier privé des aperçus a été remplacé ou ouvert/);
    expect(readdirSync(elsewhere)).toEqual([]);
    rmSync(privateDir);
    renameSync(moved, privateDir);
    // Purge.
    store.dispose();
    expect(existsSync(privateDir)).toBe(false);
    expect(store.directory).toBeNull();
  });
});

// LibreOffice réel du poste, sans la variable : essayé seulement s'il convertit les textes.
delete process.env[CONVERTER_ENV];
const real = locateConverter().path ? await converterStatus(true) : null;
if (saved.converter !== undefined) process.env[CONVERTER_ENV] = saved.converter;
resetConverterCache();
// Exigé par la recette Windows qui l'a installé (PROJECT_OS_REQUIRE_LIBREOFFICE=1) : introuvable par la recherche du produit
// ou sans Writer, le fichier échoue (tests/helpers/exigence-composants.mts).
const texteReel = exigerLibreOffice(real?.families.text === true, real?.detail ?? 'aucun LibreOffice trouvé par la recherche du produit (PATH, chemins usuels)');

describe('convertisseur réel du poste', () => {
  it.runIf(exigerLibreOffice(real !== null, 'aucun LibreOffice trouvé par la recherche du produit (PATH, chemins usuels)'))('un LibreOffice trouvé est « disponible » ou « incomplet », jamais « absent » ; version relevée', () => {
    expect(['available', 'incomplete']).toContain(real!.state);
    expect(real!.path).toBeTruthy();
  });

  it.runIf(texteReel)('conversion réelle d’un .docx en PDF', async () => {
    const pdf = await convertFile(real!.path!, join(CORPUS_DIR, 'texte/note.docx'), 'pdf', 'Essai réel');
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(existsSync(join(CORPUS_DIR, 'texte/note.pdf'))).toBe(false);
  }, 180_000);
});
