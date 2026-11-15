// Recette Windows (D-227, point 3), tâche Ubuntu « composant-one » : installe la chaîne Rust 1.90.0 de Linux x64 (rustc,
// cargo, rust-std) depuis les archives officielles, SANS rustup, chaque archive contrôlée (taille et SHA-256) AVANT toute
// extraction ou exécution. Les empreintes (scripts/windows/chaine-rust-linux-x64.json) ont été relevées le 2026-11-15 dans
// le manifeste du canal channel-rust-1.90.0.toml, lui-même contrôlé par son empreinte épinglée par le dépôt (channelSha256
// de scripts/one/wasm-toolchain.json, recopiée et comparée ici) ; même modèle que scripts/one/qualify-windows.mjs pour
// Windows. Aucune dépendance (modules de Node seulement : la tâche Ubuntu ne fait pas « npm ci »).
//   node scripts/windows/installer-chaine-rust.mjs --prefix <dossier absent ou vide> [--archives <dossier des .tar.gz>]
// `--archives` évite le téléchargement (archives obtenues autrement) ; elles subissent les mêmes contrôles.
// Sortie : <prefix>/bin/rustc et <prefix>/bin/cargo, dont les versions exactes sont contrôlées après l'installation.
// Toute anomalie : code 1, « [chaine-rust] REFUSÉ : … », et rien n'est exécuté de la chaîne.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ici = dirname(fileURLToPath(import.meta.url));
const racine = resolve(ici, '../..');
const sha = (octets) => createHash('sha256').update(octets).digest('hex');
class Refus extends Error {}
const refus = (message) => { throw new Refus(message); };

let travail;
try {
  const args = process.argv.slice(2);
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    if (!['--prefix', '--archives'].includes(args[i]) || !args[i + 1] || args[i] in options) refus('usage : installer-chaine-rust.mjs --prefix <dossier> [--archives <dossier>]');
    options[args[i]] = args[i + 1];
  }
  if (!options['--prefix']) refus('--prefix est exigé');
  const prefixe = resolve(options['--prefix']);
  if (existsSync(prefixe) && readdirSync(prefixe).length !== 0) refus(`${prefixe} n'est pas vide`);

  const epingles = JSON.parse(readFileSync(join(ici, 'chaine-rust-linux-x64.json'), 'utf8'));
  const canalDepot = JSON.parse(readFileSync(join(racine, 'scripts/one/wasm-toolchain.json'), 'utf8'));
  const noms = ['rustc', 'cargo', 'rust-std'];
  if (epingles.schema !== 'project-os-rust-linux-x64/1' || epingles.release !== '1.90.0' || epingles.date !== '2025-09-18' ||
      epingles.triple !== 'x86_64-unknown-linux-gnu' || !Array.isArray(epingles.archives) || epingles.archives.length !== 3) refus('épingles inattendues');
  if (canalDepot.release !== epingles.release || canalDepot.channelSha256 !== epingles.channelSha256) refus('manifeste du canal différent de celui épinglé par scripts/one/wasm-toolchain.json');
  for (const [i, a] of epingles.archives.entries()) {
    const archiveRoot = `${noms[i]}-1.90.0-x86_64-unknown-linux-gnu`;
    if (a.name !== noms[i] || a.archiveRoot !== archiveRoot || a.component !== (a.name === 'rust-std' ? 'rust-std-x86_64-unknown-linux-gnu' : a.name) ||
        a.url !== `https://static.rust-lang.org/dist/2025-09-18/${archiveRoot}.tar.gz` || !/^[0-9a-f]{64}$/.test(a.sha256 ?? '') ||
        !Number.isSafeInteger(a.bytes) || a.bytes <= 0 || a.bytes > 200 * 1024 * 1024) refus(`archive ${i + 1} : identité officielle attendue`);
  }

  if (process.platform !== 'linux' || process.arch !== 'x64') refus('Linux x64 exigé');
  travail = mkdtempSync(join(tmpdir(), 'project-os-chaine-rust-'));
  mkdirSync(prefixe, { recursive: true });
  for (const archive of epingles.archives) {
    let octets;
    if (options['--archives']) octets = readFileSync(join(resolve(options['--archives']), `${archive.archiveRoot}.tar.gz`));
    else {
      for (let essai = 1; ; essai++) {
        try {
          const reponse = await fetch(archive.url, { redirect: 'error', signal: AbortSignal.timeout(600_000) });
          if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
          octets = Buffer.from(await reponse.arrayBuffer());
          break;
        } catch (e) {
          console.error(`[chaine-rust] téléchargement de ${archive.name}, essai ${essai} en échec : ${e?.message ?? e}`);
          if (essai === 3) refus(`téléchargement impossible : ${archive.url}`);
          await new Promise((fin) => setTimeout(fin, 10_000 * essai));
        }
      }
    }
    // Contrôle AVANT toute extraction : une archive d'une autre taille ou d'une autre empreinte n'est jamais ouverte.
    if (octets.length !== archive.bytes || sha(octets) !== archive.sha256) refus(`${archive.archiveRoot}.tar.gz : taille ou SHA-256 différents de l'épingle`);
    const fichier = join(travail, `${archive.name}.tar.gz`);
    writeFileSync(fichier, octets);
    const extraction = spawnSync('tar', ['-xzf', fichier, '-C', travail, '--no-same-owner'], { encoding: 'utf8' });
    if (extraction.status !== 0) refus(`extraction de ${archive.name} en échec`);
    const composant = join(travail, archive.archiveRoot, archive.component);
    if (!existsSync(composant)) refus(`${archive.name} : disposition différente de l'épingle`);
    // Équivalent de install.sh : contenu du composant recopié dans le préfixe (sauf sa liste manifest.in).
    for (const nom of readdirSync(composant)) if (nom !== 'manifest.in') cpSync(join(composant, nom), join(prefixe, nom), { recursive: true });
    rmSync(join(travail, archive.archiveRoot), { recursive: true, force: true });
    rmSync(fichier, { force: true });
    console.log(`[chaine-rust] ${archive.archiveRoot}.tar.gz : ${archive.bytes} octets, sha256 ${archive.sha256} (épinglé)`);
  }
  // Chaîne vérifiée : seulement maintenant exécutée, versions exactes exigées.
  for (const [outil, attendu] of [['rustc', epingles.rustc], ['cargo', epingles.cargo]]) {
    const r = spawnSync(join(prefixe, 'bin', outil), ['--version'], { encoding: 'utf8', timeout: 60_000 });
    if (r.status !== 0 || r.stdout.trim() !== attendu) refus(`${outil} --version : « ${r.stdout?.trim() ?? ''} », attendu « ${attendu} »`);
  }
  console.log(`[chaine-rust] conforme ${JSON.stringify({ prefix: prefixe, rustc: epingles.rustc, cargo: epingles.cargo })}`);
} catch (e) {
  console.error(`[chaine-rust] REFUSÉ : ${e instanceof Refus ? e.message : e?.code === 'ENOENT' ? 'fichier absent' : 'erreur inattendue'}`);
  process.exitCode = 1;
} finally {
  if (travail) rmSync(travail, { recursive: true, force: true });
}
