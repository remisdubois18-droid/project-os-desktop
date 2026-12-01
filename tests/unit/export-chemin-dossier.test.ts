/**
 * EXPORT-CHEMIN-DOSSIER (CH-286, CH-12, demande de BAO-22) — une seule aide pour le contrôle « le chemin choisi est un
 * dossier » : constante `EXPORT_DIRECTORY_REFUSAL`, fonction `refuseDirectoryTarget`, option `refuseTypedDirectory` de
 * `prepareExportTarget` (contrôle du chemin tapé, avant tout autre contrôle de l'aide). Aucune phrase ni aucune règle
 * changées : la phrase est celle d'avant, mot pour mot.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EXPORT_DIRECTORY_REFUSAL, prepareExportTarget, refuseDirectoryTarget } from '../../src/backend/util/export-target';

const PHRASE = 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.';
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-export-dossier-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const caught = (f: () => unknown): { code?: string; message?: string; details?: unknown } => {
  try {
    f();
  } catch (e) {
    return e as { code: string; message: string; details?: unknown };
  }
  throw new Error('Un refus était attendu.');
};

describe('refuseDirectoryTarget', () => {
  it('Marc : la constante est la phrase d’avant, mot pour mot', () => {
    expect(EXPORT_DIRECTORY_REFUSAL).toBe(PHRASE);
  });

  it('Marc : un dossier existant est refusé (VALIDATION, phrase exacte, détail { path })', () => {
    const dir = join(root, 'Exports');
    mkdirSync(dir);
    const e = caught(() => refuseDirectoryTarget(dir));
    expect(e).toMatchObject({ code: 'VALIDATION', message: PHRASE });
    expect(e.details).toEqual({ path: dir });
  });

  it('Marc : avec `details: false`, même refus sans aucun détail', () => {
    const dir = join(root, 'Exports');
    mkdirSync(dir);
    const e = caught(() => refuseDirectoryTarget(dir, { details: false }));
    expect(e).toMatchObject({ code: 'VALIDATION', message: PHRASE });
    expect(e.details).toBeUndefined();
  });

  it('Marc : un fichier, un nom absent ou un lien pendant ne sont pas refusés', () => {
    const file = join(root, 'a.pdf');
    writeFileSync(file, 'x');
    const link = join(root, 'pendant.pdf');
    symlinkSync(join(root, 'absent'), link);
    expect(() => refuseDirectoryTarget(file)).not.toThrow();
    expect(() => refuseDirectoryTarget(join(root, 'absent.pdf'))).not.toThrow();
    expect(() => refuseDirectoryTarget(link)).not.toThrow();
  });
});

describe('prepareExportTarget, option refuseTypedDirectory', () => {
  const opts = { workspaceDir: null, what: 'Le PDF', example: 'C:\\Users\\vous\\Documents\\a.pdf', extension: '.pdf' };

  it('Paul : un dossier « Exports » (sans extension) est refusé avec l’option', () => {
    const dir = join(root, 'Exports');
    mkdirSync(dir);
    const e = caught(() => prepareExportTarget(dir, { ...opts, refuseTypedDirectory: true }));
    expect(e).toMatchObject({ code: 'VALIDATION', message: PHRASE });
    expect(e.details).toEqual({ path: dir });
  });

  it('Paul : sans l’option, conduite d’aujourd’hui gardée (« Exports.pdf » à côté)', () => {
    // Témoin à revoir si la coordination tranche la question 3 (règle des autres exports, D-274).
    const dir = join(root, 'Exports');
    mkdirSync(dir);
    expect(prepareExportTarget(dir, opts)).toEqual({ path: join(root, 'Exports.pdf'), replacing: false });
  });

  it('Claire : l’option ne masque rien : chemin relatif absent → message de requireAbsolute inchangé', () => {
    const without = caught(() => prepareExportTarget('relatif-absent.pdf', opts));
    const withOption = caught(() => prepareExportTarget('relatif-absent.pdf', { ...opts, refuseTypedDirectory: true }));
    expect(without.code).toBe('VALIDATION');
    expect(without.message).not.toBe(PHRASE);
    expect(withOption).toMatchObject({ code: without.code, message: without.message });
  });
});

describe('source : une seule phrase, une seule aide', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
  const CALLERS = [
    'src/backend/modules/finance/budget-export.ts',
    'src/backend/modules/analyses/export-pdf.ts',
    'src/backend/modules/documents/export-board.ts',
    'src/backend/modules/documents/timeline-pdf.ts',
    'src/backend/modules/documents/diagram-export.ts',
    'src/backend/modules/documents/bao16-common.ts',
  ];

  it('la phrase n’apparaît qu’une fois dans src/, dans export-target.ts', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(join(__dirname, '..', '..', dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(rel);
        else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
          const count = read(rel).split(PHRASE).length - 1;
          for (let i = 0; i < count; i++) hits.push(rel);
        }
      }
    };
    walk('src');
    expect(hits).toEqual(['src/backend/util/export-target.ts']);
  });

  it.each(CALLERS)('%s : passe refuseTypedDirectory: true, sans isDirectory() ni import node:fs', (file) => {
    const src = read(file);
    expect(src).toContain('refuseTypedDirectory: true');
    expect(src).not.toContain('isDirectory()');
    expect(src).not.toMatch(/from 'node:fs'/);
  });

  it('packs.ts appelle refuseDirectoryTarget sans détail', () => {
    expect(read('src/backend/modules/studio/packs.ts')).toContain('refuseDirectoryTarget(path, { details: false })');
  });
});
