/**
 * Frontières d'architecture (`scripts/check-boundaries.mjs`, coordination) : exception nominative de l'isolement des
 * modules backend (`docs/CONTRACTS.md` §9.1 point 8 ; revue MC36-C-5) limitée au couple de fichiers et aux seuls noms
 * permis, par `import { … }` ; tout autre import entre modules reste refusé ; une exception morte (fichier absent,
 * passage ou nom plus emprunté) fait échouer le contrôle (ARCH-N03). Le script est lancé sur un arbre `src/` témoin.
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

type Exception = { from: string; to: string; names: string[] };
/** Exception témoin (l'exception réelle audit.ts → sync/station.ts a disparu avec le mode équipe, D-313). */
const STATION: Exception = { from: 'backend/modules/backup/audit.ts', to: 'backend/modules/sync/station.ts', names: ['retiredStationEventRanges', 'RetiredStationEventRange'] };

/** Lance le script sur un arbre témoin, avec la liste d'exceptions donnée (aucune par défaut : celles du dépôt visent ses fichiers). */
function check(files: Record<string, string>, exceptions: Exception[] = []): { status: number | null; out: string } {
  root = mkdtempSync(join(tmpdir(), 'frontieres-'));
  const all = { 'src/backend/modules/sync/station.ts': 'export function retiredStationEventRanges() { return []; }\n', ...files };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  writeFileSync(join(root, 'exceptions.json'), JSON.stringify(exceptions));
  const r = spawnSync(process.execPath, [SCRIPT, '--exceptions', join(root, 'exceptions.json')], { cwd: root, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const AUDIT = 'src/backend/modules/backup/audit.ts';

describe('frontières : exception nominative audit.ts → sync/station.ts', () => {
  it('import des seuls noms permis : accepté (type compris, sur plusieurs lignes)', () => {
    expect(check({ [AUDIT]: "import { retiredStationEventRanges, type RetiredStationEventRange } from '../sync/station';\n" }, [STATION]).status).toBe(0);
    expect(check({ [AUDIT]: "import {\n  retiredStationEventRanges,\n  type RetiredStationEventRange,\n} from '../sync/station';\n" }, [STATION]).status).toBe(0);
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
    const r = check({ [AUDIT]: text }, [STATION]);
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/le module backend « backup » ne peut pas importer « sync »/);
  });

  it('un autre fichier de backup qui importe le nom permis : refusé', () => {
    const r = check({ 'src/backend/modules/backup/index.ts': "import { retiredStationEventRanges } from '../sync/station';\n" }, [STATION]);
    expect(r.status).toBe(1);
  });
});

describe('frontières : une exception morte fait échouer le contrôle (ARCH-N03, D-426)', () => {
  it('fichier visé absent : refusé, avec le fichier manquant', () => {
    const r = check({ 'src/core/a.ts': 'export const a = 1;\n' }, [{ ...STATION, to: 'backend/modules/sync/scopes.ts' }]);
    expect(r.status).toBe(1);
    expect(r.out).toContain('exception backend/modules/backup/audit.ts → backend/modules/sync/scopes.ts : fichier absent (backend/modules/backup/audit.ts, backend/modules/sync/scopes.ts)');
  });

  it('fichiers présents mais plus aucun import : refusé', () => {
    const r = check({ [AUDIT]: 'export const rien = 1;\n' }, [STATION]);
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/plus aucun import ne s'en sert/);
  });

  it('un nom permis que plus rien n’importe : refusé, avec ce nom', () => {
    const r = check({ [AUDIT]: "import { retiredStationEventRanges } from '../sync/station';\n" }, [STATION]);
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/nom\(s\) permis jamais importé\(s\) \(RetiredStationEventRange\)/);
  });

  it('la liste du dépôt ne garde que des passages empruntés', () => {
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
    expect(`${r.stdout}${r.stderr}`).toContain('Frontières d’architecture : conformes.');
    expect(r.status).toBe(0);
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
  const GUIDE = { 'docs/guide/etats.md': '# États\n', 'docs/guide/images/x.md': '# x\n', 'docs/guide/studio/README.md': '# Studio\n', 'docs/exploitation/microsoft-365-dsi.md': '# M\n', 'docs/exploitation/REMISE.md': '# R\n', 'docs/ergonomie/TON.md': '# Ton\n' };
  const HELP = 'src/renderer/features/help/HelpPage.tsx';
  it.each([
    ['import par défaut avec ?raw', "import etats from '../../../../docs/guide/etats.md?raw';\n"],
    ['import dynamique avec ?raw', "const t = import('../../../../docs/guide/etats.md?raw');\n"],
    ['guide du Studio', "import s from '../../../../docs/guide/studio/README.md?raw';\n"],
    ['fiche pour le service informatique', "import m from '../../../../docs/exploitation/microsoft-365-dsi.md?raw';\n"],
    ['images du guide', "const i = import.meta.glob<string>('../../../../docs/guide/images/*.webp', { eager: true, query: '?url', import: 'default' });\n"],
  ])('%s depuis features/help : accepté', (_label, text) => {
    expect(check({ ...GUIDE, [HELP]: text }).status).toBe(0);
  });

  it.each([
    ['sans ?raw', HELP, "import etats from '../../../../docs/guide/etats.md';\n"],
    ['un autre module d’interface', 'src/renderer/features/projects/x.tsx', "import etats from '../../../../docs/guide/etats.md?raw';\n"],
    ['le shell', 'src/renderer/shell/x.tsx', "import etats from '../../../docs/guide/etats.md?raw';\n"],
    ['un sous-dossier du guide', HELP, "import x from '../../../../docs/guide/images/x.md?raw';\n"],
    ['une autre page d’exploitation', HELP, "import r from '../../../../docs/exploitation/REMISE.md?raw';\n"],
    ['un autre dossier de docs', HELP, "import t from '../../../../docs/ergonomie/TON.md?raw';\n"],
    ['un fichier de code du guide', HELP, "import v from '../../../../docs/guide/verifier-guide.mjs?raw';\n"],
    ['la couche backend', 'src/backend/modules/ui/x.ts', "import etats from '../../../../docs/guide/etats.md?raw';\n"],
  ])('%s : refusé', (_label, path, text) => {
    const r = check({ ...GUIDE, [path]: text });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/ne peut pas importer/);
  });

  it.each([
    ['un autre dossier', HELP, "const i = import.meta.glob('../../../../docs/exploitation/*.md', { query: '?raw' });\n"],
    ['plusieurs dossiers', HELP, "const i = import.meta.glob(['../../../../docs/guide/images/*.webp', '../../../../docs/**/*.md']);\n"],
    ['un autre module d’interface', 'src/renderer/features/projects/x.tsx', "const i = import.meta.glob('../../../../docs/guide/images/*.webp', { eager: true });\n"],
  ])('import.meta.glob, %s : refusé', (_label, path, text) => {
    const r = check({ ...GUIDE, [path]: text });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/import\.meta\.glob n'est permis que dans l'Aide/);
  });
});

describe('frontières : un motif de fichiers ne cache pas la suite du fichier', () => {
  it('un import interdit après « images/*.webp » reste refusé', () => {
    const r = check({
      'src/backend/app/x.ts': 'export const x = 1;\n',
      'src/renderer/features/help/x.tsx': "const i = import.meta.glob('../../../../docs/guide/images/*.webp', { eager: true });\nconst { x } = await import('../../../backend/app/x');\n/** Fin. */\n",
    });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/ne peut pas importer « backend »/);
  });
});

