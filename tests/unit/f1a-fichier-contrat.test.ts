/**
 * F1A étape 1 — contrat du fichier du projet (`.posprojet`) : schémas de l'en-tête et du corps, lecture de l'en-tête seul,
 * ordre des contrôles, familles de refus, cohérence des bornes. Fonctions pures du noyau : aucune base, aucun fichier.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  PROJECT_FILE_EXTENSION,
  PROJECT_FILE_FORMAT,
  PROJECT_FILE_FORMAT_VERSION,
  PROJECT_FILE_LIMITS,
  PROJECT_FILE_PHRASES,
  PROJECT_FILE_REASONS,
} from '../../src/core/contracts/project-file';
import { findForbiddenKey, parseProjectFileBody, parseProjectFileHeader } from '../../src/core/domain/project-file';

const SHA = 'a'.repeat(64);
const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

function header(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format: PROJECT_FILE_FORMAT,
    formatVersion: PROJECT_FILE_FORMAT_VERSION,
    createdAt: '2026-10-29T10:00:00.000Z',
    createdBy: { id: '0192f0aa-0000-7000-8000-000000000001', name: 'Paul' },
    appVersion: '1.0.0',
    origin: { workspaceId: '0192f0aa-0000-7000-8000-000000000002', workspaceName: 'Espace de Paul' },
    project: { id: '0192f0aa-0000-7000-8000-000000000003', name: 'Déménagement', code: 'DEM', status: 'active', methodKey: 'simple', methodVersion: '1.0.0' },
    schema: { migrations: ['core.0001_init'] },
    history: { events: 2, head: { eventId: '0192f0aa-0000-7000-8000-000000000004', at: '2026-10-29T09:00:00.000Z' } },
    counts: { projects: 1, items: 3 },
    body: { bytes: 120, sha256: SHA },
    ...over,
  };
}
const line = (h: Record<string, unknown>): Uint8Array => enc(`${JSON.stringify(h)}\n{"x":1}`);

function body(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    meta: { project: header().project, migrations: ['core.0001_init'], history: { events: 0, head: null }, counts: {} },
    method: { key: 'simple', version: '1.0.0' },
    tables: [{ name: 'projects', columns: ['id', 'name'], rows: [['a', 'b']] }],
    files: [],
    notCarried: { links: 0 },
    ...over,
  };
}

describe('F1A — en-tête du fichier du projet', () => {
  it('accepte un en-tête complet et rend sa longueur en octets', () => {
    const r = parseProjectFileHeader(line(header()));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.header.project.name).toBe('Déménagement');
      expect(r.headerBytes).toBe(enc(JSON.stringify(header())).length);
    }
  });
  it('accepte l’emplacement réservé `relay` sans l’interpréter, et le borne', () => {
    expect(parseProjectFileHeader(line(header({ relay: { to: 'Marie', n: 1 } }))).ok).toBe(true);
    const big = parseProjectFileHeader(line(header({ relay: { x: 'y'.repeat(PROJECT_FILE_LIMITS.relayBytes + 1) } })));
    expect(big.ok).toBe(false);
  });
  it.each([
    ['champ inconnu', header({ surprise: 1 })],
    ['type faux', header({ formatVersion: '1' })],
    ['version à virgule', header({ formatVersion: 1.5 })],
    ['projet incomplet', header({ project: { id: 'x' } })],
    ['nombre négatif', header({ history: { events: -1, head: null } })],
    ['nombre hors borne', header({ counts: { items: 2 ** 60 } })],
    ['empreinte trop courte', header({ body: { bytes: 1, sha256: 'ab' } })],
    ['taille du corps hors borne', header({ body: { bytes: PROJECT_FILE_LIMITS.fileBytes + 1, sha256: SHA } })],
    ['trop de migrations', header({ schema: { migrations: Array.from({ length: PROJECT_FILE_LIMITS.migrationIds + 1 }, (_, i) => `m${i}`) } })],
    ['table au nom hostile', header({ counts: { 'x" WHERE 1=1;--': 1 } })],
    ['table __proto__', JSON.parse('{"format":"project-os/project-file","formatVersion":1,"counts":{"__proto__":1}}')],
  ])('refuse %s (not_project_file)', (_n, h) => {
    const r = parseProjectFileHeader(line(h as Record<string, unknown>));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('not_project_file');
  });
  it('refuse une clé __proto__ ou constructor dans `relay`', () => {
    const text = `${JSON.stringify(header()).slice(0, -1)},"relay":{"__proto__":{"a":1}}}\n{}`;
    const r = parseProjectFileHeader(enc(text));
    expect(r.ok).toBe(false);
  });
  it('un format plus récent → too_new ; un autre format → not_project_file', () => {
    const r = parseProjectFileHeader(line(header({ formatVersion: PROJECT_FILE_FORMAT_VERSION + 1, futur: true })));
    expect(r.ok === false && r.reason).toBe('too_new');
    const o = parseProjectFileHeader(line({ format: 'project-os/backup', formatVersion: 1 }));
    expect(o.ok === false && o.reason).toBe('not_project_file');
  });
  it('en-tête d’une version plus récente, avec plus de tables qu’ici : lu, pour que le contrôle de version le dise', () => {
    const counts = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`t${i}`, 0]));
    expect(parseProjectFileHeader(line(header({ counts, history: { events: 0, head: null } }))).ok).toBe(true);
  });
  it('lit l’en-tête depuis les 64 premiers Kio seulement', () => {
    const h = enc(JSON.stringify(header()));
    const huge = new Uint8Array(h.length + 1 + 10_000_000);
    huge.set(h);
    huge[h.length] = 10;
    const r = parseProjectFileHeader(huge.subarray(0, PROJECT_FILE_LIMITS.headerBytes + 1));
    expect(r.ok).toBe(true);
  });
  it('première ligne sans fin, vide, trop longue, binaire, BOM, CRLF', () => {
    expect(parseProjectFileHeader(new Uint8Array(0)).ok).toBe(false);
    expect(parseProjectFileHeader(enc('\n{}')).ok).toBe(false);
    const noEol = parseProjectFileHeader(enc(JSON.stringify(header())));
    expect(noEol.ok === false && noEol.reason).toBe('truncated');
    const long = new Uint8Array(PROJECT_FILE_LIMITS.headerBytes + 1).fill(32);
    expect(parseProjectFileHeader(long).ok === false && (parseProjectFileHeader(long) as { reason: string }).reason).toBe('not_project_file');
    expect(parseProjectFileHeader(new Uint8Array([0, 1, 2, 255, 254, 10, 1])).ok).toBe(false);
    expect(parseProjectFileHeader(enc(`﻿${JSON.stringify(header())}\n{}`)).ok).toBe(false);
    expect(parseProjectFileHeader(enc(`${JSON.stringify(header())}\r\n{}`)).ok).toBe(false);
  });
  it('accepte une première ligne de 64 Kio exactement et refuse 64 Kio + 1', () => {
    const base = enc(JSON.stringify(header()));
    const exact = enc(`${JSON.stringify(header())}${' '.repeat(PROJECT_FILE_LIMITS.headerBytes - base.length)}\n{}`);
    expect(exact.indexOf(10)).toBe(PROJECT_FILE_LIMITS.headerBytes);
    expect(parseProjectFileHeader(exact.subarray(0, PROJECT_FILE_LIMITS.headerBytes + 1)).ok).toBe(true);
    const tooLong = enc(`${JSON.stringify(header())}${' '.repeat(PROJECT_FILE_LIMITS.headerBytes - base.length + 1)}\n{}`);
    expect(parseProjectFileHeader(tooLong.subarray(0, PROJECT_FILE_LIMITS.headerBytes + 1)).ok).toBe(false);
  });
  it('ne recopie aucune valeur du fichier dans le message', () => {
    const r = parseProjectFileHeader(line(header({ surprise: 'SECRET-HOSTILE-123' })));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(JSON.stringify(r)).not.toContain('SECRET-HOSTILE-123');
  });
});

describe('F1A — corps du fichier du projet', () => {
  it('accepte un corps valide', () => {
    expect(parseProjectFileBody(body()).ok).toBe(true);
  });
  it('refuse un champ inconnu, un type faux, une table ou colonne hors forme', () => {
    for (const b of [
      body({ surprise: 1 }),
      body({ tables: 'x' }),
      body({ tables: [{ name: 'projects', columns: ['id'], rows: [['a', 'b']] }] }),
      body({ tables: [{ name: 'x" OR 1', columns: ['id'], rows: [] }] }),
      body({ tables: [{ name: 'projects', columns: ['id;--'], rows: [] }] }),
      body({ tables: [{ name: 'projects', columns: ['id'], rows: [[{ a: 1 }]] }] }),
      body({ tables: [{ name: 'projects', columns: ['id'], rows: [[true]] }] }),
      body({ tables: [{ name: 'projects', columns: ['id'], rows: [[2 ** 60]] }] }),
      body({ tables: [{ name: 'projects', columns: ['id'], rows: [[Number.NaN]] }] }),
      body({ notCarried: { links: 'beaucoup' } }),
    ]) {
      const r = parseProjectFileBody(b);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe('hostile');
    }
  });
  it('refuse __proto__, constructor, prototype à toute profondeur (méthode comprise)', () => {
    expect(parseProjectFileBody(JSON.parse('{"meta":{},"method":{"a":{"__proto__":{"x":1}}},"tables":[],"files":[],"notCarried":{}}')).ok).toBe(false);
    expect(findForbiddenKey({ a: [{ constructor: 1 }] })).toBe(true);
    expect(findForbiddenKey({ a: [{ prototype: 1 }] })).toBe(true);
    expect(findForbiddenKey({ a: [{ ok: 1 }] })).toBe(false);
  });
  it('refuse le caractère nul et la moitié isolée d’une paire UTF-16', () => {
    for (const bad of ['a\u0000b', 'a\ud800b', 'a\udc00']) {
      expect(parseProjectFileBody(body({ tables: [{ name: 'projects', columns: ['id'], rows: [[bad]] }] })).ok).toBe(false);
    }
    expect(parseProjectFileBody(body({ tables: [{ name: 'projects', columns: ['id'], rows: [['😀 é']] }] })).ok).toBe(true);
  });
  it('refuse les bornes dépassées : tables, colonnes, lignes, chaîne', () => {
    const L = PROJECT_FILE_LIMITS;
    const tooManyTables = Array.from({ length: L.tables + 1 }, (_, i) => ({ name: `t${i}`, columns: ['id'], rows: [] }));
    expect(parseProjectFileBody(body({ tables: tooManyTables })).ok).toBe(false);
    const cols = Array.from({ length: L.columnsPerTable + 1 }, (_, i) => `c${i}`);
    expect(parseProjectFileBody(body({ tables: [{ name: 'projects', columns: cols, rows: [] }] })).ok).toBe(false);
    expect(parseProjectFileBody(body({ tables: [{ name: 'projects', columns: ['id'], rows: [['x'.repeat(L.stringChars + 1)]] }] })).ok).toBe(false);
    const rows = Array.from({ length: L.rowsPerTable + 1 }, () => [1]);
    expect(parseProjectFileBody(body({ tables: [{ name: 'projects', columns: ['id'], rows }] })).ok).toBe(false);
    const oneTable = (n: string) => ({ name: n, columns: ['id'], rows: Array.from({ length: L.rowsPerTable }, () => [1]) });
    expect(parseProjectFileBody(body({ tables: [oneTable('a'), oneTable('b')] })).ok).toBe(false);
  });
  it('refuse deux tables de même nom', () => {
    const t = { name: 'projects', columns: ['id'], rows: [] };
    expect(parseProjectFileBody(body({ tables: [t, t] })).ok).toBe(false);
  });
  it('ne recopie aucune valeur du fichier dans le message', () => {
    const r = parseProjectFileBody(body({ tables: [{ name: 'projects', columns: ['id'], rows: [['ok'], ['a\u0000SECRET-ABC']] }] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(JSON.stringify(r)).not.toContain('SECRET-ABC');
  });
});

describe('F1A — familles de refus et bornes', () => {
  it('liste fermée des familles, chacune avec une phrase française', () => {
    expect([...PROJECT_FILE_REASONS].sort()).toEqual(
      ['altered', 'already_present', 'code_taken', 'documents_folder_required', 'folder_not_set', 'folder_unreachable', 'hostile', 'method_conflict', 'method_unavailable', 'not_project_file', 'schema_differs', 'too_big', 'too_new', 'truncated', 'unreadable_source', /* F3 : relais d’un projet */ 'already_current', 'changed_here', 'erased_here', 'clock_ahead', 'date_invalid', 'history_diverged', 'history_older', 'holding', 'already_taken', 'in_trash', 'motive_invalid', 'motive_required', 'not_given', 'not_lent', 'offer_changed', 'recipient_invalid', 'relay_busy', 'update_unknown', /* F3D : copie rendue */ 'handed_back_update', 'handed_back_give', 'handed_back_redo', /* projet partagé avec l’équipe */ 'team_shared', 'team_received', /* F1B : signature du fichier */ 'unsigned', 'signature_invalid', 'signer_unknown', 'signer_retired', 'signing_unavailable', 'own_signer', 'name_invalid'].sort(),
    );
    for (const r of PROJECT_FILE_REASONS) expect(PROJECT_FILE_PHRASES[r].length).toBeGreaterThan(20);
  });
  it('les phrases n’emploient ni « paquet », ni « empreinte », ni « (s) », ni jargon interne', () => {
    const all = Object.values(PROJECT_FILE_PHRASES).join('\n');
    expect(all).not.toMatch(/paquet|empreinte|\(s\)|rejeu|migration|identifiant|\btable\b/i);
    const src = readFileSync('src/core/contracts/project-file.ts', 'utf8') + readFileSync('src/core/domain/project-file.ts', 'utf8');
    expect(src).not.toMatch(/\(s\)/);
  });
  it('extension et bornes cohérentes entre elles', () => {
    const L = PROJECT_FILE_LIMITS;
    expect(PROJECT_FILE_EXTENSION).toBe('.posprojet');
    expect(L.fileBytes).toBe(64 * 1024 * 1024);
    expect(L.headerBytes).toBe(64 * 1024);
    expect(L.relayBytes).toBe(4 * 1024);
    expect(L.rowsPerTable).toBeLessThanOrEqual(L.rowsTotal);
    expect(L.headerBytes).toBeLessThan(L.fileBytes);
    expect(L.relayBytes).toBeLessThan(L.headerBytes);
    expect(L.stringChars).toBeLessThan(L.fileBytes);
    expect(L.tables).toBe(128); // 64 jusqu’à la version 2 (D-551)
    expect(L.columnsPerTable).toBe(64);
    expect(L.migrationIds).toBe(2000);
    expect(L.inventoryEntries).toBe(50_000);
  });
});
