// Publication en ligne des sources des logiciels libres livrés (D-382, suite de D-361 ; demande du propriétaire du
// 2026-12-17 : « fais que le dossier des sources est publié avec l'installateur, tu n'as pas besoin de moi »).
//
// Le dossier `sources-tierces/` (≈ 1,6 Go, scripts/prepare-sources-tierces.mjs) n'entre pas dans l'installateur : il le
// doublerait, et NSIS refuse un installateur de plus de 2 Go. Il est publié une fois pour toutes, à une adresse fixe
// que l'avis livré `resources/LOGICIELS-LIBRES.txt` donne : une « Release » GitHub du dépôt public de Project OS, nommée
// d'après l'empreinte de la liste épinglée (`sources-tierces-<clé>`). Tant que les composants livrés ne changent pas, la
// clé, l'adresse et l'avis ne changent pas ; une montée (Electron, LibreOffice, Java…) donne une nouvelle clé, une
// nouvelle publication, et l'essai d361-sources-tierces exige que l'avis donne la nouvelle adresse. Les publications
// précédentes restent en ligne (offre valable trois ans pour les versions déjà remises).
//
// Le workflow `.github/workflows/sources-tierces.yml` publie automatiquement à chaque fusion dans main qui touche ces
// listes : rien à faire sur le poste du propriétaire.
//
// Usage :
//   node scripts/publier-sources-tierces.mjs etiquette                         nom de la publication (sources-tierces-<clé>)
//   node scripts/publier-sources-tierces.mjs noms                              fichiers attendus dans la publication, un par ligne
//   node scripts/publier-sources-tierces.mjs notes                             texte de présentation de la publication
//   node scripts/publier-sources-tierces.mjs archives --dir <sources-tierces> --out <dossier neuf>
//        contrôle le dossier préparé puis écrit les fichiers à publier : index, SHA256SUMS et une archive .tar par partie.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDEX_FILE, SOURCES_TIERCES, SUMS_FILE, checkSourcesTierces, index } from './prepare-sources-tierces.mjs';

/** Dépôt public où les sources sont publiées (le dépôt de Project OS). */
export const SOURCES_REPO = 'remisdubois18-droid/project-os-desktop';
/** Plus grand fichier qu'une publication GitHub accepte : 2 Gio (marge gardée). */
export const MAX_ASSET_BYTES = 2 * 1024 ** 3 - 16 * 1024 ** 2;

/**
 * Clé de la liste épinglée : 12 premiers caractères de l'empreinte SHA-256 de l'index et de chaque source exigée
 * (chemin et empreinte). Elle change dès qu'un fichier de sources change, jamais sinon.
 */
export function sourcesKey(sources = SOURCES_TIERCES, text = index()) {
  const pins = sources.map((s) => `${s.path} ${s.sha256 ?? `contenu:${s.contentSha256}`}`).join('\n');
  return createHash('sha256').update(`${text}\n--\n${pins}\n`).digest('hex').slice(0, 12);
}

export const releaseTag = (key = sourcesKey()) => `sources-tierces-${key}`;
export const releaseUrl = (key = sourcesKey()) => `https://github.com/${SOURCES_REPO}/releases/tag/${releaseTag(key)}`;

/** Archive .tar où va un fichier du dossier (chemin relatif `a/b/c`). */
export function archiveOf(path) {
  if (path.startsWith('libreoffice/externes/')) return 'libreoffice-externes.tar';
  const top = path.split('/')[0];
  if (!['java', 'libreoffice', 'electron', 'dictionnaires'].includes(top) || !path.includes('/')) throw new Error(`${path} : partie inconnue du dossier des sources.`);
  return `${top}.tar`;
}

/** Fichiers attendus dans la publication, triés : index, SHA256SUMS, puis une archive par partie. */
export function assetNames(sources = SOURCES_TIERCES) {
  return [INDEX_FILE, SUMS_FILE, ...new Set(sources.map((s) => archiveOf(s.path)))].sort();
}

