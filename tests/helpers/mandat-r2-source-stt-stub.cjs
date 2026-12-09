/**
 * Moteur de transcription factice de la tranche r2-source (mandat D-288) : même protocole et même texte que
 * `tests/helpers/mandat-r2-seance-stt-stub.cjs` (un passage par seconde de son, « Passage n. »), plus une **attente** : tant que le
 * fichier nommé par `POS_STUB_R2_SOURCE_HOLD` existe, le moteur dit « en cours » et ne rend rien (essai de l'application fermée pendant
 * la transcription). Variable lue par ce moteur factice seulement (préfixe `POS_STUB_` des aiguillages existants), jamais par le produit. Données fictives.
 */
'use strict';
const { existsSync, statSync } = require('node:fs');

const out = (x) => process.stdout.write(`${JSON.stringify(x)}\n`);
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
let job;
try {
  job = JSON.parse(process.env.POS_STT_JOB || '');
} catch {
  out({ ok: false, error: { kind: 'bad_job', message: 'POS_STT_JOB illisible.' } });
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
const seconds = Math.max(0, statSync(job.wavPath).size - 44) / 32000;
const n = Math.max(1, Math.floor(seconds));
const segments = Array.from({ length: n }, (_, i) => ({ startMs: i * 1000, endMs: (i + 1) * 1000, text: `Passage ${i + 1}.`, speaker: null }));
const hold = process.env.POS_STUB_R2_SOURCE_HOLD;
out({ progress: { phase: 'transcribing', done: 1, of: 2 } });
while (hold && existsSync(hold)) sleep(200);
out({ progress: { phase: 'transcribing', done: 2, of: 2 } });
out({ ok: true, result: { text: segments.map((s) => s.text).join(' '), segments, language: job.language || 'fr', seconds } });
process.exit(0);
