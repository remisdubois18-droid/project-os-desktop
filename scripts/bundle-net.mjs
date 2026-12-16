// Contrôle après regroupement (revues Q23-3, Q23B-1 à Q23B-3 du pré-câblage Q-23), utilisé par `scripts/build.mjs`.
// Pour chaque fichier réellement regroupé (métadonnées d'esbuild, graphe de Vite) :
//   - un paquet de node_modules doit appartenir à la fermeture des composants distribués, sous licence permissive ;
//   - un import direct depuis `src/` doit être permis à la couche de l'importateur (`LAYER_EXTERNAL`) ou, pour une
//     bibliothèque à portée, au fichier importateur (`SCOPED_EXTERNAL`) ;
// quelle que soit la forme d'import (gabarit, chaîne qui masque un commentaire…). Les paquets regroupés alimentent
// l'avis de licence (`noticesText`).
import { realpathSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { LAYER_EXTERNAL, SCOPED_EXTERNAL } from './dependency-scopes.mjs';
import { licenceAcceptee, packageDirOfPath, packageOfPath } from './licences-lib.mjs';

/**
 * @param {Map<string, {name: string, version: string, license: string, dir: string}>} shipped fermeture, par dossier réel
 * @param {{ srcRoot?: string, realpath?: (p: string) => string }} [options]
 */
export function createBundleNet(shipped, { srcRoot = resolve('src'), realpath = realpathSync } = {}) {
  const bundled = new Map();
  const problems = new Set();
  function seen(importer, imported) {
    const abs = resolve(imported.split('?')[0]);
    const name = packageOfPath(abs);
    if (!name) return;
    const dir = realpath(packageDirOfPath(abs));
    const entry = shipped.get(dir);
    if (!entry) problems.add(`paquet regroupé hors des composants distribués (scripts/licences-lib.mjs) : ${name} (${relative('.', dir)})`);
    else if (!licenceAcceptee(name, entry.license)) problems.add(`paquet regroupé sans licence permissive : ${name} — ${entry.license}`);
    else bundled.set(dir, entry);
    if (!importer) return;
    const from = relative(srcRoot, resolve(importer.split('?')[0]));
    if (from.startsWith('..')) return;
    const file = from.split(sep).join('/');
    const layer = file.split('/')[0];
    const scoped = SCOPED_EXTERNAL.find((e) => e.pkg === name);
    if (scoped) {
      if (!scoped.allows(file)) problems.add(`src/${file} : « ${name} » n'est permis que dans ${scoped.where} (décision Q-23)`);
    } else if (!(LAYER_EXTERNAL[layer] ?? []).some((re) => re.test(name))) {
      problems.add(`src/${file} : paquet « ${name} » non autorisé dans la couche « ${layer} » (docs/ARCHITECTURE.md §2)`);
    }
  }
  return {
    bundled,
    problems,
    seen,
    /** Métadonnées d'un regroupement esbuild (`metafile: true`). */
    checkMetafile(metafile) {
      for (const [input, info] of Object.entries(metafile.inputs)) {
        seen(null, input);
        for (const imp of info.imports) if (!imp.external) seen(input, imp.path);
      }
    },
    /** Greffon Vite : graphe des modules du regroupement de l'interface. */
    vitePlugin: {
      name: 'project-os-paquets-regroupes',
      apply: 'build',
      generateBundle() {
        for (const id of this.getModuleIds()) {
          if (id.startsWith('\0')) continue;
          seen(null, id);
          for (const imp of this.getModuleInfo(id)?.importedIds ?? []) if (!imp.startsWith('\0')) seen(id, imp);
        }
      },
    },
  };
}
