// Mesure du vrai moteur de transcription local (US-004, OPS-01 ; D-334) : transcrit un son WAV PCM 16 bits mono 16 kHz par
// le processus de travail construit (dist/stt-worker.js, build/engine) et calcule le taux d'erreur de mots (WER) contre
// un texte de référence. Rien ne quitte le poste.
//
// Prérequis : node scripts/fetch-local-stt.mjs puis node scripts/build.mjs.
// Usage : node scripts/stt/mesure-transcription.mjs <son.wav> <reference.txt> [langue=fr] [--json]
//           [--moteur=<dossier>] [--modele=<dossier>] [--wer-max=<0 à 1>]
//   --moteur : moteur installé (`resources/engine` de l'application), avec son propre processus de travail, au lieu de la
//   construction ; --modele : dossier du modèle Whisper ; --wer-max : sortie 1 au-delà de ce taux d'erreur de mots.
// Un autre format de son se convertit d'abord, par exemple : ffmpeg -i son.m4a -ar 16000 -ac 1 -c:a pcm_s16le son.wav
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Mots normalisés : minuscules, apostrophes et traits d'union séparés, ponctuation retirée, chiffres gardés. */
export function words(text) {
  return text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}' -]+/gu, ' ')
    .replace(/['-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Taux d'erreur de mots : distance d'édition (substitutions, insertions, suppressions) sur le nombre de mots de référence. */
export function wordErrorRate(reference, hypothesis) {
  const ref = words(reference);
  const hyp = words(hypothesis);
  if (ref.length === 0) return { wer: hyp.length ? 1 : 0, errors: hyp.length, refWords: 0, hypWords: hyp.length };
  let prev = Array.from({ length: hyp.length + 1 }, (_, j) => j);
  for (let i = 1; i <= ref.length; i++) {
    const cur = [i];
    for (let j = 1; j <= hyp.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1));
    prev = cur;
  }
  const errors = prev[hyp.length];
  return { wer: errors / ref.length, errors, refWords: ref.length, hypWords: hyp.length };
}

/** Transcrit `wav` par le processus de travail construit (ou celui du moteur installé `engine`) ; rend le résultat du moteur et la durée de calcul. */
export function transcribe(wav, language, { root = process.cwd(), engine = null, model = null } = {}) {
  const job = { mode: 'transcribe', engineDir: engine ?? join(root, 'build', 'engine'), ...(model ? { modelDir: model } : {}), wavPath: resolve(wav), language, maxSeconds: 4 * 3600, threads: 4 };
  const started = Date.now();
  const r = spawnSync(process.execPath, [engine ? join(engine, 'stt-worker.js') : join(root, 'dist', 'stt-worker.js')], { env: { ...process.env, POS_STT_JOB: JSON.stringify(job) }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const last = (r.stdout ?? '').trim().split('\n').pop() ?? '';
  let line;
  try {
    line = JSON.parse(last);
  } catch {
    throw new Error(`moteur sans résultat (code ${r.status}) : ${(r.stderr ?? '').slice(-400)}`);
  }
  if (!line.ok) throw new Error(`transcription échouée : ${line.error?.message ?? 'cause inconnue'}`);
  return { ...line.result, computeSeconds: (Date.now() - started) / 1000 };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) || null;
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const [wav, refPath, language = 'fr'] = args;
  if (!wav || !refPath) {
    console.error('Usage : node scripts/stt/mesure-transcription.mjs <son.wav> <reference.txt> [langue=fr] [--json]');
    process.exit(2);
  }
  const [engine, model] = [option('moteur'), option('modele')].map((d) => d && resolve(d));
  const result = transcribe(wav, language, { engine, model });
  const m = wordErrorRate(readFileSync(refPath, 'utf8'), result.text);
  const out = { audioSeconds: result.seconds, computeSeconds: result.computeSeconds, ratio: result.computeSeconds / result.seconds, ...m, text: result.text };
  if (process.argv.includes('--json')) console.log(JSON.stringify(out));
  else {
    console.log(`Son : ${result.seconds.toFixed(1)} s ; calcul : ${result.computeSeconds.toFixed(1)} s (×${out.ratio.toFixed(2)})`);
    console.log(`Mots de référence : ${m.refWords} ; erreurs : ${m.errors} ; WER : ${(m.wer * 100).toFixed(1)} %`);
    console.log(`\nTexte obtenu :\n${result.text}`);
  }
  const max = option('wer-max');
  if (max !== null && !(m.wer <= Number(max))) {
    console.error(`Taux d'erreur de mots au-delà de ${max}.`);
    process.exitCode = 1;
  }
}
