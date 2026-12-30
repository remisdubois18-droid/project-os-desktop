/**
 * Fichier à ajouter dans l'application Claude (`.mcpb`, D-742) : une archive avec un manifeste et le programme `claude-bridge`. Il porte le numéro de
 * l'adresse locale, jamais le code : Claude le demande à la personne à l'ajout et le garde dans le coffre du système.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PosError } from '../../../../core/contracts/errors';
import { READ_TOOLS } from '../../../../core/providers/reading/tools';
import { ZipWriter } from '../../../util/zip';

/** Construit par `scripts/build.mjs`, à côté de la partie locale ; cherché au moment de servir, jamais au chargement. */
const builtBridge = (): string => join(__dirname, 'claude-bridge.js');
let bridgeFile: string | null = null;
export function setBridgeFileForTests(path: string): void {
  bridgeFile = path;
}

/** Version acceptée par un manifeste : trois nombres. */
const manifestVersion = (v: string): string => /^\d+\.\d+\.\d+/.exec(v)?.[0] ?? '0.0.0';

export function claudeManifest(port: number, appVersion: string): Record<string, unknown> {
  return {
    manifest_version: '0.3',
    name: 'project-os',
    display_name: 'Project OS',
    version: manifestVersion(appVersion),
    description: 'Lit les projets ouverts à Claude dans Project OS sur cet ordinateur et, si vous le permettez, vous propose des changements à accepter.',
    author: { name: 'Project OS' },
    server: {
      type: 'node',
      entry_point: 'server/index.js',
      mcp_config: {
        command: 'node',
        args: ['${__dirname}/server/index.js'],
        env: { PROJECT_OS_PORT: String(port), PROJECT_OS_VERSION: manifestVersion(appVersion), PROJECT_OS_CODE: '${user_config.code}' },
      },
    },
    tools: READ_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    user_config: {
      code: { type: 'string', title: 'Code de Project OS', description: 'Dans Project OS : Paramètres, « Lecture par une IA », « Copier le code ».', sensitive: true, required: true },
    },
    compatibility: { platforms: ['win32', 'darwin', 'linux'], runtimes: { node: '>=18.0.0' } },
  };
}

export function claudeFile(port: number, appVersion: string): Buffer {
  let program: Buffer;
  try {
    program = readFileSync(bridgeFile ?? builtBridge());
  } catch {
    throw new PosError('UNSUPPORTED', 'Le programme à donner à Claude manque dans cette installation de Project OS. Réinstallez l’application.');
  }
  const zip = ZipWriter.inMemory();
  zip.add('manifest.json', Buffer.from(JSON.stringify(claudeManifest(port, appVersion), null, 2), 'utf8'));
  zip.add('server/index.js', program);
  zip.finish();
  return zip.bytes();
}
