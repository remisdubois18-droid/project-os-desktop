/**
 * D-361 (décision du propriétaire du 2026-12-15 : « rester dans les règles et ne pas être attaquable ») — sources des
 * logiciels libres livrés (runtime Java GPLv2, LibreOffice MPL/LGPL) publiées avec l'installateur, avis « logiciels
 * libres » livré dans le paquet Windows avec les droits dus aux utilisateurs des bibliothèques LGPL (LGPL 2.1 § 6).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { FREE_SOFTWARE_NOTICE, inspectFreeSoftwareNotice } from '../../scripts/check-package.mjs';
import { LIBREOFFICE } from '../../scripts/prepare-libreoffice.mjs';
import { CHROMIUM_VERSION, ELECTRON_VERSION, LO_SOURCE_TARBALL, SOURCES_TIERCES, checkSourcesTierces, externalsFromDownloadList, index, readDownloadList, tarContentDigest } from '../../scripts/prepare-sources-tierces.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'd360-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const A = 'a'.repeat(64);
const B = 'b'.repeat(64);

describe('bibliothèques tierces de LibreOffice (download.lst)', () => {
  it('variables développées, outils d’essai écartés, polices et jars pris dans extern/', () => {
    const list = [
      'CAIRO_VERSION_MICRO := 4',
      `CAIRO_SHA256SUM := ${A}`,
      'CAIRO_TARBALL := cairo-1.18.$(CAIRO_VERSION_MICRO).tar.xz',
      `OPENSYMBOL_SHA256SUM := ${B}`,
      `OPENSYMBOL_TTF := ${B}-opens___.ttf`,
      `ODFVALIDATOR_SHA256SUM := ${A}`,
      'ODFVALIDATOR_JAR := odfvalidator-0.13.0-jar-with-dependencies.jar',
      '# commentaire',
    ].join('\n');
    expect(externalsFromDownloadList(list)).toEqual([
      { file: 'cairo-1.18.4.tar.xz', sha256: A, url: 'https://dev-www.libreoffice.org/src/cairo-1.18.4.tar.xz' },
      { file: `${B}-opens___.ttf`, sha256: B, url: `https://dev-www.libreoffice.org/extern/${B}-opens___.ttf` },
    ]);
  });

  const cachedLo = resolve('build/sources-tierces-dl', ...LO_SOURCE_TARBALL.split('/'));
  it.skipIf(!existsSync(cachedLo))('liste figée (sources-tierces-libreoffice.json) = download.lst des sources épinglées', () => {
    const pinned = JSON.parse(readFileSync(resolve('scripts/sources-tierces-libreoffice.json'), 'utf8')) as { libreoffice: string; externals: unknown[] };
    expect(pinned.libreoffice).toBe(LIBREOFFICE.version);
    expect(pinned.externals).toEqual(externalsFromDownloadList(readDownloadList(cachedLo)));
  }, 120_000);

  it('empreinte absente, variable inconnue ou nom de fichier dangereux : refusé', () => {
    expect(() => externalsFromDownloadList('X_TARBALL := x.tar.gz')).toThrow(/empreinte de X_TARBALL/);
    expect(() => externalsFromDownloadList(`X_SHA256SUM := ${A}\nX_TARBALL := x-$(NOPE).tar.gz`)).toThrow(/NOPE inconnue/);
    expect(() => externalsFromDownloadList(`X_SHA256SUM := ${A}\nX_TARBALL := ../x.tar.gz`)).toThrow(/nom de fichier refusé/);
    expect(() => externalsFromDownloadList('# rien')).toThrow(/aucune bibliothèque/);
  });
});

/** Archive tar minimale (fichiers ordinaires), dans l'ordre donné. */
function tar(entries: [string, string][]): Buffer {
  const blocks: Buffer[] = [];
  for (const [name, content] of entries) {
    const h = Buffer.alloc(512);
    h.write(name, 0, 'utf8');
    h.write('0000644\0', 100);
    h.write('0000000\0', 108);
    h.write('0000000\0', 116);
    h.write(`${Buffer.byteLength(content).toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.write('        ', 148);
    h.write('0', 156);
    h.write('ustar\u000000', 257, 'binary');
    let sum = 0;
    for (const b of h) sum += b;
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    const body = Buffer.from(content);
    blocks.push(h, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

describe('empreinte du contenu d’une archive (révisions de chromium.googlesource.com)', () => {
  it('même contenu recompressé ou réordonné : même empreinte ; contenu changé : autre empreinte', async () => {
    const a = join(scratch, 'a.tar.gz');
    const b = join(scratch, 'b.tar.gz');
    const c = join(scratch, 'c.tar.gz');
    writeFileSync(a, gzipSync(tar([['x/BUILD.gn', 'un'], ['x/lib.c', 'deux']]), { level: 1 }));
    writeFileSync(b, gzipSync(tar([['x/lib.c', 'deux'], ['x/BUILD.gn', 'un']]), { level: 9 }));
    writeFileSync(c, gzipSync(tar([['x/BUILD.gn', 'un'], ['x/lib.c', 'trois']])));
    expect(readFileSync(a).equals(readFileSync(b))).toBe(false);
    expect(await tarContentDigest(a)).toBe(await tarContentDigest(b));
    expect(await tarContentDigest(c)).not.toBe(await tarContentDigest(a));
  });
});

describe('dossier sources-tierces avant publication', () => {
  function folder(name: string) {
    const dir = join(scratch, name);
    mkdirSync(join(dir, 'java'), { recursive: true });
    writeFileSync(join(dir, 'java', 'src.tar.gz'), 'sources');
    writeFileSync(join(dir, 'SOURCES-TIERCES.txt'), 'index');
    writeFileSync(join(dir, 'SHA256SUMS'), `${sha('sources')}  java/src.tar.gz\n`);
    return dir;
  }
  const required = [{ path: 'java/src.tar.gz', sha256: sha('sources') }];
  const opts = { required, expectedIndex: null };

  it('complet : aucun problème', async () => {
    expect(await checkSourcesTierces(folder('ok'), opts)).toEqual([]);
  });

  it('absent, archive exigée manquante, altérée, fichier non listé, lien, index d’une autre version : refusé', async () => {
    expect(await checkSourcesTierces(join(scratch, 'nulle-part'), opts)).toEqual([expect.stringMatching(/dossier des sources tierces absent/)]);
    expect(await checkSourcesTierces(folder('autre'), { required: [...required, { path: 'libreoffice/lo.tar.xz', sha256: A }], expectedIndex: null })).toEqual(['libreoffice/lo.tar.xz : source exigée absente ou à une autre empreinte.']);
    const altered = folder('alteree');
    writeFileSync(join(altered, 'java', 'src.tar.gz'), 'autre chose');
    expect(await checkSourcesTierces(altered, opts)).toEqual(['java/src.tar.gz : empreinte différente de SHA256SUMS.']);
    const extra = folder('en-trop');
    writeFileSync(join(extra, 'java', 'notes.txt'), 'x');
    symlinkSync('/etc/hostname', join(extra, 'lien'));
    expect(await checkSourcesTierces(extra, opts)).toEqual(['java/notes.txt : fichier non listé dans SHA256SUMS.', 'lien : lien symbolique refusé.']);
    expect(await checkSourcesTierces(folder('index'), { required })).toEqual(['SOURCES-TIERCES.txt : texte différent de celui de cette version.']);
    // Archive à contenu épinglé (révision gitiles) : contenu différent refusé.
    const tree = folder('arbre');
    writeFileSync(join(tree, 'java', 'src.tar.gz'), gzipSync(tar([['f', 'x']])));
    writeFileSync(join(tree, 'SHA256SUMS'), `${createHash('sha256').update(readFileSync(join(tree, 'java', 'src.tar.gz'))).digest('hex')}  java/src.tar.gz\n`);
    expect(await checkSourcesTierces(tree, { required: [{ path: 'java/src.tar.gz', contentSha256: A }], expectedIndex: null })).toEqual(['java/src.tar.gz : contenu différent de la révision exigée.']);
    // Les archives épinglées sont exigées par défaut.
    expect(await checkSourcesTierces(folder('defaut'), { expectedIndex: null })).toEqual(SOURCES_TIERCES.map((s) => `${s.path} : source exigée absente${s.sha256 ? ' ou à une autre empreinte' : ''}.`));
  });

  it('préparation : un dossier de sortie qui n’est pas un dossier de sources tierces n’est jamais effacé', () => {
    const other = join(scratch, 'autre-dossier');
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, 'precieux.txt'), 'à garder');
    const r = spawnSync(process.execPath, ['scripts/prepare-sources-tierces.mjs', '--out', other], { encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("n'est pas un dossier de sources tierces");
    expect(readFileSync(join(other, 'precieux.txt'), 'utf8')).toBe('à garder');
    expect(spawnSync(process.execPath, ['scripts/prepare-sources-tierces.mjs', '--out'], { encoding: 'utf8' }).stderr).toContain('--out : indiquez un dossier.');
  });

  const prepared = resolve('release/sources-tierces');
  it.skipIf(!existsSync(prepared))('dossier réellement préparé : complet (Java, LibreOffice et ses bibliothèques, FFmpeg, dictionnaires)', async () => {
    expect(await checkSourcesTierces(prepared)).toEqual([]);
  }, 300_000);

  it('index : versions livrées et où trouver les autres sources', () => {
    const text = index();
    expect(text).toContain('Eclipse Temurin 21.0.13+9');
    expect(text).toContain(`LibreOffice ${LIBREOFFICE.version}`);
    expect(text).toContain('FFmpeg');
    expect(text).toContain('--strip-debug --no-header-files --no-man-pages --compress zip-9');
    expect(readFileSync(resolve('scripts/prepare-java.mjs'), 'utf8')).toContain("'--strip-debug', '--no-header-files', '--no-man-pages', '--compress', 'zip-9'");
    expect(text).toContain('resources\\mpp\\sources');
  });
});

describe('avis des logiciels libres livré (LOGICIELS-LIBRES.txt)', () => {
  const notice = readFileSync(resolve('resources', FREE_SOFTWARE_NOTICE), 'utf8');

  it('versions identiques aux composants préparés ; droits LGPL 2.1 § 6 ; où trouver les sources', () => {
    expect(notice).toContain(`LibreOffice ${LIBREOFFICE.version}`);
    expect(notice).toContain('Eclipse Temurin 21.0.13+9');
    expect(readFileSync(resolve('scripts/prepare-java.mjs'), 'utf8')).toContain('jdk-21.0.13%2B9');
    expect(notice).toContain('MPXJ 16.11.0');
    expect(readFileSync(resolve('electron-builder.yml'), 'utf8')).toContain('sources/mpxj-16.11.0-sources.jar');
    expect(notice).toContain('modifier Project OS pour votre propre usage');
    expect(notice).toContain("pratiquer l'ingénierie inverse de Project OS dans la seule mesure nécessaire pour déboguer ces modifications");
    // Sources publiées en ligne à une adresse fixe (D-382) : essai détaillé dans d382-publication-sources.test.ts.
    expect(notice).toContain('dossier\n« sources-tierces »');
    expect(notice).toContain('pendant au moins trois ans');
    expect(notice).toContain('FFmpeg');
  });

  it('Electron livré (OPS-N03, chantier B8) : même version dans package.json, les sources de FFmpeg et l’avis', () => {
    const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { devDependencies?: Record<string, string>; dependencies?: Record<string, string> };
    expect(pkg.devDependencies?.electron ?? pkg.dependencies?.electron).toBe(ELECTRON_VERSION);
    expect(notice).toContain(`(version ${ELECTRON_VERSION})`);
    expect(notice).toContain(`(Chromium ${CHROMIUM_VERSION})`);
    const electronFiles = SOURCES_TIERCES.filter((s) => s.path.startsWith('electron/electron-v'));
    expect(electronFiles.length).toBeGreaterThan(0);
    for (const f of electronFiles) {
      expect(f.path.startsWith(`electron/electron-v${ELECTRON_VERSION}/`)).toBe(true);
      expect(f.url).toContain(`/electron/electron/v${ELECTRON_VERSION}/`);
    }
    // Correctifs publiés avec les sources : 8 pour Electron 44.13.2 (liste `.patches`) ; à relever à chaque montée.
    expect(electronFiles.filter((f) => f.path.endsWith('.patch')).length).toBe(8);
  });

  it('contrôle du paquet : exigé sous Windows, au contenu exact du dépôt', () => {
    const dir = join(scratch, 'resources');
    mkdirSync(dir, { recursive: true });
    expect(inspectFreeSoftwareNotice(dir, true)).toEqual([`${FREE_SOFTWARE_NOTICE} : avis des logiciels libres absent du paquet Windows (sources et droits LGPL, D-361).`]);
    expect(inspectFreeSoftwareNotice(dir, false)).toEqual([]);
    writeFileSync(join(dir, FREE_SOFTWARE_NOTICE), notice.replace('ingénierie inverse', 'rien'));
    expect(inspectFreeSoftwareNotice(dir, true)).toEqual([`${FREE_SOFTWARE_NOTICE} : contenu différent de resources/${FREE_SOFTWARE_NOTICE} du dépôt.`]);
    writeFileSync(join(dir, FREE_SOFTWARE_NOTICE), notice);
    expect(inspectFreeSoftwareNotice(dir, true)).toEqual([]);
  });
});
