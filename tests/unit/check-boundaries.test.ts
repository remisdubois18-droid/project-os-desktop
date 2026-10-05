/**
 * Frontières d'architecture (`scripts/check-boundaries.mjs`, coordination) : exception nominative de l'isolement des
 * modules backend (`docs/CONTRACTS.md` §9.1 point 8 ; revue MC36-C-5) limitée au couple de fichiers et aux seuls noms
 * permis, par `import { … }` ; tout autre import entre modules reste refusé. Le script est lancé sur un arbre `src/`
 * témoin.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/check-boundaries.mjs');
let root: string | null = null;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = null;
});

function check(files: Record<string, string>): { status: number | null; out: string } {
  root = mkdtempSync(join(tmpdir(), 'frontieres-'));
  const all = { 'src/backend/modules/sync/station.ts': 'export function retiredStationEventRanges() { return []; }\n', ...files };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const AUDIT = 'src/backend/modules/backup/audit.ts';

describe('frontières : exception nominative audit.ts → sync/station.ts', () => {
  it('import des seuls noms permis : accepté (type compris, sur plusieurs lignes)', () => {
    expect(check({ [AUDIT]: "import { retiredStationEventRanges } from '../sync/station';\n" }).status).toBe(0);
    expect(check({ [AUDIT]: "import {\n  retiredStationEventRanges,\n  type RetiredStationEventRange,\n} from '../sync/station';\n" }).status).toBe(0);
  });

  it.each([
    ['un autre nom du même fichier', "import { removeStationData } from '../sync/station';\n"],
    ['un nom permis et un autre', "import { retiredStationEventRanges, removeStationData } from '../sync/station';\n"],
    ['import de tout le fichier', "import * as station from '../sync/station';\n"],
    ['réexportation', "export * from '../sync/station';\n"],
    ['réexportation nommée', "export { retiredStationEventRanges } from '../sync/station';\n"],
    ['un autre fichier de sync', "import { retiredStationEventRanges } from '../sync/service';\n"],
    ['le module sync entier', "import { retiredStationEventRanges } from '../sync';\n"],
  ])('%s : refusé', (_label, text) => {
    const r = check({ [AUDIT]: text });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/le module backend « backup » ne peut pas importer « sync »/);
  });

  it('un autre fichier de backup qui importe le nom permis : refusé', () => {
    const r = check({ 'src/backend/modules/backup/index.ts': "import { retiredStationEventRanges } from '../sync/station';\n" });
    expect(r.status).toBe(1);
  });
});

describe('frontières : magasin des contenus construit par backend-app.ts seul (revues MC48-K-13, MC51-BR-2)', () => {
  const STORE = { 'src/backend/content-store/store.ts': "import { join } from 'node:path';\nexport class WorkspaceContentStore { p = join('a'); }\n" };
  it.each([
    ['backend-app.ts', 'src/backend/app/backend-app.ts', "import { WorkspaceContentStore } from '../content-store/store';\n"],
    ['un fichier du magasin lui-même', 'src/backend/content-store/autre.ts', "import { WorkspaceContentStore } from './store';\n"],
  ])('%s : accepté', (_label, path, text) => {
    expect(check({ ...STORE, [path]: text }).status).toBe(0);
  });

  it.each([
    ['un module backend', 'src/backend/modules/sync/x.ts', "import { WorkspaceContentStore } from '../../content-store/store';\n"],
    ['un autre fichier de backend/app', 'src/backend/app/autre.ts', "import { WorkspaceContentStore } from '../content-store/store';\n"],
    ['la couche main', 'src/main/x.ts', "import { WorkspaceContentStore } from '../backend/content-store/store';\n"],
  ])('%s : refusé', (_label, path, text) => {
    const r = check({ ...STORE, [path]: text });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/seul backend\/app\/backend-app\.ts construit le magasin des contenus/);
  });
});

describe('frontières : texte du guide lu par l’Aide (U-14, moment C MC73)', () => {
  const GUIDE = { 'docs/guide/etats.md': '# États\n', 'docs/guide/images/x.md': '# x\n', 'docs/ergonomie/TON.md': '# Ton\n' };
  const HELP = 'src/renderer/features/help/HelpPage.tsx';
  it.each([
    ['import par défaut avec ?raw', "import etats from '../../../../docs/guide/etats.md?raw';\n"],
    ['import dynamique avec ?raw', "const t = import('../../../../docs/guide/etats.md?raw');\n"],
  ])('%s depuis features/help : accepté', (_label, text) => {
    expect(check({ ...GUIDE, [HELP]: text }).status).toBe(0);
  });

  it.each([
    ['sans ?raw', HELP, "import etats from '../../../../docs/guide/etats.md';\n"],
    ['un autre module d’interface', 'src/renderer/features/projects/x.tsx', "import etats from '../../../../docs/guide/etats.md?raw';\n"],
    ['le shell', 'src/renderer/shell/x.tsx', "import etats from '../../../docs/guide/etats.md?raw';\n"],
    ['un sous-dossier du guide', HELP, "import x from '../../../../docs/guide/images/x.md?raw';\n"],
    ['un autre dossier de docs', HELP, "import t from '../../../../docs/ergonomie/TON.md?raw';\n"],
    ['un fichier de code du guide', HELP, "import v from '../../../../docs/guide/verifier-guide.mjs?raw';\n"],
    ['la couche backend', 'src/backend/modules/ui/x.ts', "import etats from '../../../../docs/guide/etats.md?raw';\n"],
  ])('%s : refusé', (_label, path, text) => {
    const r = check({ ...GUIDE, [path]: text });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/ne peut pas importer/);
  });
});
