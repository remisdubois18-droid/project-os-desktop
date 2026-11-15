// Recette Windows (D-227, point 3) : ligne de commande du contrôle du composant OneNote WebAssembly (bibliothèque :
// scripts/windows/composant-one.mjs). Aucune garde « module principal » : ce fichier n'est jamais importé, il contrôle
// toujours, quel que soit le chemin par lequel il est lancé (lien, jonction, chemin absolu).
//   node scripts/windows/verifier-composant-one.mjs <dossier> <sha256 de manifest.json> <sha256 de project-os-one.wasm>
// Code 0 et « [composant-one] conforme … » seulement si le composant est celui attendu ; sinon code 1 et cause bornée.
import { Refus, verifierComposantOne } from './composant-one.mjs';

const [dossier, manifeste, module] = process.argv.slice(2);
try {
  if (process.argv.length !== 5) throw new Refus('usage : verifier-composant-one.mjs <dossier> <sha256 manifest.json> <sha256 project-os-one.wasm>');
  console.log(`[composant-one] conforme ${JSON.stringify(verifierComposantOne(dossier, manifeste, module))}`);
} catch (e) {
  console.error(`[composant-one] REFUSÉ : ${e instanceof Refus ? e.message : e?.code === 'ENOENT' ? 'composant absent ou incomplet' : 'composant illisible'}`);
  process.exit(1);
}
