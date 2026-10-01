// Réduit les captures du guide (chantier S) : lit les captures produites par les e2e (shot(), test-results/screens),
// les redimensionne et les recompresse en WebP dans docs/guide/images, pour celles que le guide cite.
// Usage : npm run verify (ou npm run test:e2e) puis node docs/guide/reduire-captures.mjs [largeur] [qualité]
// Aucune dépendance nouvelle : Chromium de Playwright (dépendance de développement du dépôt), rendu par un canvas.
// Si le navigateur de Playwright n'est pas celui attendu, indiquer son chemin : CHROMIUM=/chemin/chrome node …
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, statSync, existsSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const guide = dirname(fileURLToPath(import.meta.url));
const ecrans = resolve(guide, '..', '..', 'test-results', 'screens');
const images = join(guide, 'images');
const largeur = Number(process.argv[2] ?? 960);
const qualite = Number(process.argv[3] ?? 0.6);

const citees = new Set();
for (const nom of readdirSync(guide).filter((f) => f.endsWith('.md'))) {
  for (const m of readFileSync(join(guide, nom), 'utf8').matchAll(/\(images\/([a-z0-9-]+)\.(?:png|webp)\)/g)) citees.add(m[1]);
}

// Toutes les sources doivent exister avant de toucher au dossier des images (MC11-S-4).
const manquantes = [...citees].filter((nom) => !existsSync(join(ecrans, `${nom}.png`)));
if (manquantes.length) {
  console.error(`Captures absentes de test-results/screens (lancer npm run verify) : ${manquantes.join(', ')}`);
  process.exit(1);
}

const navigateur = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await navigateur.newPage();
// Écriture dans un dossier temporaire, puis remplacement du dossier des images seulement si tout a réussi.
const provisoire = `${images}.nouveau`;
rmSync(provisoire, { recursive: true, force: true });
mkdirSync(provisoire, { recursive: true });
let total = 0;
for (const nom of [...citees].sort()) {
  const source = `data:image/png;base64,${readFileSync(join(ecrans, `${nom}.png`)).toString('base64')}`;
  const sortie = await page.evaluate(async ({ source, largeur, qualite }) => {
    const img = new Image();
    img.src = source;
    await img.decode();
    const echelle = Math.min(1, largeur / img.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * echelle);
    canvas.height = Math.round(img.naturalHeight * echelle);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', qualite);
  }, { source, largeur, qualite });
  const fichier = join(provisoire, `${nom}.webp`);
  writeFileSync(fichier, Buffer.from(sortie.split(',')[1], 'base64'));
  total += statSync(fichier).size;
}
await navigateur.close();
rmSync(images, { recursive: true, force: true });
renameSync(provisoire, images);
console.log(`${citees.size} captures, largeur ${largeur} px, qualité ${qualite} : ${(total / 1024 / 1024).toFixed(2)} Mio`);
