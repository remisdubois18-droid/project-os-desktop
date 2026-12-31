/**
 * Parties de Chromium sous licence GNU LGPL ou Mozilla MPL (D-1434), nommées dans `resources/LOGICIELS-LIBRES.txt` et dans la
 * liste des composants livrés. `LICENSES.chromium.html` les cite toutes, mais pour tous les systèmes à la fois : le tri entre
 * « dans la version Windows » et « pour un autre système » a été fait sur la version Windows officielle d'Electron 44.13.3
 * (textes présents dans `electron.exe` et `resources.pak`) et sur les fichiers de construction de Chromium 152.0.7977.169.
 *
 * L'essai `chromium-parties-d1434` relit la liste d'Electron installé : une partie nouvelle ou disparue le rend rouge, et doit
 * être rangée ici après avoir regardé si elle entre dans la version Windows.
 */

/**
 * Version de Chromium pour laquelle le tri et les adresses ci-dessous ont été relevés. À une montée d'Electron : relire le tri,
 * la révision d'Eigen (`src/third_party/eigen3/src` du fichier DEPS de Chromium) et la version d'axe-core (écrite en tête de
 * son texte, dans `resources.pak`), puis changer cette version.
 */
export const REVIEWED_CHROMIUM = '152.0.7977.169';
const EIGEN_REVISION = 'd53ac33805ba0a23fa139adaf24227fb6707e6fa';
const AXE_VERSION = '4.12.1';

const SOURCES = 'https://chromium.googlesource.com';
const src = (path) => `${SOURCES}/chromium/src/+/refs/tags/${REVIEWED_CHROMIUM}/${path}`;

/** `name` : nom donné dans l'avis livré. `titles` : noms exacts dans LICENSES.chromium.html. FFmpeg est déclaré à part. */
export const CHROMIUM_WINDOWS_PARTS = [
  { name: 'WebKit (Blink)', titles: ['WebKit'], license: 'BSD-2-Clause AND LGPL-2.0-or-later AND LGPL-2.1-or-later', role: 'Affichage des pages, partie reprise de WebKit et de KHTML.', source: src('third_party/blink') },
  {
    name: 'symphonia',
    titles: ['symphonia', 'symphonia-bundle-flac', 'symphonia-bundle-mp3', 'symphonia-codec-pcm', 'symphonia-codec-vorbis', 'symphonia-common', 'symphonia-core', 'symphonia-metadata'],
    license: 'MPL-2.0',
    role: 'Lecture des sons (FLAC, MP3, PCM, Vorbis).',
    source: src('third_party/rust/chromium_crates_io/vendor'),
  },
  { name: 'hunspell', titles: ['hunspell'], license: 'MPL-1.1', role: 'Correcteur d’orthographe.', source: src('third_party/hunspell') },
  { name: 'Eigen', titles: ['Eigen'], license: 'MPL-2.0', role: 'Calcul sur des tableaux de nombres.', source: `${SOURCES}/external/gitlab.com/libeigen/eigen.git/+/${EIGEN_REVISION}` },
  { name: 'NSPR', titles: ['Netscape Portable Runtime (NSPR)'], license: 'MPL-2.0', role: 'Lecture des dates (code de Mozilla).', source: src('base/third_party/nspr') },
  { name: 'Mozilla Windows Cert code', titles: ['Mozilla Windows Cert code'], license: 'MPL-2.0', role: 'Lecture des certificats de Windows (code de Mozilla).', source: src('net/third_party/mozilla_win') },
  { name: 'url_parse', titles: ['url_parse'], license: 'BSD-3-Clause AND MPL-1.1', role: 'Lecture des adresses (code de Mozilla).', source: src('url/third_party/mozilla') },
  { name: 'ISimpleDOM', titles: ['ISimpleDOM COM interfaces for accessibility'], license: 'MPL-1.1', role: 'Interfaces pour les lecteurs d’écran (code de Mozilla).', source: src('third_party/isimpledom') },
  { name: 'axe-core', titles: ['AXE-CORE Accessibility Audit'], license: 'MPL-2.0', role: 'Contrôle d’accessibilité, dans les outils de développement.', version: AXE_VERSION, source: `https://github.com/dequelabs/axe-core/tree/v${AXE_VERSION}` },
];

/** Déjà nommé à part dans l'avis et dans la liste des composants (`ffmpeg.dll`, D-361). */
export const CHROMIUM_NAMED_ELSEWHERE = ['ffmpeg'];

/** Citées par LICENSES.chromium.html pour un autre système, ou jamais livrées avec Electron pour Windows. */
export const CHROMIUM_NOT_IN_WINDOWS = {
  // Linux et ChromeOS (`use_nss_certs`, sons, clavier et affichage de ces systèmes).
  linux: ['glibc', 'gtk', 'libsecret', 'Mozilla Personal Security Manager', 'plasma-wayland-protocols', 'Speech Dispatcher', 'v4l-utils'],
  // ChromeOS : plage braille.
  chromeos: ['Braille Translation Library', 'libbrlapi'],
  // macOS : `services/device/usb/BUILD.gn` ne le prend que pour ce système.
  mac: ['libusbx'],
  // Téléchargés à part par Chrome (nos dictionnaires sont nommés à part dans l'avis).
  separate: ['hunspell dictionaries', 'hyphenation-patterns', 'ScreenAI Library'],
  // Aucun texte de gRPC dans `electron.exe`.
  absent: ['grpc'],
};

/** Leur texte cite la LGPL ou la MPL, sans que leur code soit sous cette licence. */
export const CHROMIUM_MENTIONS_ONLY = ['Checker Qual', 'DirectX-Shader-Compiler'];

/** Parties d'un système Android : leur adresse suffit à les reconnaître. */
const ANDROID = /^https?:\/\/(?:dl\.google\.com\/dl\/android|developer\.android\.com)\//;

/** Noms des parties dont le texte cite la LGPL ou la MPL, lus dans LICENSES.chromium.html, sans celles d'Android. */
export function reciprocalTitles(html) {
  const out = [];
  for (const product of html.split('<div class="product">').slice(1)) {
    const title = /class="title">([\s\S]*?)<\/span>/.exec(product)?.[1]?.trim();
    const homepage = /class="homepage"><a href="(.*?)"/.exec(product)?.[1] ?? '';
    if (!title || ANDROID.test(homepage)) continue;
    if (/(?:lesser|library) general public licen[sc]e|mozilla public licen[sc]e|\b(?:LGPL|MPL)\b/i.test(product.replace(/[\s*]+/g, ' '))) out.push(title);
  }
  return out;
}
