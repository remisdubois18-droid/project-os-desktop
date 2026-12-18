/**
 * D-382 (demande du propriétaire du 2026-12-17, suite de D-361) — sources des logiciels libres livrés publiées en ligne
 * à une adresse fixe, donnée par l'avis livré : publication GitHub `sources-tierces-<clé>` faite par le workflow
 * « Sources des logiciels libres » à chaque fusion qui touche la liste épinglée.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { FREE_SOFTWARE_NOTICE } from '../../scripts/check-package.mjs';
import { INDEX_FILE, SOURCES_TIERCES, SUMS_FILE, index } from '../../scripts/prepare-sources-tierces.mjs';
import { SOURCES_REPO, archiveOf, assetNames, buildAssets, releaseNotes, releaseTag, releaseUrl, sourcesKey } from '../../scripts/publier-sources-tierces.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'd382-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

describe('adresse de publication des sources', () => {
  it('l’avis livré donne l’adresse de la liste épinglée actuelle (à mettre à jour à chaque montée d’un composant)', () => {
    const notice = readFileSync(resolve('resources', FREE_SOFTWARE_NOTICE), 'utf8');
    expect(releaseUrl()).toBe(`https://github.com/${SOURCES_REPO}/releases/tag/${releaseTag()}`);
    expect(notice).toContain(`  ${releaseUrl()}\n`);
    expect(notice).toContain('extrayez-y chaque archive .tar');
    expect(notice).toContain('pendant au moins trois ans');
  });

  it('OPS-R04 : l’offre écrite donne une adresse où l’adresser (page des demandes du dépôt public)', () => {
    const notice = readFileSync(resolve('resources', FREE_SOFTWARE_NOTICE), 'utf8');
    expect(notice).toContain(`sur simple demande écrite à l'éditeur de Project OS, déposée à l'adresse :\n  https://github.com/${SOURCES_REPO}/issues\n`);
  });

  it('dépôt de publication = dépôt de Project OS (badges du README)', () => {
    expect(readFileSync(resolve('README.md'), 'utf8')).toContain(`https://github.com/${SOURCES_REPO}/actions/`);
  });

  it('clé : stable pour une même liste, change dès qu’une source ou l’index change', () => {
    expect(sourcesKey()).toMatch(/^[0-9a-f]{12}$/);
    expect(sourcesKey()).toBe(sourcesKey(SOURCES_TIERCES, index()));
    const changed = SOURCES_TIERCES.map((s, i) => (i === 0 ? { ...s, sha256: 'f'.repeat(64) } : s));
    expect(sourcesKey(changed)).not.toBe(sourcesKey());
    expect(sourcesKey(SOURCES_TIERCES, `${index()} `)).not.toBe(sourcesKey());
    expect(releaseNotes()).toContain(sourcesKey());
  });

  it('chaque source va dans une archive connue ; noms attendus de la publication', () => {
    for (const s of SOURCES_TIERCES) expect(archiveOf(s.path)).toMatch(/^(java|libreoffice|libreoffice-externes|electron|dictionnaires)\.tar$/);
    expect(archiveOf('libreoffice/externes/cairo.tar.xz')).toBe('libreoffice-externes.tar');
    expect(() => archiveOf('autre/x')).toThrow(/partie inconnue/);
    expect(() => archiveOf('racine.txt')).toThrow(/partie inconnue/);
    expect(assetNames()).toEqual(['SHA256SUMS', 'SOURCES-TIERCES.txt', 'dictionnaires.tar', 'electron.tar', 'java.tar', 'libreoffice-externes.tar', 'libreoffice.tar']);
  });
});

// Les archives sont faites par le tar GNU de l'ouvrier Ubuntu du workflow (`--sort=name`, `--format=gnu`) ; le tar de
// Windows (bsdtar) ne connaît pas ces options (code 128, recette Windows du 18/12/2026) : éprouvé hors Windows seulement.
describe.skipIf(process.platform === 'win32')('fichiers publiés', () => {
  const sources = [
    { path: 'java/src.tar.gz', sha256: sha('java') },
    { path: 'libreoffice/lo.tar.xz', sha256: sha('lo') },
    { path: 'libreoffice/externes/cairo.tar.xz', sha256: sha('cairo') },
  ];
  function folder(name: string, extra = '') {
    const dir = join(scratch, name);
    mkdirSync(join(dir, 'java'), { recursive: true });
    mkdirSync(join(dir, 'libreoffice', 'externes'), { recursive: true });
    writeFileSync(join(dir, 'java', 'src.tar.gz'), 'java');
    writeFileSync(join(dir, 'libreoffice', 'lo.tar.xz'), 'lo');
    writeFileSync(join(dir, 'libreoffice', 'externes', 'cairo.tar.xz'), 'cairo');
    writeFileSync(join(dir, INDEX_FILE), 'index');
    writeFileSync(join(dir, SUMS_FILE), `${sources.map((s) => `${s.sha256}  ${s.path}`).join('\n')}\n${extra}`);
    return dir;
  }
  const opts = { sources, expectedIndex: 'index' };

  it('index, empreintes et une archive par partie ; extraites ensemble, elles redonnent le dossier contrôlé', async () => {
    const out = join(scratch, 'publication');
    expect(await buildAssets(folder('complet'), out, opts)).toEqual([]);
    expect(readdirSync(out).sort()).toEqual(assetNames(sources));
    expect(readdirSync(out).sort()).toEqual(['SHA256SUMS', 'SOURCES-TIERCES.txt', 'java.tar', 'libreoffice-externes.tar', 'libreoffice.tar']);
    const back = join(scratch, 'extrait');
    mkdirSync(back);
    for (const f of readdirSync(out)) {
      if (f.endsWith('.tar')) expect(spawnSync('tar', ['-xf', join(out, f), '-C', back]).status).toBe(0);
      else writeFileSync(join(back, f), readFileSync(join(out, f)));
    }
    expect(readFileSync(join(back, 'libreoffice', 'externes', 'cairo.tar.xz'), 'utf8')).toBe('cairo');
    expect(spawnSync('sha256sum', ['-c', SUMS_FILE], { cwd: back }).status).toBe(0);
    // Archive reproductible : mêmes octets à chaque publication.
    const again = join(scratch, 'publication-2');
    expect(await buildAssets(folder('complet-2'), again, opts)).toEqual([]);
    expect(readFileSync(join(again, 'libreoffice.tar')).equals(readFileSync(join(out, 'libreoffice.tar')))).toBe(true);
  });

  it('refus : dossier incomplet, fichier hors liste, sortie non vide, archive trop grosse pour GitHub', async () => {
    const broken = folder('altere');
    writeFileSync(join(broken, 'java', 'src.tar.gz'), 'autre');
    expect(await buildAssets(broken, join(scratch, 'p1'), opts)).toEqual(['java/src.tar.gz : empreinte différente de SHA256SUMS.']);
    const extra = folder('en-trop', `${sha('x')}  java/notes.txt\n`);
    writeFileSync(join(extra, 'java', 'notes.txt'), 'x');
    expect(await buildAssets(extra, join(scratch, 'p2'), opts)).toEqual(['java/notes.txt : fichier hors de la liste épinglée, non publié.']);
    const busy = join(scratch, 'p3');
    mkdirSync(busy);
    writeFileSync(join(busy, 'garde.txt'), 'x');
    expect(await buildAssets(folder('occupe'), busy, opts)).toEqual([`${busy} n'est pas vide : choisissez un dossier neuf.`]);
    expect(readFileSync(join(busy, 'garde.txt'), 'utf8')).toBe('x');
    expect(await buildAssets(folder('gros'), join(scratch, 'p4'), { ...opts, maxBytes: 100 })).toEqual([expect.stringMatching(/^java\.tar : \d+ octets, au-delà/)]);
  });
});

describe('workflow « Sources des logiciels libres »', () => {
  const wf = readFileSync(resolve('.github/workflows/sources-tierces.yml'), 'utf8');
  it('lancé à chaque fusion qui touche la liste épinglée, et à la demande', () => {
    for (const p of ['scripts/prepare-sources-tierces.mjs', 'scripts/sources-tierces-libreoffice.json', 'scripts/prepare-libreoffice.mjs', 'scripts/publier-sources-tierces.mjs', 'resources/LOGICIELS-LIBRES.txt']) expect(wf).toContain(`      - ${p}\n`);
    expect(wf).toMatch(/push:\n {4}branches: \[main\]/);
    expect(wf).toContain('workflow_dispatch:');
  });
  it('droits d’écriture limités au travail de publication ; préversion, jamais « dernière version » ; publication complète non refaite', () => {
    expect(wf).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(wf.match(/contents: write/g)).toHaveLength(1);
    expect(wf).toContain('--latest=false');
    expect(wf).toContain("if: steps.attendu.outputs.etat != 'complete'");
    expect(wf).toContain('persist-credentials: false');
    expect(wf).toContain("if: github.ref == 'refs/heads/main'");
    expect(wf).toContain('select(.state == "uploaded")');
    expect(wf).toContain('gh release edit "$TAG" --draft=false --prerelease --latest=false');
    // Réglage fait à chaque passage, hors de la condition « publication incomplète ».
    expect(wf).toMatch(/- name: Réglage et contrôle de la publication\n {8}env:/);
  });
  it('OPS-R05 : jeton d’écriture donné aux seules étapes qui parlent à GitHub, jamais au téléchargement des sources', () => {
    const steps = wf.split(/\n(?= {6}- )/);
    const withToken = steps.filter((s) => s.includes('GH_TOKEN')).map((s) => /- (?:name: )?(.*)/.exec(s)?.[1]);
    expect(withToken).toEqual(['Publication attendue', 'Publier', 'Réglage et contrôle de la publication']);
    const job = wf.slice(wf.indexOf('  publier:'), wf.indexOf('    steps:'));
    expect(job).not.toContain('GH_TOKEN');
    expect(steps.find((s) => s.includes('Télécharger et contrôler les sources épinglées'))).not.toContain('GH_TOKEN');
  });
  it('mêmes révisions d’actions que les vérifications', () => {
    const verif = readFileSync(resolve('.github/workflows/verifications.yml'), 'utf8');
    for (const m of wf.matchAll(/uses: (\S+@[0-9a-f]{40})/g)) expect(verif).toContain(m[1]);
  });
});
