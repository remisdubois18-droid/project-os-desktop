// Recette Windows (D-227, point 3) : contrôle du composant OneNote WebAssembly transmis par la tâche Ubuntu, avant tout
// essai (et, sur la tâche Ubuntu, avant de le transmettre). Bibliothèque sans effet à l'import, sans dépendance (modules de
// Node seulement : la tâche Ubuntu ne fait pas « npm ci ») ; la ligne de commande est scripts/windows/verifier-composant-one.mjs.
// Refuse (exception Refus, message borné) si : le dossier n'est pas un dossier ordinaire ; manifest.json n'a pas l'empreinte
// épinglée ; la cible n'est pas win32-x64 / wasm32-unknown-unknown ; l'inventaire réel diffère du manifeste (fichier
// manquant ou en trop, lien, objet non ordinaire) ; un fichier n'a pas la taille ou l'empreinte déclarées ; le module n'a
// pas l'empreinte épinglée. Ne remplace pas les contrôles du produit (src/backend/modules/documents/one.ts), que les
// essais exercent ensuite : il refuse seulement plus tôt, avec une cause lisible, un composant qui n'est pas celui attendu.
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const MODULE = 'project-os-one.wasm';
const MAX_FICHIERS = 2_000;
const MAX_MANIFESTE = 1024 * 1024;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

export class Refus extends Error {}
const refus = (message) => { throw new Refus(message); };

function ordinaire(chemin, max) {
  const st = lstatSync(chemin);
  if (!st.isFile() || st.isSymbolicLink()) refus(`objet non ordinaire : ${chemin}`);
  if (st.size > max) refus(`fichier trop volumineux : ${chemin}`);
  const octets = readFileSync(chemin);
  if (octets.length !== st.size) refus(`fichier instable : ${chemin}`);
  return octets;
}

function inventaire(racine, prefixe = '', budget = { n: 0 }) {
  const st = lstatSync(join(racine, prefixe));
  if (!st.isDirectory() || st.isSymbolicLink()) refus(`dossier non ordinaire : ${prefixe || '.'}`);
  const resultat = [];
  for (const entree of readdirSync(join(racine, prefixe), { withFileTypes: true })) {
    if (++budget.n > MAX_FICHIERS) refus('inventaire trop grand');
    const relatif = prefixe ? `${prefixe}/${entree.name}` : entree.name;
    if (entree.isSymbolicLink()) refus(`lien refusé : ${relatif}`);
    else if (entree.isDirectory()) resultat.push(...inventaire(racine, relatif, budget));
    else if (entree.isFile()) resultat.push(relatif);
    else refus(`objet non ordinaire : ${relatif}`);
  }
  return resultat;
}

export function verifierComposantOne(dossier, manifesteAttendu, moduleAttendu) {
  for (const valeur of [manifesteAttendu, moduleAttendu]) {
    if (!/^[0-9a-f]{64}$/.test(valeur ?? '')) refus('empreinte attendue invalide (64 caractères hexadécimaux minuscules)');
  }
  const racine = resolve(dossier);
  const reel = inventaire(racine).sort();
  const octetsManifeste = ordinaire(join(racine, 'manifest.json'), MAX_MANIFESTE);
  const empreinteManifeste = sha(octetsManifeste);
  if (empreinteManifeste !== manifesteAttendu) refus(`manifest.json : empreinte ${empreinteManifeste}, attendue ${manifesteAttendu}`);
  const manifeste = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(octetsManifeste));
  const cible = manifeste?.target ?? {};
  if (manifeste?.schema !== 'project-os-one-component/1' || cible.platform !== 'win32' || cible.arch !== 'x64' ||
      cible.triple !== 'wasm32-unknown-unknown' || cible.qualified !== true || !Array.isArray(manifeste.files)) {
    refus('manifeste : schéma ou cible inattendus');
  }
  const declares = ['manifest.json', ...manifeste.files.map((f) => f?.path)].sort();
  if (JSON.stringify(reel) !== JSON.stringify(declares)) {
    const manquants = declares.filter((p) => !reel.includes(p)), enTrop = reel.filter((p) => !declares.includes(p));
    refus(`inventaire différent du manifeste (${manquants.length} manquant(s), ${enTrop.length} en trop)${manquants.length || enTrop.length ? ` : ${[...manquants, ...enTrop].slice(0, 5).join(', ')}` : ''}`);
  }
  let empreinteModule = null;
  for (const fichier of manifeste.files) {
    if (typeof fichier.path !== 'string' || fichier.path.split('/').some((x) => x === '' || x === '.' || x === '..')) refus('chemin de fichier invalide dans le manifeste');
    if (!Number.isSafeInteger(fichier.bytes) || fichier.bytes < 0 || !/^[0-9a-f]{64}$/.test(fichier.sha256 ?? '')) refus(`entrée invalide : ${fichier.path}`);
    const octets = ordinaire(join(racine, fichier.path), fichier.bytes);
    if (octets.length !== fichier.bytes || sha(octets) !== fichier.sha256) refus(`taille ou empreinte différente : ${fichier.path}`);
    if (fichier.role === 'binary') {
      if (fichier.path !== MODULE || empreinteModule !== null) refus('module inattendu dans le manifeste');
      empreinteModule = fichier.sha256;
    }
  }
  if (empreinteModule === null) refus('module absent du manifeste');
  if (empreinteModule !== moduleAttendu) refus(`${MODULE} : empreinte ${empreinteModule}, attendue ${moduleAttendu}`);
  return { manifestSha256: empreinteManifeste, wasmSha256: empreinteModule, files: manifeste.files.length };
}
