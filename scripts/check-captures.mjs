// Contrôle des images du guide : toutes celles que citent les chapitres, et toutes celles du dossier.
// Il vérifie ce qui se contrôle sans les ouvrir ; la relecture à l'œil reste à faire (docs/guide/CAPTURES_A_RELIRE.md).
// Usage : node scripts/check-captures.mjs   (chemins relatifs au script, jamais au dossier courant)
// Pour chaque image : existence ; signature valide (PNG, JPEG ou WebP) et extension cohérente ; dimensions non nulles
// lues dans l'en-tête ; taille raisonnable (avertit sous 5 Kio, échoue sous 1 Kio) ; citée par un .md de docs/guide ;
// pas de doublon d'octets (même SHA-256 : suspect, avertit). Sortie : une ligne par image en défaut, puis un résumé ;
// code de sortie non nul au premier FAIL. Zéro dépendance.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const guide = join(racine, 'docs', 'guide');
const images = join(guide, 'images');

const KIO = 1024;
const SEUIL_WARN = 5 * KIO; // sous 5 Kio : une capture d'écran de l'application est invraisemblable
const SEUIL_FAIL = 1 * KIO; // sous 1 Kio : fichier presque vide, illisible en pratique

// Le mode d'emploi donne des noms d'exemple : seuls les chapitres prouvent qu'une image sert.
const EXCLU_CITATION = new Set(['CAPTURES_A_RELIRE.md']);

// Les lignes lues sont normalisées (extraction Windows en CRLF), comme dans verifier-guide.mjs.
const lire = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/** Signature et dimensions d'un tampon d'image ; `null` si le format n'est pas reconnu. */
function lireImage(tampon) {
  if (tampon.length >= 24 && tampon.readUInt32BE(0) === 0x89504e47 && tampon.readUInt32BE(4) === 0x0d0a1a0a) {
    if (tampon.toString('latin1', 12, 16) !== 'IHDR') return null;
    return { format: 'png', largeur: tampon.readUInt32BE(16), hauteur: tampon.readUInt32BE(20) };
  }
  if (tampon.length >= 4 && tampon[0] === 0xff && tampon[1] === 0xd8) return lireJpeg(tampon);
  if (tampon.length >= 20 && tampon.toString('latin1', 0, 4) === 'RIFF' && tampon.toString('latin1', 8, 12) === 'WEBP') {
    return lireWebp(tampon);
  }
  return null;
}

/** JPEG : marche des segments jusqu'au premier SOF (C0–C3, C5–C7, C9–CB, CD–CF) ; dimensions en gros-boutiste. */
function lireJpeg(tampon) {
  let p = 2;
  while (p + 9 <= tampon.length) {
    if (tampon[p] !== 0xff) return null;
    const marqueur = tampon[p + 1];
    if (marqueur === 0xd8 || marqueur === 0x01 || (marqueur >= 0xd0 && marqueur <= 0xd7)) {
      p += 2;
      continue;
    }
    const longueur = tampon.readUInt16BE(p + 2);
    if (longueur < 2 || p + 2 + longueur > tampon.length) return null;
    if ((marqueur >= 0xc0 && marqueur <= 0xcf) && marqueur !== 0xc4 && marqueur !== 0xc8 && marqueur !== 0xcc) {
      return { format: 'jpeg', hauteur: tampon.readUInt16BE(p + 5), largeur: tampon.readUInt16BE(p + 7) };
    }
    p += 2 + longueur;
  }
  return null;
}

