// Prépare build/engine/ pour le moteur de transcription local (R-34, CH-T ; D-334) — construction reproductible depuis
// le dépôt : chaque fichier vient d'une adresse officielle épinglée et n'est gardé qu'avec la bonne taille et la bonne
// empreinte sha256 (un fichier déjà présent et conforme n'est pas retéléchargé ; un fichier différent est refusé, jamais
// gardé en silence).
//
// Contenu :
//   - build/engine/vad/silero_vad.onnx (0,6 Mio) — livré dans l'installateur ;
//   - build/engine/voices/ (27 Mio) — livré dans l'installateur : séparation des voix (D-1073) ;
//   - build/engine/models/whisper-small/ (≈ 358 Mio) — pour le développement et l'essai du vrai moteur seulement :
//     l'installateur ne le contient plus (D-334, filtre « !models/** » d'electron-builder.yml), le poste le télécharge au
//     premier usage (src/backend/modules/providers/localModel.ts) ;
//   - build/engine-windows/sherpa-onnx-c-api.dll (3 Mio) — livré dans l'installateur Windows à la place de celui du paquet
//     npm : construction officielle « no-tts » de sherpa-onnx, sans synthèse de la parole. Celle du paquet npm contient
//     eSpeak NG (GPL-3.0 ou ultérieure), que Project OS n'emploie pas (choix du propriétaire du 2026-12-22 : le retirer) ;
//   - build/engine/THIRD_PARTY_NOTICES.txt.
//
// Sources du modèle :
//   --source=github (défaut) : archive officielle sherpa-onnx-whisper-small.tar.bz2 des publications GitHub k2-fsa
//     (≈ 610 Mio, gardée dans build/engine/dl/, jamais livrée), dont on extrait les trois fichiers int8 avec `tar` du
//     système (GNU tar sous Linux, bsdtar fourni avec Windows 10 et suivants) ;
//   --source=hf : les trois fichiers seuls depuis le dépôt Hugging Face de l'auteur (≈ 358 Mio, mêmes empreintes) ;
//   --sans-modele : VAD, voix, bibliothèque Windows et avis seulement (construction de l'installateur allégé sans télécharger le modèle).
//
// Les empreintes du modèle doivent rester celles de LOCAL_STT_MODEL_MANIFEST (src/core/providers/localStt.ts) : un essai
// (tests/unit/fetch-local-stt.test.ts) le vérifie.
//
// Usage : node scripts/fetch-local-stt.mjs [--source=github|hf] [--sans-modele]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { bunzip2, tarMember } from './bzip2.mjs';

export const ENGINE = join('build', 'engine');
/** Bibliothèque de sherpa-onnx livrée sous Windows (electron-builder.yml, `win.extraResources`). */
export const ENGINE_WINDOWS = join('build', 'engine-windows');

/** Fichiers du modèle (mêmes valeurs que LOCAL_STT_MODEL_MANIFEST). */
export const MODEL_FILES = [
  {
    name: 'small-encoder.int8.onnx',
    url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/8f3c18b358db4d1f2fc1eae49d75cd20989e4309/small-encoder.int8.onnx',
    sha256: '4cbe7b22fa9026b843b60a68640c747de05bafb1a11b57edc0e66c232d9f33a9',
    bytes: 112442483,
    label: 'Whisper « small » — encodeur int8 (licence MIT, OpenAI ; adaptation sherpa-onnx Apache-2.0)',
  },
  {
    name: 'small-decoder.int8.onnx',
    url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/8f3c18b358db4d1f2fc1eae49d75cd20989e4309/small-decoder.int8.onnx',
    sha256: 'acad50b5c782696e91b55914cc5ab4f756f1532f76e22aa6fc615f39fb69a8ee',
    bytes: 262226114,
    label: 'Whisper « small » — décodeur int8 (licence MIT, OpenAI ; adaptation sherpa-onnx Apache-2.0)',
  },
  {
    name: 'small-tokens.txt',
    url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/8f3c18b358db4d1f2fc1eae49d75cd20989e4309/small-tokens.txt',
    sha256: 'b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126',
    bytes: 816730,
    label: 'Whisper « small » — jetons (licence MIT)',
  },
];

