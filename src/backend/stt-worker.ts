/**
 * Processus de travail de la transcription locale (R-34, CH-T ; conception `docs/conception/FOURNISSEURS.md`,
 * « moteur local ») : exécuté par `child_process.fork` sous Node dans les tests, par `utilityProcess` d'Electron dans
 * l'application (SEC-02 : aucun recours à `ELECTRON_RUN_AS_NODE`) ; processus séparé : une lenteur ou un plantage du moteur
 * ne touche pas l'application. Aucune importation d'`electron`, aucun réseau.
 *
 * Entrée : `POS_STT_JOB` (JSON) — `{ mode: 'selftest' | 'transcribe', engineDir, modelDir?, wavPath?, language?,
 * maxSeconds, threads }` ; `modelDir` (D-334) : dossier du modèle Whisper, par défaut `engineDir/models/whisper-small`. Le module `sherpa-onnx-node` est résolu depuis `engineDir/node_modules` (installateur) puis les
 * `node_modules` parents (développement).
 *
 * Mode `voices` (D-1073) : `wavPath` et `voices` (nombre de personnes, facultatif) ; rend `{ turns: [{startMs,endMs,voice}] }`,
 * qui a parlé quand, sans nom ni empreinte de voix ; les deux modèles sont dans `engineDir/voices/`.
 *
 * Sortie : lignes JSON sur la sortie standard — `{progress:{phase?,done,of}}` (phases `loading` puis `vad` avant la première
 * ligne d'avancement, puis `transcribing` : `done` sur `of` échantillons de parole traités ; `of` vaut 0 quand il est inconnu),
 * `{passage:{startMs,endMs,text}}` après chaque passage reconnu non vide (mandat D-288, rd-4g : passages gardés si la
 * transcription est annulée ou coupée), puis une dernière ligne
 * `{ok:true, result:{...}}` ou `{ok:false, error:{kind,message}}`. Code de sortie 1 si la transcription a échoué.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_SAMPLE_RATE, LOCAL_STT_VAD_FILE, LOCAL_VOICE_FILES } from '../core/providers/localStt';

interface SttJob {
  mode: 'selftest' | 'transcribe' | 'voices';
  engineDir: string;
  modelDir?: string | null;
  wavPath?: string;
  language?: string | null;
  maxSeconds: number;
  threads: number;
  /** Séparation des voix : nombre de personnes indiqué, sinon trouvé par le moteur. */
  voices?: number | null;
}

interface SherpaModule {
  OfflineSpeakerDiarization: new (config: unknown) => { process(samples: Float32Array): { start: number; end: number; speaker: number }[] };
  OfflineRecognizer: new (config: unknown) => {
    createStream(): { acceptWaveform(w: { samples: Float32Array; sampleRate: number }): void };
    decode(stream: unknown): void;
    getResult(stream: unknown): { text: string; lang?: string; timestamps?: number[] };
  };
  Vad: new (
    config: unknown,
    bufferSizeSeconds: number,
  ) => {
    acceptWaveform(samples: Float32Array): void;
    flush(): void;
    isEmpty(): boolean;
    front(enableExternalBuffer?: boolean): { start: number; samples: Float32Array };
    pop(): void;
  };
  version?: string;
  onnxruntimeVersion?: string;
}

const out = (x: unknown) => process.stdout.write(`${JSON.stringify(x)}\n`);
const progress = (done: number, of: number, phase?: 'loading' | 'vad' | 'transcribing' | 'voices') => out({ progress: { ...(phase ? { phase } : {}), done, of } });
const fail = (kind: string, message: string): never => {
  out({ ok: false, error: { kind, message } });
  process.exit(1);
};

/** Modèle attendu du moteur embarqué : chemins et présence/taille, lisibles. */
function modelPaths(engineDir: string, modelDir?: string | null) {
  const dir = modelDir || join(engineDir, 'models', 'whisper-small');
  return {
    encoder: join(dir, LOCAL_STT_MODEL_FILES.encoder),
    decoder: join(dir, LOCAL_STT_MODEL_FILES.decoder),
    tokens: join(dir, LOCAL_STT_MODEL_FILES.tokens),
    vad: join(engineDir, 'vad', LOCAL_STT_VAD_FILE),
  };
}

