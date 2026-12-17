// Contrôle des cinq captures du guide régénérées au lot R-48 (MC112, commit `4fa04c64`, branche
// `devin/s-captures-r48`) — chantier G. Elles attendent la relecture visuelle humaine consignée dans
// `docs/guide/CAPTURES_A_RELIRE.md` ; ce script vérifie tout ce qui est contrôlable sans les ouvrir.
// Usage : node scripts/check-captures.mjs   (depuis la racine du dépôt, ou d'un worktree : chemins
// relatifs au script, jamais au dossier courant)
// Pour chaque capture : existence ; signature d'image valide (PNG, JPEG ou WebP — magic bytes ;
// extension cohérente avec le contenu) ; dimensions non nulles lues dans l'en-tête (IHDR, SOF,
// VP8X/VP8/VP8L) ; taille raisonnable (avertit sous 5 Kio, échoue sous 1 Kio) ; citée par son nom
// dans au moins un .md de docs/guide ; pas de doublon d'octets entre deux captures (même SHA-256 :
// suspect, avertit). Sortie : une ligne PASS/WARN/FAIL par capture, puis un résumé ; code de sortie
// non nul si au moins un FAIL. Zéro dépendance.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const guide = join(racine, 'docs', 'guide');
const images = join(guide, 'images');

// Les fichiers régénérés par `4fa04c64` encore cités par le guide (les autres captures du guide n'ont pas été
// reprises). Le lot en comptait dix ; les cinq captures du travail en équipe (access-03, access-05, hosting-01,
// hosting-02, team-setup-04) sont sorties du guide avec l'ancien chapitre 13, rangé dans docs/guide/archive/ (D-313).
const CAPTURES = [
  'h01-correspondances.webp',
  'h02-apercu.webp',
  'h03-compte-rendu.webp',
  'h07-documents.webp',
  'h09-decisions.webp',
];

const KIO = 1024;
const SEUIL_WARN = 5 * KIO; // sous 5 Kio : une capture d'écran de l'application est invraisemblable
const SEUIL_FAIL = 1 * KIO; // sous 1 Kio : fichier presque vide, illisible en pratique

// `CAPTURES_A_RELIRE.md` cite les cinq noms par construction : il ne peut pas servir de preuve de
// citation par le guide (ce serait une tautologie). Seuls les chapitres et les autres .md comptent.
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
  for (const capture of CAPTURES) if (texte.includes(capture)) citees.add(capture);
}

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

for (const r of resultats) console.log(`${r.verdict} ${r.nom} : ${r.motifs.join(' ; ')}`);

const comptes = { PASS: 0, WARN: 0, FAIL: 0 };
for (const r of resultats) comptes[r.verdict]++;
const total = existsSync(images) ? readdirSync(images).length : 0;
console.log(
  `\n${resultats.length} captures du lot R-48 contrôlées (${comptes.PASS} PASS, ${comptes.WARN} WARN, ${comptes.FAIL} FAIL) ; ` +
    `${total} fichier(s) au total dans docs/guide/images.`,
);
if (resultats.length !== 5) console.log(`Attention : ${resultats.length} captures attendues dans la liste, cinq sont encore citées par le guide.`);
process.exit(comptes.FAIL ? 1 : 0);
