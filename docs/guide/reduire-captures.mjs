// Réduit les captures du guide (chantier S) : lit les captures produites par les e2e (shot(), test-results/screens),
// les redimensionne et les recompresse en WebP dans docs/guide/images, pour celles que le guide cite.
// Usage : lancé par `node scripts/guide-captures.mjs`, ou seul : node docs/guide/reduire-captures.mjs [largeur] [qualité]
//         [--seulement <image,image>] (celles-là seulement ; les autres images du guide ne bougent pas)
// Aucune dépendance nouvelle : Chromium de Playwright (dépendance de développement du dépôt), rendu par un canvas.
// Si le navigateur de Playwright n'est pas celui attendu, indiquer son chemin : CHROMIUM=/chemin/chrome node …
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, statSync, existsSync, renameSync, cpSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { imagesCitees } from '../../scripts/guide-captures.mjs';

const guide = dirname(fileURLToPath(import.meta.url));
const ecrans = resolve(guide, '..', '..', 'test-results', 'screens');
const images = join(guide, 'images');
const largeur = Number(process.argv[2] ?? 960);
const qualite = Number(process.argv[3] ?? 0.6);

const choix = process.argv.includes('--seulement') ? process.argv[process.argv.indexOf('--seulement') + 1].split(',') : null;
const citees = imagesCitees();
const aReduire = choix ?? citees;

// Toutes les sources doivent exister avant de toucher au dossier des images (MC11-S-4).
const manquantes = aReduire.filter((nom) => !existsSync(join(ecrans, `${nom}.png`)));
if (manquantes.length) {
  console.error(`Captures absentes de test-results/screens (lancer node scripts/guide-captures.mjs) : ${manquantes.join(', ')}`);
  process.exit(1);
}

const navigateur = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await navigateur.newPage();
// Écriture dans un dossier temporaire, puis remplacement du dossier des images seulement si tout a réussi.
const provisoire = `${images}.nouveau`;
rmSync(provisoire, { recursive: true, force: true });
mkdirSync(provisoire, { recursive: true });
if (choix !== null) for (const nom of citees) if (existsSync(join(images, `${nom}.webp`))) cpSync(join(images, `${nom}.webp`), join(provisoire, `${nom}.webp`));
for (const nom of aReduire) {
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
  writeFileSync(join(provisoire, `${nom}.webp`), Buffer.from(sortie.split(',')[1], 'base64'));
}
await navigateur.close();
rmSync(images, { recursive: true, force: true });
renameSync(provisoire, images);
const total = readdirSync(images).reduce((t, f) => t + statSync(join(images, f)).size, 0);
console.log(`${aReduire.length} captures, largeur ${largeur} px, qualité ${qualite} : ${(total / 1024 / 1024).toFixed(2)} Mio en tout`);