/** Archive officielle (mêmes valeurs que LOCAL_STT_MODEL_ARCHIVE). */
export const MODEL_ARCHIVE = {
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.tar.bz2',
  sha256: '486a46afbb7ba798507190ffe02fea2dd726049af212e774537efac6afb210a6',
  bytes: 639387718,
  folder: 'sherpa-onnx-whisper-small',
};

export const VAD_FILE = {
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx',
  to: 'vad/silero_vad.onnx',
  sha256: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6',
  bytes: 643854,
  label: 'Silero VAD (licence MIT, snakers4)',
};

/** Séparation des voix (D-1073) : tours de parole, extraits de l'archive officielle, et comparaison des voix. */
export const VOICE_TURNS = {
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-segmentation-models/sherpa-onnx-pyannote-segmentation-3-0.tar.bz2',
  sha256: '24615ee884c897d9d2ba09bb4d30da6bb1b15e685065962db5b02e76e4996488',
  bytes: 6958444,
  member: 'sherpa-onnx-pyannote-segmentation-3-0/model.int8.onnx',
  file: { to: 'voices/pyannote-segmentation-3-0.int8.onnx', sha256: 'd582f4b4c6b48205de7e0643c57df0df5615a3c176189be3fc461e9d18827b5d', bytes: 1540506 },
  label: 'pyannote segmentation 3.0 (licence MIT, CNRS)',
};
export const VOICE_PRINT = {
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx',
  to: 'voices/wespeaker-voxceleb-resnet34-lm.onnx',
  sha256: 'ce2c5db3fb2c438f1d58de35577c951bc27ea0d41ef74968de4a480a1a59e39b',
  bytes: 26530589,
  label: 'WeSpeaker ResNet34-LM, VoxCeleb (licence CC BY 4.0)',
};

/**
 * Construction officielle de sherpa-onnx pour Windows sans synthèse de la parole (`-DSHERPA_ONNX_ENABLE_TTS=OFF`), à la
 * version de `sherpa-onnx-win-x64` (package-lock.json). Même édition (MT, partagée) que le paquet npm : ses deux bibliothèques
 * ONNX Runtime sont identiques à l'octet, seule `sherpa-onnx-c-api.dll` est prise. Relevé du 2026-12-22 : elle exporte les
 * 137 fonctions que `sherpa-onnx.node` lui demande et ne contient plus aucune fonction d'eSpeak NG. À relever de nouveau à
 * chaque montée de sherpa-onnx.
 */
export const SHERPA_WINDOWS = {
  version: '1.13.8',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.13.8/sherpa-onnx-v1.13.8-win-x64-shared-MT-Release-no-tts.tar.bz2',
  sha256: '4b0a94f7b5c606b1b64a19a831c2127559e4b3d34e195465ebc7be73d9ed4783',
  bytes: 23271851,
  folder: 'sherpa-onnx-v1.13.8-win-x64-shared-MT-Release-no-tts/lib',
  library: { name: 'sherpa-onnx-c-api.dll', sha256: '86c7807d12982aa31c5cae57c686f30df9e5d5db4309b314d1efd5c873a8333c', bytes: 3249664 },
};

const NOTICES = `Project OS — avis des composants tiers du moteur de transcription local (resources/engine)

Ce dossier est embarqué dans l'installateur ; il n'est pas regroupé dans app.asar (addon natif chargé à l'exécution
par un processus de travail).

- sherpa-onnx-node et sherpa-onnx-win-x64 (k2-fsa / csukuangfj) — Apache-2.0
  https://github.com/k2-fsa/sherpa-onnx — bibliothèque ONNX Runtime embarquée (Microsoft) — MIT ; autres bibliothèques
  liées : voir la liste des composants livrés. Sous Windows, construction officielle sans synthèse de la parole (sans
  eSpeak NG)
- Silero VAD (snakers4) — MIT
- pyannote segmentation 3.0 (CNRS) — MIT : tours de parole
- WeSpeaker ResNet34-LM, entraîné sur VoxCeleb — CC BY 4.0 : comparaison des voix, sans aucune empreinte gardée
- Modèle Whisper « small » int8 (OpenAI, adaptation ONNX sherpa-onnx) — MIT : non livré dans l'installateur (D-334),
  téléchargé au premier usage ou copié depuis un dossier, dans le dossier des réglages du poste.
Textes complets des licences : resources\\THIRD_PARTY_NOTICES.txt ; liste des composants : resources\\composants.cdx.json.
`;

