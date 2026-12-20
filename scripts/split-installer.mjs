// Découpe l'installateur Windows en morceaux de moins de 30 Mo (limite de transfert de fichiers vers
// l'utilisateur) et produit un script de réassemblage Windows qui vérifie l'empreinte SHA-256.
// Usage : node scripts/split-installer.mjs [release/Project-OS-Setup-<version>.exe]  (après npm run dist:win)
//         → release/parts/ ; sans argument : l'installateur de la version de package.json, jamais celui d'une autre
//         version resté dans release/ (une construction échouée n'en laisse aucun : PKG-1).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { SOURCES_REPO } from './publier-sources-tierces.mjs';

const PART_SIZE = 28 * 1024 * 1024;
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const source = process.argv[2] ?? join('release', `Project-OS-Setup-${version}.exe`);
if (!existsSync(source)) {
  console.error(`Installateur introuvable : ${source}. Lancez « npm run dist:win » (version ${version} de package.json).`);
  process.exit(1);
}
const exe = basename(source);
// Paquet de recette (débogueur de Node actif, audit du 18/12/2026, chantier S6) : jamais découpé pour une remise.
if (/-recette\.exe$/i.test(exe)) {
  console.error(`${exe} est un paquet de recette : il n’est jamais remis. Construisez l’installateur avec « npm run dist:win » (sans POS_DIST_RECETTE).`);
  process.exit(1);
}
// Page où le propriétaire publie l'empreinte (scripts/empreinte-remise.mjs) : la référence ne voyage pas que dans le paquet.
const page = `https://github.com/${SOURCES_REPO}/releases/tag/v${/^Project-OS-Setup-(\d+\.\d+\.\d+)/.exec(exe)?.[1] ?? version}`;
const data = readFileSync(source);
const hash = createHash('sha256').update(data).digest('hex').toUpperCase();
const out = join('release', 'parts');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const count = Math.ceil(data.length / PART_SIZE);
const names = [];
for (let i = 0; i < count; i++) {
  const name = `${exe}.part${i + 1}`;
  writeFileSync(join(out, name), data.subarray(i * PART_SIZE, (i + 1) * PART_SIZE));
  names.push(name);
}

// Script batch sans accents (page de code de la console Windows), fins de ligne CRLF.
const cmd = [
  '@echo off',
  'setlocal',
  'cd /d "%~dp0"',
  `set "OUT=${exe}"`,
  `set "ATTENDU=${hash}"`,
  ...names.map((n) => `if not exist "${n}" goto manquant`),
  `copy /b ${names.map((n) => `"${n}"`).join('+')} "%OUT%" >nul`,
  'if errorlevel 1 goto erreur',
  'set "OBTENU="',
  'for /f "skip=1 delims=" %%H in (\'certutil -hashfile "%OUT%" SHA256\') do if not defined OBTENU set "OBTENU=%%H"',
  'set "OBTENU=%OBTENU: =%"',
  'if /i not "%OBTENU%"=="%ATTENDU%" goto empreinte',
  'echo.',
  'echo Installateur reconstitue et verifie : %OUT%',
  'echo Empreinte SHA-256 : %ATTENDU%',
  'echo.',
  'echo Ce controle dit seulement que les morceaux sont complets. Pour savoir si le fichier',
  'echo vient bien de son auteur, comparez cette empreinte avec celle publiee sur la page :',
  `echo ${page}`,
  'echo Tapez cette adresse vous-meme ou prenez-la dans le guide, pas dans un message recu',
  'echo avec les morceaux. Une seule lettre differente : n installez pas.',
  'echo.',
  'echo Si elles sont identiques, vous pouvez lancer %OUT%.',
  'echo.',
  'pause',
  'exit /b 0',
  ':manquant',
  `echo Il manque un ou plusieurs morceaux (${names.length} fichiers .part attendus dans ce dossier).`,
  'pause',
  'exit /b 1',
  ':erreur',
  'echo Echec de l assemblage des morceaux.',
  'pause',
  'exit /b 1',
  ':empreinte',
  'if exist "%OUT%" del "%OUT%"',
  'echo Empreinte inattendue : fichier supprime. Telechargez de nouveau les morceaux.',
  'echo Attendu : %ATTENDU%',
  'echo Obtenu  : %OBTENU%',
  'pause',
  'exit /b 1',
  '',
].join('\r\n');
writeFileSync(join(out, 'assembler-installateur.cmd'), cmd);
console.log(`${exe} : ${count} morceaux + assembler-installateur.cmd dans ${out} (SHA-256 ${hash})`);
