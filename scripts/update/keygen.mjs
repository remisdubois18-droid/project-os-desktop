#!/usr/bin/env node
// Crée une clé de publication des mises à jour (D-338), sur le poste de celui qui publie les versions.
//
//   npm run update:keygen -- [--out <fichier de clé privée>] [--role principale|secours] [--expires AAAA-MM-JJ]
//
// Audit du 21/12/2026 (EFC-12) : la clé PRIVÉE est toujours écrite **chiffrée** par une phrase de passe (PKCS#8 chiffré,
// AES-256-CBC, dérivation PBKDF2 faite par Node), demandée deux fois au clavier sans être affichée. Pour un enchaînement
// sans clavier (essais), la variable PROJECT_OS_UPDATE_KEY_PASSPHRASE la donne. Jamais de phrase de passe en argument (elle
// resterait dans l'historique de l'invite de commandes).
//
// Deux clés dès le départ (procédure : docs/exploitation/MISES_A_JOUR.md) : la clé « principale » signe les versions ; la
// clé « secours » est créée le même jour, copiée hors ligne (clé USB rangée à part, coffre) puis effacée du poste : elle ne
// sert qu'à publier la version qui retire une clé perdue ou volée. Chaque clé a une date de fin (`--expires`, par défaut
// trois ans) : après elle, les postes refusent ses avis ; une nouvelle clé doit être ajoutée avant.
//
// Fichier par défaut : ~/.project-os-publication/update-signing-key.pem (principale) ou update-signing-key-secours.pem,
// lisible par le seul compte, jamais versionné, envoyé ni copié dans une sauvegarde partagée. La ligne à coller dans
// src/main/updates/trusted-keys.ts (clé PUBLIQUE) est affichée. Refuse d'écraser une clé existante.
import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';

/** Longueur minimale de la phrase de passe : celle du mot de passe d'un espace (12), relevée à 16 pour une clé qui signe pour tous les postes. */
export const PASSPHRASE_MIN = 16;
const ROLES = ['principale', 'secours'];

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

const role = opt('--role') ?? 'principale';
if (!ROLES.includes(role)) fail(`Rôle « ${role} » refusé : principale ou secours.`);
const defaultName = role === 'secours' ? 'update-signing-key-secours.pem' : 'update-signing-key.pem';
const out = resolve(opt('--out') ?? resolve(homedir(), '.project-os-publication', defaultName));

/** Date AAAA-MM-JJ qui existe au calendrier (le 30 février est refusé), à l'heure locale ; `null` sinon. Même règle que les postes. */
function calendarDay(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const d = new Date(year, month, day);
  return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day ? d : null;
}
const pad = (n) => String(n).padStart(2, '0');

const today = new Date();
// Par défaut, trois ans ; le 29 février devient le 28 (jour qui existe l'année de fin).
const defaultEnd = new Date(today.getFullYear() + 3, today.getMonth(), today.getDate());
if (defaultEnd.getDate() !== today.getDate()) defaultEnd.setDate(0);
const expires = opt('--expires') ?? `${defaultEnd.getFullYear()}-${pad(defaultEnd.getMonth() + 1)}-${pad(defaultEnd.getDate())}`;
const lastDay = calendarDay(expires);
if (!lastDay) fail('Date de fin refusée : AAAA-MM-JJ, un jour qui existe au calendrier.');
if (new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + 1).getTime() <= today.getTime()) fail('La date de fin doit être dans le futur.');
if (lastDay.getTime() - today.getTime() > 10 * 366 * 86_400_000) fail('Date de fin refusée : dix ans au plus.');

if (existsSync(out)) {
  fail(`Une clé existe déjà : ${out}\nRien n'est écrasé. Supprimez-la vous-même seulement si vous voulez vraiment en changer.`);
}

/** Saisie au clavier sans écho (le terminal n'affiche rien). */
async function askHidden(prompt) {
  const { stdin, stderr } = process;
  if (!stdin.isTTY) fail('Aucun clavier : donnez la phrase de passe par la variable PROJECT_OS_UPDATE_KEY_PASSPHRASE.');
  stderr.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return await new Promise((done) => {
    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stderr.write('\n');
          done(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          stderr.write('\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

let passphrase = process.env.PROJECT_OS_UPDATE_KEY_PASSPHRASE;
if (passphrase === undefined) {
  console.error(`Phrase de passe de la clé ${role} (${PASSPHRASE_MIN} caractères au moins ; une phrase de cinq mots convient bien).`);
  console.error('Sans elle la clé est inutilisable : notez-la en lieu sûr, à part de la clé.');
  passphrase = await askHidden('Phrase de passe : ');
  const again = await askHidden('Confirmez la phrase de passe : ');
  if (again !== passphrase) fail('Les deux saisies ne sont pas identiques : rien n’a été écrit.');
}
if (passphrase.length < PASSPHRASE_MIN) fail(`Phrase de passe trop courte : ${PASSPHRASE_MIN} caractères au moins. Rien n’a été écrit.`);

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
mkdirSync(dirname(out), { recursive: true, mode: 0o700 });
writeFileSync(out, privateKey.export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase }), { mode: 0o600, flag: 'wx' });
const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const id = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16);
const created = today.toISOString().slice(0, 10);
console.log(`Clé privée ${role} écrite, chiffrée par la phrase de passe : ${out}  (à garder secrète, jamais dans le dépôt)\n`);
if (role === 'secours') {
  console.log('Clé de secours : copiez ce fichier hors ligne (clé USB rangée à part, coffre), vérifiez la copie, puis effacez-le de ce poste.\n');
}
console.log('À ajouter dans TRUSTED_UPDATE_KEYS (src/main/updates/trusted-keys.ts) :\n');
console.log(
  `  {\n    id: '${id}',\n    role: '${role}',\n    label: 'Clé de publication ${role} créée le ${created}',\n    expiresAt: '${expires}',\n    publicKeyPem: ${JSON.stringify(pem)},\n  },`,
);