async function sha256File(path) {
  const h = createHash('sha256');
  await pipeline(createReadStream(path), async function* (chunks) {
    for await (const c of chunks) h.update(c);
    yield;
  });
  return h.digest('hex');
}

/** Fichier présent et conforme (taille puis empreinte) ; un fichier non conforme est effacé. */
async function conforming(path, f) {
  if (!existsSync(path)) return false;
  if (statSync(path).size === f.bytes && (await sha256File(path)) === f.sha256) return true;
  rmSync(path, { force: true });
  console.log(`  empreinte différente : ${path} — effacé, retéléchargement`);
  return false;
}

/** Télécharge `url` vers `dest` (via `.part`), puis contrôle taille et empreinte ; lève une erreur lisible sinon. */
async function download(url, dest, f) {
  mkdirSync(dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  let res;
  try {
    res = await fetch(url, { redirect: 'follow' });
  } catch (e) {
    throw new Error(`téléchargement impossible ${url} : ${e instanceof Error ? e.message : e}`);
  }
  if (!res.ok || !res.body) throw new Error(`téléchargement refusé ${url} : HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
  const size = statSync(tmp).size;
  const h = await sha256File(tmp);
  if (h !== f.sha256 || size !== f.bytes) {
    rmSync(tmp, { force: true });
    throw new Error(`REFUSÉ ${dest} : sha256 ${h} (attendu ${f.sha256}), ${size} octets (attendu ${f.bytes})`);
  }
  renameSync(tmp, dest);
}

async function fetchVad() {
  const dest = join(ENGINE, VAD_FILE.to);
  if (await conforming(dest, VAD_FILE)) return console.log(`  présent et conforme : ${VAD_FILE.to}`);
  await download(VAD_FILE.url, dest, VAD_FILE);
  console.log(`  téléchargé et vérifié : ${VAD_FILE.to} — ${VAD_FILE.label}`);
}

async function fetchVoices() {
  const print = join(ENGINE, VOICE_PRINT.to);
  if (await conforming(print, VOICE_PRINT)) console.log(`  présent et conforme : ${VOICE_PRINT.to}`);
  else {
    await download(VOICE_PRINT.url, print, VOICE_PRINT);
    console.log(`  téléchargé et vérifié : ${VOICE_PRINT.to} — ${VOICE_PRINT.label}`);
  }
  const { file, member } = VOICE_TURNS;
  const turns = join(ENGINE, file.to);
  if (await conforming(turns, file)) return console.log(`  présent et conforme : ${file.to}`);
  const content = tarMember(bunzip2(readFileSync(await officialArchive(VOICE_TURNS))), member);
  const h = content && createHash('sha256').update(content).digest('hex');
  if (h !== file.sha256) throw new Error(`REFUSÉ ${member} de l'archive : sha256 ${h ?? 'absente'} (attendu ${file.sha256})`);
  mkdirSync(dirname(turns), { recursive: true });
  writeFileSync(turns, content);
  console.log(`  extrait et vérifié : ${file.to} — ${VOICE_TURNS.label}`);
}

async function modelPresent(dir) {
  for (const f of MODEL_FILES) if (!(await conforming(join(dir, f.name), f))) return false;
  return true;
}

async function fetchModelHf(dir) {
  for (const f of MODEL_FILES) {
    const dest = join(dir, f.name);
    if (await conforming(dest, f)) continue;
    await download(f.url, dest, f);
    console.log(`  téléchargé et vérifié : models/whisper-small/${f.name} (${(f.bytes / 1024 / 1024).toFixed(1)} Mio) — ${f.label}`);
  }
}

/** Archive officielle, prise dans build/engine/dl/ si elle y est conforme, téléchargée sinon. */
async function officialArchive(source) {
  const archive = join(ENGINE, 'dl', source.url.slice(source.url.lastIndexOf('/') + 1));
  if (await conforming(archive, source)) console.log(`  archive officielle présente et conforme : ${archive}`);
  else {
    console.log(`  téléchargement de l'archive officielle (${(source.bytes / 1024 / 1024).toFixed(0)} Mio) : ${source.url}`);
    await download(source.url, archive, source);
    console.log(`  archive téléchargée et vérifiée : ${archive}`);
  }
  return archive;
}

async function fetchModelGithub(dir) {
  const archive = await officialArchive(MODEL_ARCHIVE);
  // Extraction des seuls fichiers voulus dans un dossier temporaire voisin, puis contrôle de chaque empreinte.
  const tmp = mkdtempSync(join(ENGINE, 'dl', 'extraction-'));
  try {
    const members = MODEL_FILES.map((f) => `${MODEL_ARCHIVE.folder}/${f.name}`);
    // Windows : bsdtar du système d'abord (le GNU tar de Git ou MSYS lit « C:\… » comme un hôte distant).
    const systemTar = process.platform === 'win32' && process.env.SystemRoot ? join(process.env.SystemRoot, 'System32', 'tar.exe') : null;
    const tar = systemTar && existsSync(systemTar) ? systemTar : 'tar';
    // Un « tar » qui ne lit pas bzip2 lui-même peut attendre sans fin : arrêté au bout de dix minutes.
    const r = spawnSync(tar, ['-xjf', archive, '-C', tmp, ...members], { stdio: 'inherit', timeout: 10 * 60_000 });
    if (r.status !== 0) throw new Error(`extraction impossible avec « tar » (code ${r.status ?? r.error?.message}) — réessayez avec --source=hf`);
    mkdirSync(dir, { recursive: true });
    for (const f of MODEL_FILES) {
      const from = join(tmp, MODEL_ARCHIVE.folder, f.name);
      const h = await sha256File(from);
      if (h !== f.sha256 || statSync(from).size !== f.bytes) throw new Error(`REFUSÉ ${f.name} extrait de l'archive : sha256 ${h} (attendu ${f.sha256})`);
      renameSync(from, join(dir, f.name));
      console.log(`  extrait et vérifié : ${join(dir, f.name)} — ${f.label}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Bibliothèque sans synthèse de la parole : extraite sans le `tar` du système, qui ne lit pas bzip2 partout (scripts/bzip2.mjs). */
async function fetchSherpaWindows() {
  const { library, folder } = SHERPA_WINDOWS;
  const dest = join(ENGINE_WINDOWS, library.name);
  if (await conforming(dest, library)) return console.log(`  présent et conforme : ${dest}`);
  const content = tarMember(bunzip2(readFileSync(await officialArchive(SHERPA_WINDOWS))), `${folder}/${library.name}`);
  const h = content && createHash('sha256').update(content).digest('hex');
  if (h !== library.sha256) throw new Error(`REFUSÉ ${library.name} de l'archive : sha256 ${h ?? 'absente'} (attendu ${library.sha256})`);
  mkdirSync(ENGINE_WINDOWS, { recursive: true });
  writeFileSync(dest, content);
  console.log(`  extrait et vérifié : ${dest}`);
}

export async function main(argv = process.argv.slice(2)) {
  const source = (argv.find((a) => a.startsWith('--source='))?.slice('--source='.length) ?? 'github').toLowerCase();
  const withModel = !argv.includes('--sans-modele');
  if (!['github', 'hf'].includes(source)) {
    console.error(`Source inconnue « ${source} » : github (défaut) ou hf.`);
    return 2;
  }
  try {
    await fetchVad();
    await fetchVoices();
    await fetchSherpaWindows();
    if (withModel) {
      const dir = join(ENGINE, 'models', 'whisper-small');
      if (await modelPresent(dir)) console.log('  modèle présent et conforme : models/whisper-small/');
      else if (source === 'hf') await fetchModelHf(dir);
      else await fetchModelGithub(dir);
    }
  } catch (e) {
    console.error(`\n${e instanceof Error ? e.message : e}`);
    console.error('Moteur local incomplet : la transcription locale sera refusée jusqu’à un nouvel essai.');
    return 1;
  }
  writeFileSync(join(ENGINE, 'THIRD_PARTY_NOTICES.txt'), NOTICES);
  console.log(`\nMoteur local prêt dans ${ENGINE}${withModel ? ' (modèle compris, non livré dans l’installateur — D-334)' : ' (sans modèle)'} ; avis : THIRD_PARTY_NOTICES.txt.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await main();
