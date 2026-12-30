/**
 * Processus de travail factice du moteur de transcription local (CH-T, R-34) : répond au protocole JSON de
 * `src/backend/stt-worker.ts` sans modèle ni inférence — les tests d'intégration vérifient le flux (accord à usage
 * unique, confinement, borne, résultat) ; la vérification du moteur réel est faite à part (voir registre/suivi).
 * `POS_STUB_FAIL="kind|message"` force un échec ; `POS_STUB_CRASH=1` fait mourir le processus sans ligne de résultat ;
 * `POS_STUB_PASSAGE=1` émet un passage avant le résultat ;
 * `POS_STUB_DELAY_MS` retarde la réponse (essais de concurrence et de délai maximal) et fait émettre les lignes de phase
 * (`loading`, `vad`) puis quatre lignes d'avancement réparties sur ce délai.
 */
'use strict';
const { existsSync, readFileSync } = require('node:fs');

const out = (x) => process.stdout.write(`${JSON.stringify(x)}\n`);

const raw = process.env.POS_STT_JOB;
if (!raw) {
  out({ ok: false, error: { kind: 'bad_job', message: 'Variable POS_STT_JOB absente.' } });
  process.exit(1);
}
let job;
try {
  job = JSON.parse(raw);
} catch {
  out({ ok: false, error: { kind: 'bad_job', message: 'POS_STT_JOB illisible.' } });
  process.exit(1);
}
if (process.env.POS_STUB_CRASH === '1') process.exit(2);
if (process.env.POS_STUB_FAIL) {
  const i = process.env.POS_STUB_FAIL.indexOf('|');
  const kind = i < 0 ? process.env.POS_STUB_FAIL : process.env.POS_STUB_FAIL.slice(0, i);
  const message = i < 0 ? 'Échec simulé du moteur.' : process.env.POS_STUB_FAIL.slice(i + 1);
  out({ ok: false, error: { kind, message } });
  process.exit(1);
}
if (job.mode === 'selftest') {
  out({ ok: true, result: { engine: { sherpa: 'stub-0', onnxruntime: 'stub-0' }, files: { encoder: 1, decoder: 1, tokens: 1, vad: 1 } } });
  process.exit(0);
}
if (!job.wavPath || !existsSync(job.wavPath)) {
  out({ ok: false, error: { kind: 'bad_job', message: 'Fichier de travail absent.' } });
  process.exit(1);
}
// Qui a parlé (D-1073) : une seule voix, sur tout le son.
if (job.mode === 'voices') {
  out({ ok: true, result: { turns: [{ startMs: 0, endMs: 1000, voice: 0 }], seconds: 1 } });
  process.exit(0);
}
const size = readFileSync(job.wavPath).length;
const finish = () => {
  if (process.env.POS_STUB_PASSAGE === '1') out({ passage: { startMs: 0, endMs: 900, text: 'transcription locale simulée' } });
  out({ progress: { phase: 'transcribing', done: 1, of: 1 } });
  out({
    ok: true,
    result: {
      text: 'transcription locale simulée',
      segments: [{ startMs: 0, endMs: 1000, text: 'transcription locale simulée', speaker: null }],
      language: job.language ?? 'fr',
      seconds: Math.max(0, size - 44) / 32000,
    },
  });
  process.exit(0);
};
const delay = Number(process.env.POS_STUB_DELAY_MS || 0);
if (delay > 0) {
  // Avec un délai : lignes de phase puis quatre lignes d'avancement réparties sur ce délai (comme le vrai moteur).
  out({ progress: { phase: 'loading', done: 0, of: 0 } });
  out({ progress: { phase: 'vad', done: 0, of: 0 } });
  const total = 4000;
  for (let i = 1; i <= 4; i++) setTimeout(() => out({ progress: { phase: 'transcribing', done: i * 1000, of: total } }), Math.round((delay * i) / 5));
  setTimeout(finish, delay);
} else finish();
