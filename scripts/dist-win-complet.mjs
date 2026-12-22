// Construit l'installateur Windows **complet** (D-334, choix du propriétaire du 2026-12-15 : deux installateurs) :
// moteur ET modèle de transcription inclus — transcription gratuite, sans internet, prête dès l'installation.
// L'installateur léger (`npm run dist:win`) reste celui des postes qui passent par un service de transcription en ligne
// (ou qui téléchargent le modèle plus tard).
//
// Séquence : modèle de build/engine/models/whisper-small contrôlé (tailles et empreintes de MODEL_FILES), copié dans
// build/engine-complet/ (seule source du modèle pour electron-builder, electron-builder.yml), puis `distWin` avec
// POS_DIST_COMPLET=1 (nom « -complet », inspection qui exige le modèle), et build/engine-complet/ effacé dans tous les cas
// (un reste ferait refuser l'installateur léger par l'inspection).
// Prérequis : node scripts/fetch-local-stt.mjs (modèle compris).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isEntryPoint } from './check-package.mjs';
import { distWin } from './dist-win.mjs';
import { ENGINE, MODEL_FILES } from './fetch-local-stt.mjs';

export const STAGE = join('build', 'engine-complet');

/** Copie le modèle contrôlé dans STAGE ; rend la liste des problèmes (vide : prêt). */
export function stageModel(source = join(ENGINE, 'models', 'whisper-small'), stage = STAGE) {
  const problems = [];
  for (const f of MODEL_FILES) {
    const p = join(source, f.name);
    if (!existsSync(p)) problems.push(`${p} absent : lancez « node scripts/fetch-local-stt.mjs » (modèle compris).`);
    else if (statSync(p).size !== f.bytes || createHash('sha256').update(readFileSync(p)).digest('hex') !== f.sha256) problems.push(`${p} : taille ou empreinte différente du modèle attendu.`);
  }
  if (problems.length) return problems;
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(join(stage, 'models', 'whisper-small'), { recursive: true });
  for (const f of MODEL_FILES) copyFileSync(join(source, f.name), join(stage, 'models', 'whisper-small', f.name));
  return [];
}

if (isEntryPoint(import.meta.url)) {
  const problems = stageModel();
  if (problems.length) {
    for (const p of problems) console.error(p);
    console.error('Installateur complet non construit.');
    process.exit(1);
  }
  process.env.POS_DIST_COMPLET = '1';
  let code = 1;
  try {
    const run = (cmd, args, env = process.env) => spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
    code = distWin({
      run,
      probe: (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' }),
      rm: rmSync,
      copy: copyFileSync,
      readFile: (path) => readFileSync(path, 'utf8'),
      error: (message) => console.error(message),
      platform: process.platform,
      env: process.env,
    });
  } finally {
    rmSync(STAGE, { recursive: true, force: true });
  }
  process.exit(code);
}
