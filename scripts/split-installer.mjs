// Découpe l'installateur Windows en morceaux de moins de 30 Mo (limite de transfert de fichiers vers
// l'utilisateur) et produit un script de réassemblage Windows qui vérifie l'empreinte SHA-256.
// Usage : node scripts/split-installer.mjs  (après npm run dist:win) → release/parts/
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PART_SIZE = 28 * 1024 * 1024;
const exe = readdirSync('release').find((f) => /^Project-OS-Setup-.*\.exe$/.test(f));
if (!exe) {
  console.error('Aucun installateur dans release/ : lancez « npm run dist:win ».');
  process.exit(1);
}
const data = readFileSync(join('release', exe));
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
  'echo Vous pouvez maintenant lancer %OUT%.',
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
