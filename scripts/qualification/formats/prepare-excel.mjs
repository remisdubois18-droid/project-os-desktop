/**
 * Préparation des cas de la recette Excel/XLSB (FMT.recette-excel-vm), depuis le dépôt extrait et ses dépendances
 * verrouillées déjà installées. Aucun téléchargement. Usage :
 *   node scripts/qualification/formats/prepare-excel.mjs --out <dossier neuf hors du dépôt> --source-sha <commit exact>
 * Sortie : une ligne JSON (`SYNTHETIC_INPUTS_PREPARED`, `manifestSha256`) ; tout échec : code 3, diagnostic fermé.
 */
import { mkdtempSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { validateManifest } from './excel-contract.mjs';
import { attestSource, outsideOutput, publishPreparedCases } from './export-publication.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2), values = Object.create(null);
let temporary, producer;
try {
  for (let i = 0; i < args.length; i += 2) {
    if (!['--out', '--source-sha'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--') || Object.hasOwn(values, args[i])) throw new Error();
    values[args[i]] = args[i + 1];
  }
  if (Object.keys(values).length !== 2 || !/^[0-9a-f]{40}$/.test(values['--source-sha'])) throw new Error();
  const output = outsideOutput(root, values['--out']);
  const snapshot = attestSource(root, values['--source-sha']);
  const verifiedSha = snapshot.sourceSha;
  const recheckSource = () => {
    if (JSON.stringify(attestSource(root, verifiedSha)) !== JSON.stringify(snapshot)) throw new Error();
  };
  const run = (file, argv) => execFileSync(file, argv, { cwd: root, timeout: 120000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  // Échoue si la dépendance existante manque, plutôt que d'installer une autre version par npm.
  const compiler = await import(pathToFileURL(join(root, 'node_modules/esbuild/lib/main.js')).href);
  // Producteur regroupé en mémoire et chargé depuis une URL data: : aucun code écrit sur le disque, et `removeTreeSync`
  // du produit est disponible AVANT la création du dossier temporaire, qu'il retire seul (TECH.retrait-lecture-seule).
  const built = await compiler.build({ entryPoints: [join(root, 'scripts/qualification/formats/prepare-excel-cases.ts')],
    bundle: true, platform: 'node', format: 'esm', target: 'node22', write: false, logLevel: 'silent' });
  if (built.outputFiles?.length !== 1) throw new Error();
  producer = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].contents).toString('base64')}`);
  if (typeof producer.produce !== 'function' || typeof producer.removeTreeSync !== 'function') throw new Error();
  temporary = mkdtempSync(join(tmpdir(), 'pos-excel-preparation-'));
  const component = join(temporary, 'component');
  run(process.execPath, [join(root, 'scripts/sheetjs/prepare.mjs'), component]);
  const stage = join(temporary, 'cases'); mkdirSync(stage, { mode: 0o700 });
  const manifest = validateManifest(await producer.produce(root, stage, component, temporary, verifiedSha));
  const published = publishPreparedCases(stage, output, manifest, recheckSource);
  process.stdout.write(JSON.stringify({ status: 'SYNTHETIC_INPUTS_PREPARED', sourceSha: verifiedSha,
    ...published, excelExecuted: false, productWindowsQualified: false }) + '\n');
} catch {
  process.stderr.write('FORMAT_SYNTHETIC_PREPARATION_FAILED\n'); process.exitCode = 3;
} finally {
  // Seulement notre propre dossier de préparation, tout juste créé (cas exportés en 0o400, soit l'attribut lecture seule
  // sous Windows) : `removeTreeSync` du produit, jamais `rmSync`. Jamais une sortie précédente, jamais un PID par son nom.
  // Refus passagers (antivirus, poignée d'un processus fils pas encore relâchée) repris comme `removeWorkDirectory` :
  // mêmes codes, 8 essais espacés de 50 ms × n.
  if (temporary) {
    for (let attempt = 1; ; attempt++) {
      try { producer.removeTreeSync(temporary); break; } catch (error) {
        if (attempt >= 8 || !['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY'].includes(error?.code)) {
          process.stderr.write('FORMAT_PREPARATION_CLEANUP_FAILED\n'); process.exitCode = 3; break;
        }
        await new Promise(done => setTimeout(done, 50 * attempt));
      }
    }
  }
}
