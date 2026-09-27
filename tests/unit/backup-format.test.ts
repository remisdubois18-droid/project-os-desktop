/** Chantier A — règles pures du format de sauvegarde et de l'export CSV. */
import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '../../src/core/domain/csv';
import { compareEntries, isExcludedFromBackup, isSafeEntryPath, migrationCompatibility, parseBackupManifest, unwritableEntries } from '../../src/core/backup/format';

const h = (c: string) => c.repeat(64);

describe('chemins d’entrée', () => {
  it('accepte les éléments du format et refuse les chemins dangereux', () => {
    for (const ok of ['workspace.sqlite', 'project-os-workspace.json', 'project-os-backup.json', 'files/a.txt', 'files/réunions/CR 1.docx']) expect(isSafeEntryPath(ok), ok).toBe(true);
    for (const ko of ['', '/etc/passwd', '../x', 'files/../x', 'files//x', 'files/./x', 'files\\x', 'C:/x', 'autre.txt', 'files', 'files/x.', 'files/x ', 'files/a\u0000b'])
      expect(isSafeEntryPath(ko), ko).toBe(false);
  });
  it('accepte un nom réservé par Windows, refusé seulement à la restauration sous Windows (NOUVEAU-C-1)', () => {
    const reserved = ['files/CON', 'files/x/nul.txt', 'files/COM1.docx', 'files/lpt9', 'files/aux/a.txt'];
    // Une sauvegarde d'une version antérieure ou faite sous macOS ou Linux reste inspectable et restaurable ailleurs.
    for (const ok of reserved) expect(isSafeEntryPath(ok), ok).toBe(true);
    const all = [...reserved, 'files/a.txt', 'workspace.sqlite'];
    expect(unwritableEntries(all, 'win32')).toEqual(reserved);
    expect(unwritableEntries(all, 'linux')).toEqual([]);
    expect(unwritableEntries(all, 'darwin')).toEqual([]);
  });
  it('exclut les sauvegardes automatiques', () => {
    expect(isExcludedFromBackup('files/backup/auto')).toBe(true);
    expect(isExcludedFromBackup('files/backup/auto/x.posbackup')).toBe(true);
    expect(isExcludedFromBackup('files/backup/autre')).toBe(false);
  });
});

describe('comparaison des entrées au manifeste', () => {
  const base = [
    { path: 'project-os-workspace.json', size: 1, sha256: h('a') },
    { path: 'workspace.sqlite', size: 2, sha256: h('b') },
  ];
  it('ne signale rien quand tout est conforme', () => expect(compareEntries(base, base)).toEqual([]));
  it('signale manquante, en trop, taille, empreinte, doublon, élément obligatoire', () => {
    const msgs = (e: typeof base, a: typeof base) => compareEntries(e, a).map((i) => i.message).join('\n');
    expect(msgs(base, [base[0]!])).toMatch(/manquante : workspace.sqlite/);
    expect(msgs(base, [...base, { path: 'files/x', size: 1, sha256: h('c') }])).toMatch(/non déclarée/);
    expect(msgs(base, [base[0]!, { ...base[1]!, size: 3 }])).toMatch(/Taille incorrecte/);
    expect(msgs(base, [base[0]!, { ...base[1]!, sha256: h('d') }])).toMatch(/Empreinte incorrecte/);
    expect(msgs(base, [...base, base[1]!])).toMatch(/deux fois/);
    expect(msgs([base[0]!], [base[0]!])).toMatch(/obligatoire absent de la sauvegarde : workspace.sqlite/);
  });
});

describe('compatibilité des migrations', () => {
  it('distingue migrations inconnues (plus récentes) et migrations à appliquer', () => {
    expect(migrationCompatibility(['core.0001', 'x.0001'], ['core.0001', 'core.0002'])).toEqual({ unknown: ['x.0001'], pending: ['core.0002'] });
  });
});

describe('manifeste de sauvegarde', () => {
  it('distingue format inconnu, format plus récent et manifeste incomplet', () => {
    expect(parseBackupManifest({ format: 'x', formatVersion: 1 })).toMatchObject({ ok: false, reason: 'unknown-format' });
    expect(parseBackupManifest(null)).toMatchObject({ ok: false, reason: 'unknown-format' });
    expect(parseBackupManifest({ format: 'project-os/backup', formatVersion: 2 })).toMatchObject({ ok: false, reason: 'too-new' });
    expect(parseBackupManifest({ format: 'project-os/backup', formatVersion: 1 })).toMatchObject({ ok: false, reason: 'invalid' });
  });
});

describe('CSV', () => {
  it('échappe séparateurs, guillemets et sauts de ligne ; neutralise les formules', () => {
    expect(csvCell('simple')).toBe('simple');
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('dit "oui"')).toBe('"dit ""oui"""');
    expect(csvCell('l1\nl2')).toBe('"l1\nl2"');
    expect(csvCell('=SOMME(A1)')).toBe("'=SOMME(A1)");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell(null)).toBe('');
    expect(csvCell(12)).toBe('12');
    expect(toCsv(['A', 'B'], [[1, 'x']])).toBe('\uFEFFA;B\r\n1;x\r\n');
  });
});