describe('frontières : bibliothèques reprises sur décision Q-23, permises seulement là où leur usage est prévu', () => {
  it.each([
    ['lucide-react dans le fichier des icônes', 'src/renderer/components/icons.tsx', "import { Calendar } from 'lucide-react';\nexport const I = Calendar;\n"],
    ['node-diff3 dans le noyau', 'src/core/meetings/merge.ts', "import { diff3Merge } from 'node-diff3';\nexport const m = diff3Merge;\n"],
    ['node-diff3 dans le backend', 'src/backend/modules/meetings/merge.ts', "import { diff3Merge } from 'node-diff3';\nexport const m = diff3Merge;\n"],
    ['imapflow dans les connecteurs', 'src/backend/modules/connectors/mail-wire.ts', "import { ImapFlow } from 'imapflow';\nexport const x = [ImapFlow];\n"],
  ])('%s : accepté', (_label, path, text) => {
    expect(check({ [path]: text }).status).toBe(0);
  });

  it.each([
    ['lucide-react dans un autre fichier de l’interface', 'src/renderer/features/meetings/Page.tsx', "import { Calendar } from 'lucide-react';\n", /« lucide-react » n'est permis que dans renderer\/components\/icons\.tsx/],
    ['un sous-chemin de lucide-react', 'src/renderer/components/icons.tsx', "import Calendar from 'lucide-react/dist/esm/icons/calendar';\n", /dépendance « lucide-react\/dist\/esm\/icons\/calendar » non autorisée/],
    ['node-diff3 dans le processus principal', 'src/main/merge.ts', "import { diff3Merge } from 'node-diff3';\n", /« node-diff3 » n'est permis que dans core\/ ou backend\//],
    ['node-diff3 dans l’interface', 'src/renderer/components/merge.ts', "import { diff3Merge } from 'node-diff3';\n", /« node-diff3 » n'est permis que dans core\/ ou backend\//],
    ['imapflow hors des connecteurs', 'src/backend/modules/meetings/mail.ts', "import { ImapFlow } from 'imapflow';\n", /« imapflow » n'est permis que dans backend\/modules\/connectors\//],
    // US-021 (D-353) : nodemailer, jamais employé, est retiré des dépendances ; il n'est plus permis nulle part.
    ['nodemailer, retiré, même dans les connecteurs', 'src/backend/modules/connectors/mail-wire.ts', "import nodemailer from 'nodemailer';\n", /dépendance « nodemailer » non autorisée/],
  ])('%s : refusé', (_label, path, text, message) => {
    const r = check({ [path]: text });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(message);
  });
});

describe('frontières : formes d’import et import nominatif des icônes (revue Q23-3, Q23-9)', () => {
  it.each([
    ['import dynamique avec espace', 'src/backend/modules/meetings/a.ts', "export const x = () => import ('imapflow');\n"],
    ['require avec espace', 'src/backend/modules/meetings/b.ts', "const x = require ('imapflow');\n"],
    ['import après une instruction sur la même ligne', 'src/backend/modules/meetings/c.ts', "const y = 1; import { ImapFlow } from 'imapflow';\n"],
    ['fichier .mts', 'src/backend/modules/meetings/d.mts', "import { ImapFlow } from 'imapflow';\n"],
    ['fichier .js', 'src/backend/modules/meetings/e.js', "import { ImapFlow } from 'imapflow';\n"],
  ])('%s : refusé hors de la portée', (_label, path, text) => {
    const r = check({ [path]: text });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/n'est permis que dans backend\/modules\/connectors\//);
  });

  it.each([
    ['le jeu complet `icons`', "import { icons } from 'lucide-react';\n"],
    ['import de tout le module', "import * as L from 'lucide-react';\n"],
    ['import par défaut', "import L from 'lucide-react';\n"],
    ['composant générique `Icon`', "import { Icon } from 'lucide-react';\n"],
    ['import dynamique', "export const x = () => import('lucide-react');\n"],
  ])('icônes : %s refusé même dans icons.tsx', (_label, text) => {
    const r = check({ 'src/renderer/components/icons.tsx': text });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/s'importe par noms d'icônes seulement/);
  });

  it('icônes : import nommé de plusieurs icônes (alias et type compris) accepté', () => {
    expect(check({ 'src/renderer/components/icons.tsx': "import { Calendar, FolderOpen as Dossier, type LucideProps } from 'lucide-react';\n" }).status).toBe(0);
  });
});

describe('frontières : réexportation nommée des icônes (revue Q23B-4)', () => {
  it('icons.tsx peut réexporter des icônes nommées', () => {
    expect(check({ 'src/renderer/components/icons.tsx': "export { Calendar, FolderOpen as Dossier } from 'lucide-react';\n" }).status).toBe(0);
  });
  it('icons.tsx ne peut pas réexporter le jeu complet', () => {
    const r = check({ 'src/renderer/components/icons.tsx': "export { icons } from 'lucide-react';\n" });
    expect(r.status).toBe(1);
  });
});

describe('frontières : `node:sqlite` refusé (D-342, US-014)', () => {
  it.each([
    ['la partie locale', 'src/backend/db/autre.ts'],
    ['un module backend', 'src/backend/modules/search/x.ts'],
    ['la couche main', 'src/main/x.ts'],
  ])('%s : refusé', (_label, path) => {
    const r = check({ [path]: "import { DatabaseSync } from 'node:sqlite';\nexport const d = DatabaseSync;\n" });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/node:sqlite/);
  });

  it('les autres modules intégrés de Node restent permis', () => {
    expect(check({ 'src/backend/db/autre.ts': "import { join } from 'node:path';\nexport const j = join;\n" }).status).toBe(0);
  });
});

describe('frontières : la base de données reste hors du processus principal (D-331)', () => {
  const DB = { 'src/backend/db/sqlite.ts': 'export class SqliteDb {}\nexport type Db = SqliteDb;\n' };

  it('atteinte à travers un autre fichier : refusée, chemin nommé', () => {
    const r = check({ ...DB, 'src/backend/util/x.ts': "import { SqliteDb, type Db } from '../db/sqlite';\n", 'src/main/shell.ts': "import { x } from '../backend/util/x';\n" });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/shell\.ts : la base de données entre dans le processus principal .*x\.ts → .*sqlite\.ts/);
  });

  it('types seuls : acceptés', () => {
    const files = { 'src/backend/util/x.ts': "import type { Db } from '../db/sqlite';\nimport { type SqliteDb } from '../db/sqlite';\n", 'src/main/shell.ts': "import { x } from '../backend/util/x';\n" };
    expect(check({ ...DB, ...files }).status).toBe(0);
  });
});

describe('frontières : jamais d’accès direct au disque là où passe le chemin d’un dossier partagé (D-490)', () => {
  const SERVICE = 'src/backend/modules/cardfiles/service.ts';
  const direct = "import { statSync } from 'node:fs';\n";
  const source = "import { documentsFolderOf } from '../../workspace/integrity';\nexport const f = documentsFolderOf;\n";
  const integrity = { 'src/backend/workspace/integrity.ts': 'export const documentsFolderOf = () => null;\n' };

  it.each([
    ['un service qui connaît le dossier des documents', SERVICE, direct + source],
    ['par les promesses', SERVICE, `import { stat } from 'node:fs/promises';\n${source}`],
    ['par import dynamique', SERVICE, `${source}export const g = () => import('node:fs');\n`],
    ['un module qui range des fichiers dans ces dossiers', 'src/backend/modules/projectfolder/x.ts', direct],
  ])('%s : refusé', (_label, path, text) => {
    const r = check({ ...integrity, [path]: text });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/accès direct au disque .* passer par backend\/shared ou backend\/util\/fs\.ts/);
  });

  it.each([
    ['un service qui n’en connaît aucun', SERVICE, direct],
    ['les types seuls', SERVICE, `import type { Stats } from 'node:fs';\n${source}`],
    ['le programme à part', 'src/backend/shared/x.ts', direct + source.replace('../../', '../')],
  ])('%s : accepté', (_label, path, text) => {
    expect(check({ ...integrity, [path]: text }).out).toContain('conformes');
  });

  it('exception nominative : ces seuls noms, et refusée dès qu’elle ne sert plus', () => {
    const rule = { from: 'backend/modules/cardfiles/service.ts', to: 'node:fs', names: ['statSync'] };
    expect(check({ ...integrity, [SERVICE]: direct + source }, [rule]).status).toBe(0);
    expect(check({ ...integrity, [SERVICE]: direct.replace('statSync', 'statSync, rmSync') + source }, [rule]).status).toBe(1);
    expect(check({ ...integrity, [SERVICE]: source }, [rule]).out).toMatch(/plus aucun import ne s'en sert/);
  });
});