/**
 * Module chargé par son chemin exact, celui que l'application vient de contrôler (`util/shipped-files.ts`) : par son nom, Node
 * suivrait d'abord un `package.json` de ce nom ajouté à côté du moteur ou dans un dossier au-dessus. Depuis les sources, le
 * dossier du moteur n'a pas de bibliothèques : elles viennent de celles du dépôt.
 */
function loadSherpa(engineDir: string): SherpaModule {
  const req = createRequire(join(engineDir, 'stt-worker.js'));
  const delivered = join(engineDir, 'node_modules', 'sherpa-onnx-node', 'sherpa-onnx.js');
  try {
    return req(existsSync(delivered) ? delivered : 'sherpa-onnx-node') as SherpaModule;
  } catch (e) {
    return fail('engine_missing', `Le moteur de transcription est introuvable ou ne se charge pas : ${e instanceof Error ? e.message : String(e)}`);
  }
}

function checkModelFiles(engineDir: string, modelDir?: string | null): { paths: ReturnType<typeof modelPaths>; problems: string[] } {
  const paths = modelPaths(engineDir, modelDir);
  const problems: string[] = [];
  for (const [name, p] of Object.entries(paths)) {
    if (!existsSync(p)) problems.push(`${name} absent (${p})`);
    else if (statSync(p).size === 0) problems.push(`${name} vide (${p})`);
  }
  return { paths, problems };
}

function recognizerConfig(paths: ReturnType<typeof modelPaths>, language: string | null | undefined, threads: number) {
  return {
    featConfig: { sampleRate: LOCAL_STT_SAMPLE_RATE, featureDim: 80 },
    modelConfig: {
      whisper: { encoder: paths.encoder, decoder: paths.decoder, ...(language ? { language, task: 'transcribe' } : {}) },
      tokens: paths.tokens,
      numThreads: threads,
      provider: 'cpu',
      debug: 0,
    },
  };
}

/**
 * Segments de parole par le VAD Silero (chunks ≤ `maxSpeechDuration` s) ; sans fichier VAD : fenêtres fixes de 25 s.
 * Les `start` de `Vad.front()` sont des indices d'échantillons depuis le début du flux (src/vad.cc de sherpa-onnx).
 */
function speechSegments(sherpa: SherpaModule, samples: Float32Array, vadPath: string | null): { start: number; samples: Float32Array }[] {
  if (!vadPath) {
    const win = 25 * LOCAL_STT_SAMPLE_RATE;
    const segs: { start: number; samples: Float32Array }[] = [];
    for (let i = 0; i < samples.length; i += win) segs.push({ start: i, samples: samples.subarray(i, Math.min(i + win, samples.length)) });
    return segs;
  }
  const vad = new sherpa.Vad(
    { sileroVad: { model: vadPath, threshold: 0.5, minSpeechDuration: 0.25, minSilenceDuration: 0.5, maxSpeechDuration: 20, windowSize: 512 }, sampleRate: LOCAL_STT_SAMPLE_RATE, numThreads: 1, provider: 'cpu', debug: 0 },
    30,
  );
  const windowSize = 512;
  for (let i = 0; i + windowSize <= samples.length; i += windowSize) vad.acceptWaveform(samples.subarray(i, i + windowSize));
  vad.flush();
  const segs: { start: number; samples: Float32Array }[] = [];
  while (!vad.isEmpty()) {
    // false : sous le binaire Electron un Float32Array adossé à la mémoire native est refusé (« External buffers »).
    const s = vad.front(false);
    vad.pop();
    if (s.samples.length) segs.push({ start: s.start, samples: s.samples });
  }
  return segs;
}

/**
 * Lecture du WAV de travail en JavaScript pur — `sherpa.readWave` n'est pas utilisable : sous le binaire Electron il
 * rend un `Float32Array` adossé à de la mémoire native, refusé (« External buffers are not allowed »). Blocs RIFF
 * parcourus (`fmt `, `data`), PCM 16 bits exigé, canaux multiples ramenés à mono.
 */
