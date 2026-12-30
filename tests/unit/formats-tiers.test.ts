/**
 * Fichiers d'essai tiers (décision du propriétaire R-44) : intacts (empreintes de `PROVENANCE.md`), accompagnés de leur
 * licence et de leur provenance, sans fichier non listé ; rangés sous `tests/` seulement (l'installateur ne reprend que
 * `dist/**` et `package.json`).
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LIBVISIO_SAMPLES, TIERS_DIR } from '../fixtures/formats/tiers';

const provenance = readFileSync(join(TIERS_DIR, 'PROVENANCE.md'), 'utf8');

describe('fichiers d’essai tiers repris sous licence libre (R-44)', () => {
  it('libvisio : chaque fichier listé dans PROVENANCE.md, empreinte identique (fichier intact), licence MPL 2.0 à côté, aucun fichier en plus', () => {
    const listed = [...provenance.matchAll(/^\| `([^`]+)` \|.*\| `([0-9a-f]{64})` \|$/gmu)].map((m) => ({ file: m[1]!, sha256: m[2]! }));
    expect(listed.map((l) => l.file).sort()).toEqual([...LIBVISIO_SAMPLES.map((s) => s.file), 'COPYING.MPL'].sort());
    for (const { file, sha256 } of listed) {
      expect(createHash('sha256').update(readFileSync(join(TIERS_DIR, file))).digest('hex'), file).toBe(sha256);
    }
    expect(readdirSync(TIERS_DIR).sort()).toEqual([...listed.map((l) => l.file), 'PROVENANCE.md'].sort());
    expect(readFileSync(join(TIERS_DIR, 'COPYING.MPL'), 'utf8')).toMatch(/^Mozilla Public License Version 2\.0/u);
    expect(provenance).toContain('49fb9d3a9d21d4374cad782925e48c577a41f5be');
    // Fins de ligne figées (sinon `core.autocrlf=true` sous Windows modifie COPYING.MPL et PROVENANCE.md, MC20-L-5).
    // Attribut propre au répertoire des fichiers tiers (fichier de L ; `.gitattributes` racine hors attribution).
    expect(readFileSync(join(TIERS_DIR, '..', '.gitattributes'), 'utf8')).toMatch(/^\*\* -text$/mu);
  });

  it('jamais dans le produit livré : configuration effective d’electron-builder (son propre chargeur) réduite à dist/** et package.json, sans autre voie d’inclusion (MC24-L-1)', async () => {
    // Configuration telle qu'electron-builder la lit : `electron-builder.yml`, ou la clé `build` de `package.json` qui la
    // remplace, après analyse YAML (clés échappées, tables en ligne, `#` dans une valeur) et fusion d'un `extends`.
    const { getConfig } = await import('app-builder-lib/out/util/config/config');
    const root = join(__dirname, '..', '..');
    const config = (await getConfig(root, null, null)) as unknown as Record<string, unknown>;
    // Le chargeur normalise la liste en un filtre unique.
    expect(config['files']).toEqual([{ filter: ['dist/**/*', '!dist/**/*.map', 'package.json'] }]);
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
    expect(pkg['build'], 'clé build de package.json').toBeUndefined();
    // `extraResources` : transcription, Access, passerelle/sondes ODB et module SQLite chiffrant (D-315), liste exhaustive des
    // seules ressources hors asar autorisées (modèles, worker, runtime sherpa-onnx — aucun fichier d'essai possible).
    const ALLOWED_EXTRA = new Set(['build/sheetjs', 'build/one/linux-x64', 'build/engine', 'build/engine-complet', 'dist/stt-worker.js', 'build/access', 'resources/odb', 'scripts/odb/project_os_odb.py', 'node_modules/sherpa-onnx-node', 'node_modules/sherpa-onnx-win-x64', 'resources/dictionaries', 'node_modules/better-sqlite3-multiple-ciphers/prebuilds/win32-x64.node', 'node_modules/better-sqlite3-multiple-ciphers/prebuilds/linux-x64.node', 'node_modules/@koromix/koffi-win32-x64/win32_x64/koffi.node', 'build/one/win32-x64', 'build/java/win32-x64', 'build/java/linux-x64', 'build/mpp', 'resources/mpp/REMPLACER-MPXJ.txt', 'build/engine-windows', 'resources/LOGICIELS-LIBRES.txt', 'dist/THIRD_PARTY_NOTICES.txt', 'dist/LICENCE-PROJECT-OS.txt', 'dist/composants.cdx.json']);
    const extras: unknown[] = [];
    const collectExtras = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(collectExtras);
      else if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) if (k === 'extraResources') extras.push(v); else collectExtras(v);
      }
    };
    collectExtras(config);
    const extraFroms = extras.flat().map((e) => (e && typeof e === 'object' ? (e as Record<string, unknown>)['from'] : null));
    expect(extraFroms.every((f) => typeof f === 'string' && ALLOWED_EXTRA.has(f)), JSON.stringify(extraFroms)).toBe(true);
    const formats = extras.flat().filter((e) => e && typeof e === 'object' && ['build/sheetjs', 'build/one/linux-x64'].includes(String((e as Record<string, unknown>)['from'])));
    expect(formats).toEqual([
      { from: 'build/sheetjs', to: 'sheetjs', filter: ['xlsx.mjs', 'worker.mjs', 'component.json', 'LICENSE', 'THIRD_PARTY_NOTICES.txt', 'provenance.json'] },
      { from: 'build/one/linux-x64', to: 'one/linux-x64', filter: ['**/*'] },
    ]);
    // D-341 : lecteur OneNote de Windows et runtime Java réduit, dossiers préparés par les scripts (aucun fichier d'essai).
    const d341 = extras.flat().filter((e) => e && typeof e === 'object' && ['build/one/win32-x64', 'build/java/win32-x64', 'build/java/linux-x64'].includes(String((e as Record<string, unknown>)['from'])));
    expect(d341).toEqual([
      { from: 'build/java/win32-x64', to: 'java' },
      { from: 'build/one/win32-x64', to: 'one/win32-x64', filter: ['**/*'] },
      { from: 'build/java/linux-x64', to: 'java' },
    ]);
    // Installateur complet (D-334) : seuls les trois fichiers du modèle Whisper, jamais d'autre fichier du dossier préparé.
    const complet = extras.flat().filter((e) => e && typeof e === 'object' && (e as Record<string, unknown>)['from'] === 'build/engine-complet');
    expect(complet).toEqual([{ from: 'build/engine-complet', to: 'engine', filter: ['models/whisper-small/*.onnx', 'models/whisper-small/*.txt'] }]);
    // Lecteur .mpp (D-341) : fichiers nommés un à un (aucun échantillon de build/mpp-echantillons ni dossier d'essai).
    const mpp = extras.flat().filter((e) => e && typeof e === 'object' && ['build/mpp', 'resources/mpp/REMPLACER-MPXJ.txt'].includes(String((e as Record<string, unknown>)['from'])));
    expect(mpp).toEqual([
      { from: 'build/mpp', to: 'mpp', filter: ['project-os-mpp.jar', 'component.json', 'lib/*.jar', 'sources/mpxj-16.11.0-sources.jar', 'src/ProjectOsMpp.java', 'LICENSE-LGPL-2.1.txt', 'LICENSE-APACHE-2.0-POI.txt', 'NOTICE-POI.txt', 'THIRD_PARTY_NOTICES.txt'] },
      { from: 'resources/mpp/REMPLACER-MPXJ.txt', to: 'mpp/REMPLACER-MPXJ.txt' },
    ]);
    // Moteur de transcription Windows : bibliothèque du paquet npm (avec eSpeak NG, GPL) écartée, construction officielle sans
    // synthèse de la parole à sa place ; LibreOffice n'est plus livré (choix du propriétaire du 2026-12-22).
    const sherpa = extras.flat().filter((e) => e && typeof e === 'object' && ['node_modules/sherpa-onnx-win-x64', 'build/engine-windows'].includes(String((e as Record<string, unknown>)['from'])));
    expect(sherpa).toEqual([
      { from: 'node_modules/sherpa-onnx-win-x64', to: 'engine/node_modules/sherpa-onnx-win-x64', filter: ['**/*', '!sherpa-onnx-c-api.dll', '!sherpa-onnx-cxx-api.dll'] },
      { from: 'build/engine-windows', to: 'engine/node_modules/sherpa-onnx-win-x64', filter: ['sherpa-onnx-c-api.dll'] },
    ]);
    const access = extras.flat().filter((e) => e && typeof e === 'object' && (e as Record<string, unknown>)['from'] === 'build/access');
    expect(access).toEqual([{ from: 'build/access', to: 'access', filter: ['jackcess-5.0.3.jar', 'project-os-access.jar', 'component.json', 'LICENSE-2.0.txt', 'THIRD_PARTY_NOTICES.txt'] }]);
    const odb = extras.flat().filter((e) => e && typeof e === 'object' && ['resources/odb', 'scripts/odb/project_os_odb.py'].includes(String((e as Record<string, unknown>)['from'])));
    expect(odb).toEqual([
      { from: 'resources/odb', to: 'odb', filter: ['component.json', 'probes/hsqldb.odb', 'probes/firebird.odb'] },
      { from: 'scripts/odb/project_os_odb.py', to: 'odb/project_os_odb.py' },
    ]);
    // Toute autre clé d'inclusion, à n'importe quelle profondeur (plateformes `win`, `linux`, `nsis`…) : refusée.
    const FORBIDDEN = new Set(['files', 'extraFiles', 'asarUnpack', 'extraMetadata', 'extends']);
    const found: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (Array.isArray(value)) value.forEach((v, k) => walk(v, `${path}[${k}]`));
      else if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) {
          if (FORBIDDEN.has(k) && path !== '') found.push(`${path}.${k}`);
          else if (FORBIDDEN.has(k) && k !== 'files') found.push(k);
          walk(v, path ? `${path}.${k}` : k);
        }
      }
    };
    walk(config, '');
    expect(found).toEqual([]);
    expect(JSON.stringify(config)).not.toMatch(/tests\/|fixtures|tiers/u);
  });
});
