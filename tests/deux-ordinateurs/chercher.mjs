/** Cherche des mots, en clair, dans les noms et le contenu de tous les fichiers d'un dossier. Entrée : une liste JSON de mots. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const racine = process.argv[2];
const mots = JSON.parse(readFileSync(0, 'utf8'));
const fichiers = readdirSync(racine, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
let octets = 0;
const trouves = new Set();
for (const f of fichiers) {
  const contenu = readFileSync(f);
  octets += contenu.length;
  for (const m of mots) if (f.includes(m) || contenu.includes(Buffer.from(m, 'utf8')) || contenu.includes(Buffer.from(m, 'utf16le'))) trouves.add(m);
}
console.log(JSON.stringify({ fichiers: fichiers.length, octets, trouves: [...trouves] }));
