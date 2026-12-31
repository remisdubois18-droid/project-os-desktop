// Logiciels contenus dans un paquet npm livré (D-1520). pdf.js, par exemple, est publié déjà assemblé : son paquet renferme
// d'autres logiciels libres, qu'aucun `package.json` ne nomme et que `package-lock.json` ignore.
//
// Ils se lisent dans les cartes de sources (`.map`), qui citent chaque fichier d'origine. `scripts/build.mjs` relit celles de
// dist/ et celle de chaque fichier de paquet qu'elles citent : la carte de l'interface s'arrête au fichier déjà assemblé.
// Un logiciel ni regroupé, ni déclaré ici arrête la construction. Un fichier sans carte n'en dit rien.

/**
 * `at` : version du paquet dont le contenu a été relevé ; une montée arrête la construction jusqu'au nouveau relevé.
 * `mark` : dossier du logiciel dans les cartes de sources du paquet. `notice` : `scripts/components/notices/`.
 */
export const PACKAGE_CONTENTS = {
  '@dagrejs/dagre': {
    at: '3.1.5',
    parts: [{ mark: 'node_modules/@dagrejs/graphlib', name: '@dagrejs/graphlib', version: '4.1.0', license: 'MIT', notice: 'graphlib.txt', role: 'Contenu dans dagre, pour ranger les schémas.' }],
    elsewhere: [],
  },
  'pdfjs-dist': {
    at: '6.5.438',
    parts: [
      { mark: 'node_modules/core-js', name: 'core-js', version: '3.51.0', license: 'MIT', notice: 'core-js.txt', role: 'Contenu dans pdf.js, pour lire le texte des PDF.' },
      { mark: 'external/brotli', name: 'Brotli (décodeur)', version: 'pdf.js', license: 'MIT', notice: 'brotli.txt', role: 'Contenu dans pdf.js : images et textes compressés des PDF.' },
      { mark: 'external/qcms', name: 'qcms', version: 'pdf.js', license: 'MIT', notice: 'qcms.txt', role: 'Contenu dans pdf.js : code qui appelle ce convertisseur de couleurs, lui-même non livré.' },
    ],
    /** Déclarés à part, avec leur fichier (`SCAN_COMPONENTS`, `scripts/composants-livres.mjs`). */
    elsewhere: ['external/jbig2', 'external/openjpeg'],
  },
};

/** Logiciels contenus dans un paquet ; refuse une version du paquet dont le contenu n'a pas été relevé. */
export function contentsOf(name, version) {
  const known = PACKAGE_CONTENTS[name];
  if (!known) return [];
  if (known.at !== version) throw new Error(`${name} ${version} : les logiciels qu’il contient ont été relevés pour ${known.at}. Les relire dans ses cartes de sources (scripts/contenus-paquets.mjs).`);
  return known.parts;
}

/** Dossier d'un logiciel cité par une source d'une carte : `node_modules/<paquet>` ou, dans un paquet déjà assemblé, `external/<nom>`. */
export function contentMark(source) {
  const at = source.lastIndexOf('node_modules/');
  if (at >= 0) return /^node_modules\/(?:@[^/]+\/)?[^/]+/.exec(source.slice(at))?.[0] ?? null;
  return /^webpack:\/\/.*?\/(external\/[^/]+)\//.exec(source)?.[1] ?? null;
}

/**
 * Logiciels cités par des cartes de sources, ni regroupés (`bundled` : noms des paquets), ni déclarés ci-dessus ; vide : rien d'oublié.
 * @param {Iterable<string>} sources
 * @param {Iterable<string>} bundled
 */
export function undeclaredContents(sources, bundled) {
  const known = new Set([...bundled].map((name) => `node_modules/${name}`));
  for (const p of Object.values(PACKAGE_CONTENTS)) for (const m of [...p.parts.map((x) => x.mark), ...p.elsewhere]) known.add(m);
  const missing = new Set();
  for (const s of sources) {
    const mark = contentMark(s);
    if (mark && !known.has(mark)) missing.add(mark);
  }
  return [...missing].sort();
}
