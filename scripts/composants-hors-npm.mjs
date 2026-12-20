// Composants livrés qui ne viennent pas de npm (audit du 18/12/2026, chantier S3 : FAB-06, FIC-02). Ils lisent les
// fichiers reçus (documents Office, plannings .mpp, bases Access, classeurs, carnets OneNote) et restent figés dans
// l'installateur : ni Dependabot (npm et actions GitHub seulement) ni `npm audit` ne les voient, et la mise à jour de
// l'application est éteinte (D-338). Ce module en tient la liste, versions lues dans les scripts qui les préparent.
//
// Deux contrôles :
//   - local (sans réseau ; appelé par scripts/check-audit.mjs, étape « Vulnérabilités connues » des vérifications) :
//     docs/exploitation/COMPOSANTS_HORS_NPM.md doit lister chaque composant, à la version réellement livrée, avec une
//     date « Revu le » et une date « À revoir le » au plus 31 jours après ; une date dépassée fait échouer le contrôle ;
//   - en ligne (`--en-ligne`, revue mensuelle, au moment choisi par la personne) : compare chaque composant à la
//     dernière version publiée par son éditeur. Sortie 1 si une version plus récente existe dans la même série ou si
//     la série livrée n'est plus publiée ; sinon 2 si une source n'a pas pu être lue (rien n'est affirmé pour elle).
//
//   node scripts/composants-hors-npm.mjs [--liste <fichier.md>]
//   NODE_USE_ENV_PROXY=1 node scripts/composants-hors-npm.mjs --en-ligne
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JAVA_RUNTIME_VERSION } from './prepare-java.mjs';
import { LIBREOFFICE } from './prepare-libreoffice.mjs';
import { MPP_LIBRARIES } from './prepare-mpp.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const LISTE = join(root, 'docs', 'exploitation', 'COMPOSANTS_HORS_NPM.md');
/** Écart maximal entre « Revu le » et « À revoir le » : revue au moins mensuelle (FIC-02). */
export const MAX_JOURS_REVUE = 31;

const lire = (rel) => readFileSync(join(root, rel), 'utf8');
function versionDe(rel, motif) {
  const m = motif.exec(lire(rel));
  if (!m) throw new Error(`${rel} : version introuvable (${motif}).`);
  return m[1];
}
function sheetjsVersion() {
  const dossiers = readdirSync(join(root, 'scripts', 'sheetjs', 'vendor')).filter((n) => /^xlsx-\d/.test(n));
  if (dossiers.length !== 1) throw new Error(`scripts/sheetjs/vendor : un seul dossier xlsx-<version> attendu (${dossiers.join(', ') || 'aucun'}).`);
  return JSON.parse(readFileSync(join(root, 'scripts', 'sheetjs', 'vendor', dossiers[0], 'package.json'), 'utf8')).version;
}

/**
 * Composants suivis. `id` : première colonne de la liste ; `version` : celle que livre le code ; `source` : où lire la
 * dernière version publiée (`manuel` : aucune source lisible automatiquement, revue à la main).
 */
export function composants() {
  const maven = MPP_LIBRARIES.map((l) => {
    const parts = l.path.split('/');
    return { id: parts.at(-2), version: parts.at(-1), source: { type: 'maven', chemin: parts.slice(0, -1).join('/') } };
  });
  return [
    { id: 'libreoffice', version: LIBREOFFICE.version, source: { type: 'libreoffice' } },
    { id: 'temurin', version: JAVA_RUNTIME_VERSION, source: { type: 'adoptium', majeure: Number(JAVA_RUNTIME_VERSION.split('.')[0]) } },
    ...maven,
    { id: 'jackcess', version: versionDe('scripts/prepare-access.mjs', /const filename = 'jackcess-([\d.]+)\.jar'/), source: { type: 'maven', chemin: 'com/healthmarketscience/jackcess/jackcess' } },
    { id: 'sheetjs', version: sheetjsVersion(), source: { type: 'manuel' } },
    { id: 'onenote_parser', version: versionDe('scripts/one/Cargo.lock', /name = "onenote_parser"\r?\nversion = "([^"]+)"/), source: { type: 'crates', nom: 'onenote_parser' } },
  ];
}