function readWavPcm16(path: string): { samples: Float32Array; sampleRate: number } {
  const buf = readFileSync(path);
  const ascii = (at: number, s: string) => s.split('').every((c, i) => buf[at + i] === c.charCodeAt(0));
  if (buf.length < 44 || !ascii(0, 'RIFF') || !ascii(8, 'WAVE')) return fail('bad_wave', 'Fichier de travail illisible : ce n’est pas un son préparé par l’application.');
  let format = 0,
    channels = 0,
    rate = 0,
    bits = 0,
    dataAt = -1,
    dataLen = 0;
  for (let at = 12; at + 8 <= buf.length; ) {
    const size = buf.readUInt32LE(at + 4);
    if (ascii(at, 'fmt ') && at + 24 <= buf.length) {
      format = buf.readUInt16LE(at + 8);
      channels = buf.readUInt16LE(at + 10);
      rate = buf.readUInt32LE(at + 12);
      bits = buf.readUInt16LE(at + 22);
    }
    if (ascii(at, 'data')) {
      dataAt = at + 8;
      dataLen = Math.min(size, buf.length - dataAt);
      break;
    }
    at += 8 + size + (size % 2);
  }
  if (!rate || dataAt < 0 || format !== 1 || bits !== 16) return fail('bad_wave', 'Fichier de travail illisible : son 16 bits attendu (blocs introuvables).');
  if (!channels || channels > 8 || dataLen % (2 * channels) !== 0) return fail('bad_wave', 'Fichier de travail illisible : données PCM incohérentes avec les canaux.');
  const frames = dataLen / (2 * channels);
  const samples = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let v = 0;
    for (let c = 0; c < channels; c++) v += buf.readInt16LE(dataAt + (i * channels + c) * 2);
    samples[i] = (v / channels) * (1 / 32768);
  }
  return { samples, sampleRate: rate };
}

/** Son préparé du travail : fréquence et durée contrôlées. */
function jobWave(job: SttJob) {
  const wave = readWavPcm16(job.wavPath!);
  if (wave.sampleRate !== LOCAL_STT_SAMPLE_RATE) return fail('bad_wave', `Fréquence ${wave.sampleRate} Hz : le moteur attend ${LOCAL_STT_SAMPLE_RATE} Hz (son préparé par l’écran).`);
  const seconds = wave.samples.length / wave.sampleRate;
  if (seconds > job.maxSeconds) return fail('too_long', `Durée ${Math.ceil(seconds)} s au-delà de la borne locale (${job.maxSeconds} s) : rien n’a été fait.`);
  return { wave, seconds };
}

/** Réunion longue (secondes) : fenêtres deux fois plus espacées, pour borner la mémoire du regroupement des voix. */
const LONG_SOUND_SECONDS = 90 * 60;

function separateVoices(sherpa: SherpaModule, job: SttJob) {
  const model = (name: string) => {
    const p = join(job.engineDir, 'voices', name);
    return existsSync(p) && statSync(p).size > 0 ? p : fail('voices_missing', `Fichier de la séparation des voix absent : ${name}`);
  };
  const files = { turns: model(LOCAL_VOICE_FILES.turns), voiceprint: model(LOCAL_VOICE_FILES.voiceprint) };
  const { wave, seconds } = jobWave(job);
  progress(0, 0, 'loading');
  // Seuil 0,9 et pas de fenêtre : mesurés le 29/12/2026 sur les sons d'essai de sherpa-onnx (D-1073).
  const engine = new sherpa.OfflineSpeakerDiarization({
    segmentation: { pyannote: { model: files.turns, windowShiftRatio: seconds > LONG_SOUND_SECONDS ? 0.5 : 0.25 }, numThreads: job.threads, provider: 'cpu', debug: 0 },
    embedding: { model: files.voiceprint, numThreads: job.threads, provider: 'cpu', debug: 0 },
    clustering: { numClusters: job.voices ?? -1, threshold: 0.9 },
    minDurationOn: 0.3,
    minDurationOff: 0.5,
  });
  progress(0, 0, 'voices');
  const turns = engine.process(wave.samples).map((t) => ({ startMs: Math.round(t.start * 1000), endMs: Math.round(t.end * 1000), voice: t.speaker }));
  return { turns, seconds };
}