/** WebP : premier bloc VP8X (canevas), VP8 (lossy) ou VP8L (sans perte) ; chunks calés sur des adresses paires. */
function lireWebp(tampon) {
  let p = 12;
  while (p + 8 <= tampon.length) {
    const bloc = tampon.toString('latin1', p, p + 4);
    const taille = tampon.readUInt32LE(p + 4);
    const d = p + 8;
    if (bloc === 'VP8X' && d + 10 <= tampon.length) {
      return { format: 'webp', largeur: 1 + tampon.readUIntLE(d + 4, 3), hauteur: 1 + tampon.readUIntLE(d + 7, 3) };
    }
    if (bloc === 'VP8 ' && d + 10 <= tampon.length && tampon[d + 3] === 0x9d && tampon[d + 4] === 0x01 && tampon[d + 5] === 0x2a) {
      return { format: 'webp', largeur: tampon.readUInt16LE(d + 6) & 0x3fff, hauteur: tampon.readUInt16LE(d + 8) & 0x3fff };
    }
    if (bloc === 'VP8L' && d + 5 <= tampon.length && tampon[d] === 0x2f) {
      const bits = tampon.readUInt32LE(d + 1);
      return { format: 'webp', largeur: (bits & 0x3fff) + 1, hauteur: ((bits >> 14) & 0x3fff) + 1 };
    }
    p = d + taille + (taille % 2);
  }
  return null;
}

const resultats = [];
const empreintes = new Map(); // sha-256 -> premier nom rencontré (détection des doublons d'octets)

const citees = new Set();
for (const nom of existsSync(guide) ? readdirSync(guide).filter((f) => f.endsWith('.md')) : []) {
  if (EXCLU_CITATION.has(nom)) continue;
  const texte = lire(join(guide, nom));
  for (const [, capture] of texte.matchAll(/images\/([\w.-]+\.(?:webp|png|jpe?g))/g)) citees.add(capture);
}
const presentes = existsSync(images) ? readdirSync(images).filter((f) => /\.(?:webp|png|jpe?g)$/.test(f)) : [];
const CAPTURES = [...new Set([...citees, ...presentes])].sort();

for (const nom of CAPTURES) {
  const chemin = join(images, nom);
  const motifs = { warn: [], fail: [] };
  if (!existsSync(chemin)) {
    resultats.push({ nom, verdict: 'FAIL', motifs: ['fichier absent de docs/guide/images'] });
    continue;
  }
  const taille = statSync(chemin).size;
  if (taille < SEUIL_FAIL) motifs.fail.push(`${taille} octets, sous 1 Kio : fichier presque vide`);
  else if (taille < SEUIL_WARN) motifs.warn.push(`${(taille / KIO).toFixed(1)} Kio, sous 5 Kio : à contrôler à l'œil`);

  const tampon = readFileSync(chemin);
  const image = lireImage(tampon);
  if (!image) motifs.fail.push('signature inconnue : ni PNG, ni JPEG, ni WebP (magic bytes)');
  else {
    const attendu = nom.endsWith('.png') ? 'png' : nom.endsWith('.webp') ? 'webp' : 'jpeg';
    if (image.format !== attendu) motifs.fail.push(`contenu ${image.format} dans un fichier .${attendu}`);
    if (image.largeur === 0 || image.hauteur === 0) motifs.fail.push(`dimensions nulles (${image.largeur}×${image.hauteur})`);
  }

  if (!citees.has(nom)) motifs.fail.push('jamais citée par son nom dans un .md de docs/guide');

  const sha = createHash('sha256').update(tampon).digest('hex');
  if (empreintes.has(sha)) motifs.warn.push(`octets identiques à ${empreintes.get(sha)} : doublon suspect`);
  else empreintes.set(sha, nom);

  const verdict = motifs.fail.length ? 'FAIL' : motifs.warn.length ? 'WARN' : 'PASS';
  const detail = [...motifs.fail, ...motifs.warn];
  resultats.push({
    nom,
    verdict,
    motifs: detail.length ? detail : [`${image?.format ?? '?'} ${image?.largeur ?? '?'}×${image?.hauteur ?? '?'}, ${(taille / KIO).toFixed(1)} Kio, citée`],
  });
}

for (const r of resultats) if (r.verdict !== 'PASS') console.log(`${r.verdict} ${r.nom} : ${r.motifs.join(' ; ')}`);

const comptes = { PASS: 0, WARN: 0, FAIL: 0 };
for (const r of resultats) comptes[r.verdict]++;
console.log(`${resultats.length} images du guide contrôlées (${comptes.PASS} PASS, ${comptes.WARN} WARN, ${comptes.FAIL} FAIL).`);
process.exit(comptes.FAIL || resultats.length === 0 ? 1 : 0);