const cellules = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim().replace(/^`|`$/g, ''));
export const dateValide = (d) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
};
const jours = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
/** Date locale du jour, AAAA-MM-JJ. */
export function aujourdhui(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

/**
 * Écarts entre la liste écrite et le code : composant absent, en double ou inconnu, version différente, dates absentes,
 * illisibles, dépassées ou trop éloignées. Colonnes repérées par leur en-tête (« Composant », « Version livrée »,
 * « Revu le », « À revoir le »).
 */
export function ecartsListe(texte, { suivis = composants(), jour = aujourdhui(), fichier = 'docs/exploitation/COMPOSANTS_HORS_NPM.md' } = {}) {
  // Seul le tableau qui suit l'en-tête est lu (jusqu'à la première ligne qui n'en fait pas partie).
  const toutes = texte.split(/\r?\n/);
  const debut = toutes.findIndex((l) => l.trim().startsWith('|') && /\|\s*Composant\s*\|/.test(l) && /À revoir le/.test(l));
  const fin = debut < 0 ? -1 : toutes.findIndex((l, i) => i > debut && !l.trim().startsWith('|'));
  const lignes = debut < 0 ? [] : toutes.slice(debut, fin < 0 ? undefined : fin);
  const entete = lignes[0];
  if (!entete) return [`${fichier} : tableau des composants introuvable (en-tête « Composant … À revoir le »).`];
  const noms = cellules(entete);
  const col = (n) => noms.findIndex((c) => c === n);
  const [iId, iVersion, iRevu, iRevoir] = ['Composant', 'Version livrée', 'Revu le', 'À revoir le'].map(col);
  if ([iId, iVersion, iRevu, iRevoir].some((i) => i < 0)) return [`${fichier} : colonnes « Composant », « Version livrée », « Revu le » et « À revoir le » attendues.`];
  const ecarts = [];
  const vus = new Map();
  for (const l of lignes) {
    const c = cellules(l);
    if (l === entete || /^:?-{3,}:?$/.test(c[0] ?? '')) continue;
    const id = c[iId];
    const attendu = suivis.find((s) => s.id === id);
    if (!attendu) {
      ecarts.push(`${id} : composant inconnu du code (scripts/composants-hors-npm.mjs) : retirer la ligne ou l'ajouter au suivi.`);
      continue;
    }
    if (vus.has(id)) ecarts.push(`${id} : ligne en double.`);
    vus.set(id, true);
    if (c[iVersion] !== attendu.version) ecarts.push(`${id} : version ${c[iVersion] || '(vide)'} dans la liste, ${attendu.version} livrée : mettre la ligne à jour et revoir le composant.`);
    const revu = c[iRevu] ?? '';
    const revoir = c[iRevoir] ?? '';
    if (!dateValide(revu)) ecarts.push(`${id} : date « Revu le » absente ou illisible (attendu AAAA-MM-JJ).`);
    // Un jour de marge : la CI compte en heure UTC, une revue datée du jour en France peut la devancer.
    else if (jours(jour, revu) > 1) ecarts.push(`${id} : date « Revu le » dans le futur (${revu}).`);
    if (!dateValide(revoir)) ecarts.push(`${id} : date « À revoir le » absente ou illisible (attendu AAAA-MM-JJ).`);
    else if (revoir < jour) ecarts.push(`${id} : date de revue dépassée (${revoir}) : lancer « node scripts/composants-hors-npm.mjs --en-ligne », lire les avis de sécurité, puis monter le composant ou repousser la date.`);
    else if (dateValide(revu) && jours(revu, revoir) > MAX_JOURS_REVUE) ecarts.push(`${id} : « À revoir le » (${revoir}) à plus de ${MAX_JOURS_REVUE} jours de « Revu le » (${revu}) : revue au moins mensuelle.`);
  }
  for (const s of suivis) if (!vus.has(s.id)) ecarts.push(`${s.id} ${s.version} : livré mais absent de ${fichier}.`);
  return ecarts;
}

// --- Comparaison en ligne ---

const nombres = (v) => v.split(/[.+]/).map(Number);
/** Comparaison de versions numériques (« 21.0.13+9 », « 26.8.3.1 », « 5.5.1 ») : négatif, zéro ou positif. */
export function comparer(a, b) {
  const x = nombres(a);
  const y = nombres(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
const plusHaute = (vs) => vs.reduce((m, v) => (m === null || comparer(v, m) > 0 ? v : m), null);

/** Versions stables d'un `maven-metadata.xml` (ni alpha, bêta, M1, RC…). */
export function versionsMaven(xml) {
  return [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1]).filter((v) => /^\d+(\.\d+)*$/.test(v));
}
/** Séries publiées de LibreOffice (« 26.8.4 ») dans la page https://download.documentfoundation.org/libreoffice/stable/. */
export function versionsLibreOffice(html) {
  return [...new Set([...html.matchAll(/href="(\d+\.\d+\.\d+)\/"/g)].map((m) => m[1]))];
}
/** Versions de la réponse de l'API d'Adoptium (`/v3/info/release_versions`). */
export function versionsAdoptium(json) {
  return (json.versions ?? []).map((v) => `${v.major}.${v.minor}.${v.security}+${v.build}`);
}

/**
 * Situation d'un composant face aux versions publiées : `a-jour`, `retard` (version plus récente dans la même série :
 * même majeure ; même majeure.mineure pour LibreOffice), `serie-absente` (des versions sont publiées, mais plus aucune de
 * la série livrée : série retirée de la page des versions maintenues, donc sans doute plus corrigée) ou `inconnu`.
 * `nouvelleSerie` : version d'une série plus récente.
 */
export function situation(c, publiees) {
  const serie = (v) => (c.source.type === 'libreoffice' ? v.split('.').slice(0, 2).join('.') : v.split('.')[0]);
  if (publiees.length === 0) return { etat: 'inconnu' };
  const memeSerie = plusHaute(publiees.filter((v) => serie(v) === serie(c.version)));
  const derniere = plusHaute(publiees);
  const base = c.source.type === 'libreoffice' ? c.version.split('.').slice(0, 3).join('.') : c.version;
  const etat = memeSerie === null ? 'serie-absente' : comparer(memeSerie, base) > 0 ? 'retard' : 'a-jour';
  return { etat, memeSerie, nouvelleSerie: derniere && serie(derniere) !== serie(c.version) && comparer(derniere, base) > 0 ? derniere : null };
}

const ENTETES = { 'user-agent': 'project-os-veille-composants' };
/** Versions publiées d'un composant ; `lireTexte(url)` rend le corps (injecté pour les essais). */
export async function versionsPubliees(c, lireTexte) {
  switch (c.source.type) {
    case 'maven':
      return versionsMaven(await lireTexte(`https://repo1.maven.org/maven2/${c.source.chemin}/maven-metadata.xml`));
    case 'libreoffice':
      return versionsLibreOffice(await lireTexte('https://download.documentfoundation.org/libreoffice/stable/'));
    case 'adoptium':
      return versionsAdoptium(JSON.parse(await lireTexte(`https://api.adoptium.net/v3/info/release_versions?release_type=ga&version=%5B${c.source.majeure}%2C${c.source.majeure + 1}%29&sort_order=DESC&page_size=20`)));
    case 'crates': {
      // Toutes les versions non retirées (une 2.0.x corrigée reste visible après la sortie d'une 3.x).
      const versions = JSON.parse(await lireTexte(`https://crates.io/api/v1/crates/${c.source.nom}/versions`)).versions ?? [];
      return versions.filter((v) => !v.yanked && /^\d+\.\d+\.\d+$/.test(v.num)).map((v) => v.num);
    }
    default:
      return [];
  }
}

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** Lecture HTTPS espacée d'une seconde ; une seule nouvelle tentative après « trop de demandes » (429), 5 s plus tard. */
async function lireTexteHttps(url) {
  for (let essai = 0; ; essai++) {
    await pause(1000);
    const r = await fetch(url, { headers: ENTETES, signal: AbortSignal.timeout(20_000) });
    if (r.ok) return r.text();
    if (r.status !== 429 || essai > 0) throw new Error(`HTTP ${r.status}`);
    await pause(5000);
  }
}

/** Compare chaque composant aux versions publiées ; rend les lignes du rapport et le code de sortie. */
export async function revueEnLigne({ suivis = composants(), lireTexte = lireTexteHttps } = {}) {
  const lignes = [];
  let aRevoir = false;
  let illisible = false;
  for (const c of suivis) {
    if (c.source.type === 'manuel') {
      lignes.push(`${c.id} ${c.version} : aucune source lisible automatiquement, à revoir à la main (voir la liste).`);
      continue;
    }
    try {
      const s = situation(c, await versionsPubliees(c, lireTexte));
      if (s.etat === 'inconnu') throw new Error('aucune version publiée lue');
      if (s.etat !== 'a-jour') aRevoir = true;
      const suite = s.nouvelleSerie ? ` ; série plus récente : ${s.nouvelleSerie}` : '';
      const constat = { retard: `version plus récente dans la même série : ${s.memeSerie}`, 'serie-absente': 'sa série n’est plus publiée (sans doute plus corrigée)', 'a-jour': 'dernière de sa série' }[s.etat];
      lignes.push(`${c.id} ${c.version} : ${constat}${suite}.`);
    } catch (e) {
      illisible = true;
      lignes.push(`${c.id} ${c.version} : non vérifié (${e instanceof Error ? e.message : String(e)}).`);
    }
  }
  // Priorité au composant à revoir (1), puis à la source illisible (2), quel que soit l'ordre de lecture.
  return { lignes, code: aRevoir ? 1 : illisible ? 2 : 0 };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--en-ligne')) {
    const { lignes, code } = await revueEnLigne();
    console.log(`Composants hors npm, comparés aux versions publiées :\n- ${lignes.join('\n- ')}`);
    process.exit(code);
  }
  const iListe = process.argv.indexOf('--liste');
  const ecarts = ecartsListe(readFileSync(iListe > 0 ? process.argv[iListe + 1] : LISTE, 'utf8'));
  if (ecarts.length > 0) {
    console.error(`Composants hors npm : ${ecarts.length} écart(s).\n- ${ecarts.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`Composants hors npm : ${composants().length} composants listés, versions identiques au code, revues à jour.`);
}
