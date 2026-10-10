// Télécharge les modèles du moteur de transcription local (R-34, CH-T) dans build/engine/ — empreintes sha256
// épinglées ci-dessous : un fichier déjà présent avec la bonne empreinte n'est pas retéléchargé ; un fichier dont
// l'empreinte diffère est refusé (jamais écrasé en silence). Sources : miroir Hugging Face csukuangfj (identique à
// l'archive officielle sherpa-onnx-whisper-small.tar.bz2, empreintes vérifiées) pour le modèle, releases GitHub
// k2-fsa pour le VAD.
// Usage : node scripts/fetch-local-stt.mjs — nécessaire avant `npm run dist:win` ; le dépôt ne contient pas les
// modèles (~390 Mo), ils sont téléchargés une fois par poste de construction.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const ENGINE = join('build', 'engine');

const FILES = [
  {
    url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/main/small-encoder.int8.onnx',
    to: 'models/whisper-small/small-encoder.int8.onnx',
    sha256: '4cbe7b22fa9026b843b60a68640c747de05bafb1a11b57edc0e66c232d9f33a9',
    bytes: 112442483,
    name: 'Whisper « small » — encodeur int8 (licence MIT, OpenAI ; adaptation sherpa-onnx Apache-2.0)',
  },
  {
    url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/main/small-decoder.int8.onnx',
    to: 'models/whisper-small/small-decoder.int8.onnx',
    sha256: 'acad50b5c782696e91b55914cc5ab4f756f1532f76e22aa6fc615f39fb69a8ee',
    bytes: 262226114,
    name: 'Whisper « small » — décodeur int8 (licence MIT, OpenAI ; adaptation sherpa-onnx Apache-2.0)',
  },
  {
    url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/main/small-tokens.txt',
    to: 'models/whisper-small/small-tokens.txt',
    sha256: 'b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126',
    bytes: 816730,
    name: 'Whisper « small » — jetons (licence MIT)',
  },
  {
    url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx',
    to: 'vad/silero_vad.onnx',
    sha256: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6',
    bytes: 643854,
    name: 'Silero VAD (licence MIT, snakers4)',
  },
];

const NOTICES = `Project OS — avis des composants tiers du moteur de transcription local (resources/engine)

Ce dossier est embarqué dans l'installateur ; il n'est pas regroupé dans app.asar (addon natif et modèles chargés
à l'exécution par un processus de travail).

- sherpa-onnx-node et sherpa-onnx-win-x64 (k2-fsa / csukuangfj) — Apache-2.0
  https://github.com/k2-fsa/sherpa-onnx — bibliothèque ONNX Runtime embarquée (Microsoft) — MIT
- Modèle Whisper « small » int8 (OpenAI, adaptation ONNX sherpa-onnx) — MIT
- Silero VAD (snakers4) — MIT
Textes complets : licences Apache-2.0 et MIT (fichiers LICENSE des paquets npm correspondants) ;
avis de l'application regroupée : dist/THIRD_PARTY_NOTICES.txt / resources/app.asar.
`;

async function sha256File(path) {
  const h = createHash('sha256');
  await pipeline(createReadStream(path), async function* (chunks) {
    for await (const c of chunks) h.update(c);
    yield;
  });
  return h.digest('hex');
}

let failed = false;
for (const f of FILES) {
  const dest = join(ENGINE, f.to);
  mkdirSync(dirname(dest), { recursive: true });
  if (existsSync(dest)) {
    if ((await sha256File(dest)) === f.sha256) {
      console.log(`  présent et conforme : ${f.to}`);
      continue;
    }
    rmSync(dest, { force: true });
    console.log(`  empreinte différente : ${f.to} — retéléchargement`);
  }
  const tmp = `${dest}.part`;
  let res;
  try {
    res = await fetch(f.url, { redirect: 'follow' });
  } catch (e) {
    failed = true;
    console.error(`  ÉCHEC téléchargement ${f.url} : ${e instanceof Error ? e.message : e}`);
    continue;
  }
  if (!res.ok || !res.body) {
    failed = true;
    console.error(`  ÉCHEC téléchargement ${f.url} : HTTP ${res.status}`);
    continue;
  }
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
  const h = await sha256File(tmp);
  const size = statSync(tmp).size;
  if (h !== f.sha256 || size !== f.bytes) {
    rmSync(tmp, { force: true });
    failed = true;
    console.error(`  REFUSÉ ${f.to} : sha256 ${h} (attendu ${f.sha256}), ${size} octets (attendu ${f.bytes})`);
    continue;
  }
  renameSync(tmp, dest);
  console.log(`  téléchargé et vérifié : ${f.to} (${(size / 1024 / 1024).toFixed(1)} Mio) — ${f.name}`);
}
if (failed) {
  console.error('\nModèles du moteur local incomplets : la transcription locale sera refusée jusqu’à un nouvel essai.');
  process.exit(1);
}
writeFileSync(join(ENGINE, 'THIRD_PARTY_NOTICES.txt'), NOTICES);
console.log(`\nModèles du moteur local complets dans ${ENGINE} (avis : THIRD_PARTY_NOTICES.txt).`);