function transcribe(sherpa: SherpaModule, job: SttJob, paths: ReturnType<typeof modelPaths>) {
  const { wave, seconds } = jobWave(job);
  progress(0, 0, 'loading');
  const rec = new sherpa.OfflineRecognizer(recognizerConfig(paths, job.language, job.threads));
  progress(0, 0, 'vad');
  const segs = speechSegments(sherpa, wave.samples, existsSync(paths.vad) ? paths.vad : null);
  if (!segs.length) return { text: '', segments: [], language: job.language ?? null, seconds };
  // Avancement en échantillons de parole (les passages ont des durées très inégales), jamais en nombre de passages.
  const totalSamples = segs.reduce((n, x) => n + x.samples.length, 0);
  let doneSamples = 0;
  const segments: { startMs: number; endMs: number; text: string; speaker: null }[] = [];
  let language: string | null = job.language ?? null;
  for (let i = 0; i < segs.length; i++) {
    const stream = rec.createStream();
    stream.acceptWaveform({ samples: segs[i]!.samples, sampleRate: wave.sampleRate });
    rec.decode(stream);
    const r = rec.getResult(stream);
    const text = (r.text ?? '').trim();
    if (!language && typeof r.lang === 'string' && r.lang.trim()) language = r.lang.trim();
    if (text) {
      const startMs = Math.round((segs[i]!.start / wave.sampleRate) * 1000);
      const seg = { startMs, endMs: Math.round(((segs[i]!.start + segs[i]!.samples.length) / wave.sampleRate) * 1000), text, speaker: null };
      segments.push(seg);
      out({ passage: { startMs: seg.startMs, endMs: seg.endMs, text: seg.text } });
    }
    doneSamples += segs[i]!.samples.length;
    progress(doneSamples, totalSamples, 'transcribing');
  }
  return { text: segments.map((s) => s.text).join(' '), segments, language, seconds };
}

function main() {
  const raw = process.env.POS_STT_JOB;
  if (!raw) fail('bad_job', 'Variable POS_STT_JOB absente.');
  let job: SttJob;
  try {
    job = JSON.parse(raw!) as SttJob;
  } catch {
    return fail('bad_job', 'POS_STT_JOB illisible (JSON attendu).');
  }
  const sherpa = loadSherpa(job.engineDir);
  if (job.mode === 'voices') {
    if (!job.wavPath || !existsSync(job.wavPath)) return fail('bad_job', 'Fichier de travail absent.');
    try {
      return out({ ok: true, result: separateVoices(sherpa, job) });
    } catch (e) {
      return fail('inference_failed', e instanceof Error ? e.message : String(e));
    }
  }
  const { paths, problems } = checkModelFiles(job.engineDir, job.modelDir);
  if (job.mode === 'selftest') {
    if (problems.length) return fail('model_missing', `Fichiers du modèle de transcription : ${problems.join(' ; ')}`);
    try {
      const rec = new sherpa.OfflineRecognizer(recognizerConfig(paths, null, Math.max(1, Math.min(job.threads || 2, 4))));
      const stream = rec.createStream();
      stream.acceptWaveform({ samples: new Float32Array(LOCAL_STT_SAMPLE_RATE / 2), sampleRate: LOCAL_STT_SAMPLE_RATE });
      rec.decode(stream);
      rec.getResult(stream);
    } catch (e) {
      return fail('inference_failed', `Le contrôle du moteur a échoué : ${e instanceof Error ? e.message : String(e)}`);
    }
    return out({
      ok: true,
      result: {
        engine: { sherpa: sherpa.version ?? '?', onnxruntime: sherpa.onnxruntimeVersion ?? '?' },
        files: Object.fromEntries(Object.entries(paths).map(([k, p]) => [k, statSync(p).size])),
      },
    });
  }
  if (problems.length) return fail('model_missing', `Fichiers du modèle de transcription : ${problems.join(' ; ')}`);
  if (!job.wavPath || !existsSync(job.wavPath)) return fail('bad_job', 'Fichier de travail absent.');
  try {
    return out({ ok: true, result: transcribe(sherpa, job, paths) });
  } catch (e) {
    return fail('inference_failed', e instanceof Error ? e.message : String(e));
  }
}

main();