/** Présentation de la publication (Markdown, en français simple). */
export function releaseNotes(key = sourcesKey()) {
  return [
    'Code source des logiciels libres livrés avec Project OS : runtime Java (Eclipse Temurin), LibreOffice et ses bibliothèques, FFmpeg d’Electron et dictionnaires du correcteur.',
    '',
    `Ces sources correspondent à toutes les versions de Project OS dont l’avis LOGICIELS-LIBRES.txt donne cette adresse (clé ${key}).`,
    '',
    'Pour retrouver le dossier « sources-tierces » : téléchargez tous les fichiers ci-dessous dans un même dossier, puis extrayez-y chaque archive .tar (par exemple `tar -xf java.tar`). SOURCES-TIERCES.txt décrit chaque partie ; SHA256SUMS donne l’empreinte de chaque fichier extrait (`sha256sum -c SHA256SUMS`).',
    '',
    'Publication automatique (workflow « Sources des logiciels libres », décision D-382).',
    '',
  ].join('\n');
}

/**
 * Écrit les fichiers à publier dans `out` (dossier neuf ou vide) depuis un dossier `sources-tierces/` complet.
 * Rend la liste des problèmes (vide : prêt à publier).
 */
export async function buildAssets(dir, out, { sources = SOURCES_TIERCES, expectedIndex = index(), run = spawnSync, maxBytes = MAX_ASSET_BYTES } = {}) {
  const problems = await checkSourcesTierces(dir, { required: sources, expectedIndex });
  if (problems.length > 0) return problems;
  const listed = readFileSync(join(dir, SUMS_FILE), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.slice(66));
  const pinned = new Set(sources.map((s) => s.path));
  const extra = listed.filter((p) => !pinned.has(p));
  if (extra.length > 0) return extra.map((p) => `${p} : fichier hors de la liste épinglée, non publié.`);
  if (existsSync(out) && readdirSync(out).length > 0) return [`${out} n'est pas vide : choisissez un dossier neuf.`];
  mkdirSync(out, { recursive: true });
  copyFileSync(join(dir, INDEX_FILE), join(out, INDEX_FILE));
  copyFileSync(join(dir, SUMS_FILE), join(out, SUMS_FILE));
  // Tous les fichiers listés par SHA256SUMS (les exigés et eux seuls, contrôlé ci-dessus), rangés par archive.
  const groups = new Map();
  for (const s of sources) {
    const name = archiveOf(s.path);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(s.path);
  }
  for (const [name, files] of groups) {
    const list = join(out, `.${name}.liste`);
    writeFileSync(list, `${[...files].sort().join('\n')}\n`);
    // tar GNU : ordre, propriétaires et dates fixés (archive identique d'une publication à l'autre) ; pas de compression,
    // les fichiers le sont déjà.
    const r = run('tar', ['--sort=name', '--owner=0', '--group=0', '--numeric-owner', '--mtime=@0', '--format=gnu', '-cf', join(out, name), '-C', dir, '-T', list], { stdio: 'inherit' });
    rmSync(list, { force: true });
    if (r.status !== 0 || r.error != null) return [`${name} : archive non écrite (tar ${r.error?.message ?? `code ${r.status}`}).`];
    const size = statSync(join(out, name)).size;
    if (size > maxBytes) return [`${name} : ${size} octets, au-delà de ce qu'une publication GitHub accepte ; scindez cette partie (archiveOf).`];
  }
  const written = readdirSync(out).sort();
  const expected = assetNames(sources);
  if (JSON.stringify(written) !== JSON.stringify(expected)) return [`Fichiers écrits (${written.join(', ')}) différents des fichiers attendus (${expected.join(', ')}).`];
  return [];
}

async function main() {
  const [cmd] = process.argv.slice(2);
  const opt = (name) => {
    const i = process.argv.indexOf(name);
    if (i < 0 || !process.argv[i + 1] || process.argv[i + 1].startsWith('--')) throw new Error(`${name} : indiquez un dossier.`);
    return resolve(process.argv[i + 1]);
  };
  if (cmd === 'etiquette') console.log(releaseTag());
  else if (cmd === 'noms') console.log(assetNames().join('\n'));
  else if (cmd === 'notes') process.stdout.write(releaseNotes());
  else if (cmd === 'archives') {
    const problems = await buildAssets(opt('--dir'), opt('--out'));
    if (problems.length > 0) {
      console.error(`Publication refusée :\n- ${problems.join('\n- ')}`);
      process.exit(1);
    }
    console.log(`Fichiers à publier sous ${releaseTag()} : ${assetNames().join(', ')}.`);
  } else {
    console.error('Usage : node scripts/publier-sources-tierces.mjs etiquette | noms | notes | archives --dir <sources-tierces> --out <dossier neuf>');
    process.exit(2);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
