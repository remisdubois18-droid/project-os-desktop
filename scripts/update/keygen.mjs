#!/usr/bin/env node
// Crée la clé de publication des mises à jour (D-338), une seule fois, sur le poste de celui qui publie les versions.
//
//   npm run update:keygen -- [--out <fichier de clé privée>]
//
// La clé PRIVÉE est écrite hors du dépôt (par défaut ~/.project-os-publication/update-signing-key.pem, lisible par le seul
// compte) et ne doit jamais être versionnée, envoyée ni copiée dans une sauvegarde partagée : qui la détient peut faire
// accepter un installateur par tous les postes. La ligne à coller dans src/main/updates/trusted-keys.ts (clé PUBLIQUE) est
// affichée. Refuse d'écraser une clé existante.
import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const out = resolve(outAt >= 0 && args[outAt + 1] ? args[outAt + 1] : resolve(homedir(), '.project-os-publication', 'update-signing-key.pem'));
if (existsSync(out)) {
  console.error(`Une clé existe déjà : ${out}\nRien n'est écrasé. Supprimez-la vous-même seulement si vous voulez vraiment en changer.`);
  process.exit(1);
}
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
mkdirSync(dirname(out), { recursive: true, mode: 0o700 });
writeFileSync(out, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const id = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16);
console.log(`Clé privée écrite : ${out}  (à garder secrète, jamais dans le dépôt)\n`);
console.log('À ajouter dans TRUSTED_UPDATE_KEYS (src/main/updates/trusted-keys.ts) :\n');
console.log(`  {\n    id: '${id}',\n    label: 'Clé de publication créée le ${new Date().toISOString().slice(0, 10)}',\n    publicKeyPem: ${JSON.stringify(pem)},\n  },`);
