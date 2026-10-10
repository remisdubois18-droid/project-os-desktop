/**
 * Processus de travail factice du moteur de transcription local (CH-T, R-34) : répond au protocole JSON de
 * `src/backend/stt-worker.ts` sans modèle ni inférence — les tests d'intégration vérifient le flux (accord à usage
 * unique, confinement, borne, résultat) ; la vérification du moteur réel est faite à part (voir registre/suivi).
 * `POS_STUB_FAIL="kind|message"` force un échec ; `POS_STUB_CRASH=1` fait mourir le processus sans ligne de résultat ;
 * `POS_STUB_DELAY_MS` retarde la réponse (essais de concurrence et de délai maximal).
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
  out({ ok: false, error: { kind: 'bad_job', message: 'Fichier WAV de travail absent.' } });
  process.exit(1);
}
const size = readFileSync(job.wavPath).length;
const finish = () => {
  out({ progress: { done: 1, of: 1 } });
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
if (delay > 0) setTimeout(finish, delay);
else finish();
