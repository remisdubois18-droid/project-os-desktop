/**
 * W4-1 (D-222), limite dite en D-219 : l’export CSV du Journal (colonne « Genre ») et la liste des types du filtre disent
 * chaque genre d’élément du produit en français, jamais sa clé technique.
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { ENTITY_KIND_LABELS } from '../../src/backend/modules/backup/audit';

const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');

/** Genres d’éléments écrits par le produit : `entityKind: '…'` et constantes de genre des modules. */
function genresDuProduit(): Set<string> {
  const kinds = new Set<string>();
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f)) {
        const text = readFileSync(p, 'utf8');
        for (const m of text.matchAll(/entityKind: '([a-z_]+)'/g)) kinds.add(m[1]!);
        for (const m of text.matchAll(/\b(?:[A-Z_]*ENTITY|[A-Z_]*EVENT_KIND)\s*(?::\s*[^=]+)?=\s*'([a-z_]+)'/g)) kinds.add(m[1]!);
      }
    }
  };
  walk(join(__dirname, '..', '..', 'src'));
  return kinds;
}

describe('W4-1 — genres du Journal : libellés français pour tous', () => {
  it('chaque genre écrit par le produit a un libellé, différent de sa clé', () => {
    const genres = genresDuProduit();
    expect(genres.size).toBeGreaterThan(30);
    const sans = [...genres].filter((k) => !ENTITY_KIND_LABELS[k] || ENTITY_KIND_LABELS[k] === k);
    expect(sans).toEqual([]);
  });
});

let r: string;
let app: BackendApp;
beforeEach(() => {
  r = mkdtempSync(join(tmpdir(), 'pos-w41-genres-'));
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

describe('W4-1 — export CSV et liste des types', () => {
  it('le CSV et les facettes écrivent le libellé du genre pour chaque genre inscrit', async () => {
    await app.call('workspace.create', { directory: join(r, 'espaces', 'e'), name: 'Espace genres' });
    const session = app.requireSession();
    const genres = Object.keys(ENTITY_KIND_LABELS).filter((k) => !['workspace', 'project', 'item', 'link', 'method', 'proposal', 'meeting', 'document'].includes(k));
    session.tx(() => {
      for (const k of genres) session.record({ projectId: null, entityKind: k, entityId: `id-${k}`, action: 'created', data: { summary: `Résumé ${k}` } });
    });
    const dest = join(r, 'journal.csv');
    await app.call('backup.auditExportCsv', { destination: dest, password: PW });
    const lignes = (await decryptedText(dest)).replace(/^﻿/, '').split('\r\n').slice(1).filter(Boolean);
    for (const k of genres) {
      const ligne = lignes.find((l) => l.split(";")[10] === `id-${k}`);
      expect(ligne, k).toBeDefined();
      // Colonne « Genre » (cinquième) : le libellé français, jamais la clé.
      expect(ligne!.split(';')[4], k).toBe(ENTITY_KIND_LABELS[k]);
    }
    const facettes = await app.call('backup.auditFacets');
    for (const k of genres) {
      const t = facettes.elementTypes.find((x) => x.value === k);
      expect(t, k).toBeDefined();
      expect(t!.label, k).toBe(ENTITY_KIND_LABELS[k]);
    }
  });
});
