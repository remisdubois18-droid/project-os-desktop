/**
 * EC-59 (recette Windows du 2026-10-05, M6) : la colonne « Action » du journal exporté en CSV porte le libellé de l'écran
 * du journal (« Création », « Clé enregistrée »…), jamais le code interne ; le code reste dans la dernière colonne.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { journalActionText } from '../../src/core/journal/action-labels';

let r: string;
let app: BackendApp;
beforeEach(() => {
  r = mkdtempSync(join(tmpdir(), 'pos-journal-csv-'));
  app = new BackendApp({
    settingsDir: join(r, 'reglages'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: 'Camille',
  });
});
afterEach(() => {
  app.dispose();
  rmSync(r, { recursive: true, force: true });
});

/** Lecture d'un CSV « ; » avec guillemets doublés (format de `toCsv`). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ';') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && s[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

describe('EC-59 : journal exporté en CSV avec les libellés de l’écran', () => {
  it('colonne Action en français, code d’origine en dernière colonne, chaque ligne complète (formats:csv:export)', async () => {
    await app.call('workspace.create', { directory: join(r, 'espaces', 'e'), name: 'Espace exporté' });
    const p = await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Rédiger la note' });
    await app.call('items.update', { id: a.id, rev: a.rev, title: 'Rédiger la note de cadrage' });
    const dest = join(r, 'journal.csv');
    const res = await app.call('backup.auditExportCsv', { destination: dest });
    const [header, ...rows] = parseCsv(readFileSync(dest, 'utf8'));
    expect(header).toEqual(['N°', 'Date (UTC)', 'Auteur', 'Projet', 'Genre', 'Type d’objet', 'Élément', 'Action', 'Changements', 'Données', 'Identifiant de l’élément', 'Code de l’action']);
    expect(rows).toHaveLength(res.rows);
    const action = header!.indexOf('Action');
    const code = header!.indexOf('Code de l’action');
    const genre = header!.indexOf('Genre');
    for (const row of rows) {
      expect(row).toHaveLength(header!.length);
      // Tout code de ce parcours a un libellé : jamais le code brut dans la colonne Action.
      expect(row[action]).not.toBe(row[code]);
    }
    const codes = rows.map((row) => row[code]);
    expect(codes).toEqual(expect.arrayContaining(['created', 'updated']));
    const labels = rows.map((row) => row[action]);
    expect(labels).toEqual(expect.arrayContaining(['Création', 'Modification']));
    expect(labels).not.toContain('created');
    expect(labels).not.toContain('updated');
    expect(rows.some((row) => row[genre] === 'Projet' && row[action] === 'Création')).toBe(true);
  });

  it('libellés de la recette (M6) : codes cités par le rapport Windows', () => {
    expect(journalActionText('key_set')).toBe('Clé enregistrée');
    expect(journalActionText('key_cleared')).toBe('Clé retirée');
    expect(journalActionText('backup.restored_as_copy')).toBe('Restauration comme copie');
    expect(journalActionText('captured')).toBe('Audio capté');
    // Action d'un module sans libellé propre : nom du module, jamais le code brut.
    expect(journalActionText('meetings.agenda_added')).toBe('Réunion');
  });
});
