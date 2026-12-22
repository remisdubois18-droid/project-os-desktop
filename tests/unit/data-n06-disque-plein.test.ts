/**
 * DATA-N06 (audit du 16/12/2026) : disque plein ou en lecture seule pendant l'enregistrement d'une saisie. La frontière de
 * l'API rend le code `STORAGE` et une phrase qui dit quoi faire, au lieu de « Erreur interne inattendue ». Le message natif
 * (qui peut citer un chemin) n'est jamais rendu ; seul le code système est gardé en détail.
 */
import { describe, expect, it } from 'vitest';
import { toErrorData } from '../../src/backend/util/errors';

const sqlite = (code: string) => Object.assign(new Error(`erreur native C:\\Users\\Marie\\espace (${code})`), { name: 'SqliteError', code });
const fs = (code: string) => Object.assign(new Error(`${code}: open 'C:\\Users\\Marie\\espace\\files\\x'`), { code });

describe('DATA-N06 : disque qui refuse l’écriture', () => {
  it.each([
    [sqlite('SQLITE_FULL'), 'plein'],
    [fs('ENOSPC'), 'plein'],
    [fs('EDQUOT'), 'plein'],
    [sqlite('SQLITE_IOERR_WRITE'), 'support'],
    [fs('EIO'), 'support'],
    [sqlite('SQLITE_READONLY'), 'lecture seule'],
    [sqlite('SQLITE_READONLY_DBMOVED'), 'lecture seule'],
    [fs('EROFS'), 'lecture seule'],
    // FSE-03 (audit du 21/12/2026) : dossier ou fichier devenu inaccessible, fichier trop gros pour le support.
    [sqlite('SQLITE_CANTOPEN'), 'droits'],
    [sqlite('SQLITE_CANTOPEN_ISDIR'), 'droits'],
    [sqlite('SQLITE_PERM'), 'droits'],
    [fs('EACCES'), 'droits'],
    [fs('EPERM'), 'droits'],
    [fs('EBUSY'), 'autre programme'],
    [fs('EFBIG'), '4 Go'],
  ])('%s → STORAGE, phrase utile, aucun chemin', (error, attendu) => {
    const data = toErrorData(error);
    expect(data.code).toBe('STORAGE');
    expect(data.message.startsWith('L’opération n’a pas été enregistrée.')).toBe(true);
    expect(data.message).toContain(attendu);
    expect(data.message).not.toContain('Marie');
    expect(data.details).toEqual({ systemCode: (error as { code: string }).code });
  });

  it('toute autre erreur reste INTERNAL', () => {
    expect(toErrorData(sqlite('SQLITE_MISUSE')).code).toBe('INTERNAL');
    // Manque de mémoire : ni une faute du disque, ni un refus d'accès.
    expect(toErrorData(sqlite('SQLITE_IOERR_NOMEM')).code).toBe('INTERNAL');
    expect(toErrorData(fs('ENOENT')).code).toBe('INTERNAL');
    expect(toErrorData(new Error('quelconque')).code).toBe('INTERNAL');
  });
});
