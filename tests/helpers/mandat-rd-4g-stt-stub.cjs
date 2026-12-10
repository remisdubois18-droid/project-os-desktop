/**
 * Mandat D-288, tranche rd-4g (RD-4g) — processus de travail factice du moteur du poste qui rend ses **passages un à un**
 * (protocole de `src/backend/stt-worker.ts` : ligne `{passage:{startMs,endMs,text}}` après chaque passage reconnu), sans
 * modèle ni inférence. Aiguillages (préfixe `POS_STUB_`, seul transmis par `localEngine.ts` hors application installée) :
 * - `POS_STUB_RD4G_PASSAGES` : nombre de passages (défaut 6), chacun de `POS_STUB_RD4G_STEP_MIN` minutes (défaut 3) ;
 * - `POS_STUB_RD4G_DELAY_MS` : attente avant chaque passage (défaut 0) ;
 * - `POS_STUB_RD4G_STOP_AFTER` : après ce nombre de passages, `crash` (arrêt sans résultat) ou `fail` (échec rendu),
 *   selon `POS_STUB_RD4G_STOP` ; sans lui, le moteur attend indéfiniment (annulation) ;
 * - `POS_STUB_RD4G_EMPTY=1` : passages sans texte (rien n'est rendu passage par passage) ;
 * - `POS_STUB_RD4G_REPEAT=1` : chaque passage est rendu deux fois (relevé à dédoublonner) ;
 * - `POS_STUB_RD4G_CONTROL` : fichier JSON relu à chaque transcription, dont les clés (`passages`, `stepMin`, `delayMs`,
 *   `stopAfter`, `stop`, `empty`) remplacent les variables (parcours d'écran : l'application garde son environnement).
 */
'use strict';
const { existsSync, readFileSync } = require('node:fs');

const out = (x) => process.stdout.write(`${JSON.stringify(x)}\n`);
const job = JSON.parse(process.env.POS_STT_JOB || '{}');
if (job.mode === 'selftest') {
  out({ ok: true, result: { engine: { sherpa: 'stub-rd4g', onnxruntime: 'stub-rd4g' }, files: { encoder: 1, decoder: 1, tokens: 1, vad: 1 } } });
  process.exit(0);
}
if (!job.wavPath || !existsSync(job.wavPath)) {
  out({ ok: false, error: { kind: 'bad_job', message: 'Fichier de travail absent.' } });
  process.exit(1);
}
const ctl = process.env.POS_STUB_RD4G_CONTROL && existsSync(process.env.POS_STUB_RD4G_CONTROL) ? JSON.parse(readFileSync(process.env.POS_STUB_RD4G_CONTROL, 'utf8')) : {};
const env = process.env;
const count = Number(ctl.passages ?? (env.POS_STUB_RD4G_PASSAGES || 6));
const stepMs = Number(ctl.stepMin ?? (env.POS_STUB_RD4G_STEP_MIN || 3)) * 60_000;
const delay = Number(ctl.delayMs ?? (env.POS_STUB_RD4G_DELAY_MS || 0));
const stopRaw = 'stopAfter' in ctl ? ctl.stopAfter : env.POS_STUB_RD4G_STOP_AFTER;
const stopAfter = stopRaw === undefined || stopRaw === null ? null : Number(stopRaw);
const stop = ctl.stop ?? (env.POS_STUB_RD4G_STOP || 'hang');
const empty = ctl.empty ?? env.POS_STUB_RD4G_EMPTY === '1';
const repeat = env.POS_STUB_RD4G_REPEAT === '1';
const text = (i) => (empty ? '' : `Passage ${i + 1} : Claire présente le point ${i + 1}.`);

out({ progress: { phase: 'loading', done: 0, of: 0 } });
out({ progress: { phase: 'vad', done: 0, of: 0 } });
const segments = [];
let i = 0;
const next = () => {
  if (stopAfter !== null && i === stopAfter) {
    if (stop === 'crash') process.exit(3);
    if (stop === 'fail') {
      out({ ok: false, error: { kind: 'inference_failed', message: 'Panne simulée du moteur.' } });
      process.exit(1);
    }
    setInterval(() => undefined, 1000); // le moteur reste bloqué : seule l'annulation l'arrête
    return;
  }
  if (i === count) {
    out({ ok: true, result: { text: segments.map((s) => s.text).join(' '), segments, language: 'fr', seconds: (count * stepMs) / 1000 } });
    process.exit(0);
  }
  const seg = { startMs: i * stepMs, endMs: (i + 1) * stepMs, text: text(i), speaker: null };
  if (seg.text) {
    segments.push(seg);
    out({ passage: { startMs: seg.startMs, endMs: seg.endMs, text: seg.text } });
    if (repeat) out({ passage: { startMs: seg.startMs, endMs: seg.endMs, text: seg.text } });
  }
  i += 1;
  out({ progress: { phase: 'transcribing', done: i, of: count } });
  setTimeout(next, delay);
};
setTimeout(next, delay);
