/**
 * D-288, tranche Doc-G (T-PPTX, T-XLSX, S14-a en partie, L2bis-C1, C2, C4, C5, L2.3-o) — modification ciblée, dans Project OS,
 * d'une présentation PowerPoint et d'un classeur Excel reçus d'un partenaire, par l'API réelle (base temporaire), sur des
 * fichiers fabriqués par `recus-builder` (masque, disposition, thème, graphique avec son classeur, notes, tableau,
 * diapositive masquée, police déclarée ; textes partagés, date, SUM, formule partagée et matricielle, fusion, validation,
 * deux feuilles) :
 * - `formats:pptx:edit` : titre d'une diapositive, cellule d'un tableau et notes corrigés ; version 2 `.pptx` ; version 1 à
 *   l'octet ; seules les parties touchées diffèrent (une à une) ; police gardée ; la recherche trouve le nouveau texte ;
 * - `formats:xlsx:edit` : valeurs corrigées sur deux feuilles ; version 2 `.xlsx` ; formules gardées et recalcul demandé à
 *   l'ouverture (`fullCalcOnLoad`) ; seules les feuilles touchées et le classeur diffèrent ; la recherche trouve la valeur ;
 * - la matrice (`formats:matrice`) déclare les deux opérations, partielles, et plus aucun écart bloquant ;
 * - un document Word lu en blocs rend la même réponse qu'avant la tranche, champ par champ (j2b lit `readNative`).
 * Relecture par python-pptx et openpyxl quand ils sont installés : jamais la seule preuve d'une marque.
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { NativeDocument } from '../../src/core/contracts/api/documents';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { buildMatrix, essentialCells } from '../../src/core/formats/matrix';
import { methodePV } from '../fixtures/bao14/methode';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { readZipPart, zipEntries } from '../fixtures/formats/odf-builder';
import { DECLARED_FONT, writeRecuPptx, writeRecuXlsx } from '../fixtures/formats/recus-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { existsSync, readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const KEY = 'test.recette';
const PROOF = 'tests/integration/mandat-doc-g-edition.test.ts';

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodePV(KEY) });
  projectId = (await app.call('projects.create', { name: 'Portail agents', code: 'POR', methodKey: KEY })).id;
});
afterEach(() => env.cleanup());

async function importRecu(title: string, path: string) {
  const d = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: path, title });
  return { documentId: d.item.id, v1: d.versions[0]! };
}

/** Parties qui diffèrent entre deux paquets (contenu décompressé), dans l'ordre du premier ; aucune partie ajoutée ni retirée. */
function changedParts(before: string, after: string): string[] {
  const a = zipEntries(before);
  const b = zipEntries(after);
  expect(b.map((e) => e.name).sort()).toEqual(a.map((e) => e.name).sort());
  return a.filter((e) => !b.find((x) => x.name === e.name)!.data.equals(e.data)).map((e) => e.name);
}

const paragraph = (doc: NativeDocument, slide: number, text: string) => {
  const p = doc.slides![slide - 1]!.paragraphs.find((x) => x.text === text);
  expect(p, text).toBeTruthy();
  return p!;
};

const python = (module: string): string | null => {
  for (const c of ['/usr/local/bin/python3', '/usr/bin/python3']) if (existsSync(c) && spawnSync(c, ['-I', '-c', `import ${module}`], { stdio: 'ignore' }).status === 0) return c;
  return null;
};

describe('Modifier dans Project OS : présentation PowerPoint reçue', () => {
  it('formats:pptx:edit — titre, cellule de tableau et notes corrigés, version 2 ; version 1 à l’octet ; parties non touchées identiques ; police gardée ; recherche', async () => {
    const { documentId, v1 } = await importRecu('Support du partenaire', writeRecuPptx(join(env.root, 'support.pptx')));
    const v1Sha = sha(v1.absolutePath);
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc).toMatchObject({ editable: true, refusal: null, blocks: [], version: 1, latestVersion: 1 });
    expect(doc.sheets).toBeUndefined();
    expect(doc.slides!.map((s) => [s.number, s.hidden])).toEqual([[1, false], [2, false], [3, true]]);
    expect(doc.losses!.join('\n')).toMatch(/disposition n’est pas recalculée/);
    const title = paragraph(doc, 1, 'Lancement du portail');
    expect(title.title).toBe(true);
    const cell = paragraph(doc, 2, '40 %');
    expect(cell.cell).toEqual({ table: 0, row: 1, col: 1 });
    const note = doc.slides![0]!.notes.find((p) => p.text === 'Remercier Claire')!;
    expect(note.part).toBe('ppt/notesSlides/notesSlide2.xml');

    const after = await app.call('documents.saveNativeVersion', {
      documentId,
      baseVersion: 1,
      blocks: [],
      slides: [
        { part: title.part, paragraph: title.paragraph, text: 'Ouverture du portail des agents' },
        { part: cell.part, paragraph: cell.paragraph, text: '75 %' },
        { part: note.part, paragraph: note.paragraph, text: 'Remercier Claire et Marie Martin' },
      ],
    });
    expect(after.currentVersion).toBe(2);
    const v2 = after.versions[1]!;
    expect(v2).toMatchObject({ version: 2, source: 'imported', note: 'Modifiée dans Project OS' });
    expect(v2.fileName).toMatch(/\.pptx$/);
    // V1 à l'octet ; seules les trois parties touchées diffèrent (masque, disposition, thème, graphique, classeur, image intacts).
    expect(sha(v1.absolutePath)).toBe(v1Sha);
    expect(changedParts(v1.absolutePath, v2.absolutePath)).toEqual(['ppt/slides/slide1.xml', 'ppt/slides/slide2.xml', 'ppt/notesSlides/notesSlide2.xml']);
    expect(readZipPart(v2.absolutePath, 'ppt/slides/slide1.xml')).toContain(`<a:latin typeface="${DECLARED_FONT}"/></a:rPr><a:t>Ouverture du portail des agents</a:t>`);
    // Relue dans Project OS.
    const read = await app.call('documents.readNative', { documentId });
    expect(read.version).toBe(2);
    expect(read.slides![0]!.paragraphs[0]!.text).toBe('Ouverture du portail des agents');
    expect(read.slides![1]!.paragraphs.find((p) => p.cell?.row === 1 && p.cell.col === 1)!.text).toBe('75 %');
    expect(read.slides![0]!.notes.map((p) => p.text)).toEqual(['Rappeler la date de mise en service', 'Remercier Claire et Marie Martin']);
    // La recherche (Ctrl + K) trouve le nouveau texte des notes et du titre.
    const found = (await app.call('search.run', { query: 'Ouverture portail agents' })) as SearchResult;
    expect(found.hits.map((h) => h.title)).toContain('Support du partenaire');
    // La version 1 se relit telle qu'avant.
    const again = await app.call('documents.readNative', { documentId, versionId: v1.id });
    expect(again.slides).toEqual(doc.slides);

    const bin = python('pptx');
    if (bin) {
      const script = 'import sys, json\nfrom pptx import Presentation\np = Presentation(sys.argv[1])\nprint(json.dumps([[s.shapes.title.text if s.shapes.title else None, s.notes_slide.notes_text_frame.text if s.has_notes_slide else None] for s in p.slides]))';
      const out = JSON.parse(execFileSync(bin, ['-I', '-c', script, after.workingPath!], { encoding: 'utf8', timeout: 60_000 })) as [string | null, string | null][];
      expect(out[0]).toEqual(['Ouverture du portail des agents', 'Rappeler la date de mise en service\nRemercier Claire et Marie Martin']);
      expect(out[2]![0]).toBe('Diapositive de réserve');
    }
  });
});

describe('Modifier dans Project OS : classeur Excel reçu', () => {
  it('formats:xlsx:edit — valeurs corrigées sur deux feuilles, version 2 ; formules et recalcul à l’ouverture ; version 1 à l’octet ; parties non touchées identiques ; recherche', async () => {
    const { documentId, v1 } = await importRecu('Suivi du partenaire', writeRecuXlsx(join(env.root, 'suivi.xlsx')));
    const v1Sha = sha(v1.absolutePath);
    const doc = await app.call('documents.readNative', { documentId });
    expect(doc).toMatchObject({ editable: true, refusal: null, blocks: [] });
    expect(doc.slides).toBeUndefined();
    expect(doc.sheets!.map((s) => [s.name, s.locked])).toEqual([['Suivi', null], ['Budget', null], ['Protégée', 'feuille protégée'], ['Paramètres', 'feuille masquée']]);
    expect(doc.losses!.join('\n')).toMatch(/recalculés qu’à l’ouverture dans un tableur/);
    const cell = (sheet: number, ref: string) => doc.sheets![sheet]!.rows.flatMap((r) => r.cells).find((c) => c.ref === ref)!;
    expect(cell(0, 'D2')).toMatchObject({ text: '33,5', locked: 'cellule calculée (formule) : son résultat est recalculé par le tableur' });
    expect(cell(0, 'B2')).toMatchObject({ text: '12,5', kind: 'number', locked: null });
    expect(cell(0, 'C3')).toMatchObject({ text: '01/04/2026', kind: 'date' });

    const after = await app.call('documents.saveNativeVersion', {
      documentId,
      baseVersion: 1,
      blocks: [],
      cells: [
        { sheet: 'Suivi', ref: 'B2', value: '14,25' },
        { sheet: 'Suivi', ref: 'C3', value: '20/04/2026' },
        { sheet: 'Suivi', ref: 'A2', value: 'Recette fonctionnelle' },
        { sheet: 'Budget', ref: 'B1', value: '1 300' },
      ],
    });
    const v2 = after.versions[1]!;
    expect(v2).toMatchObject({ version: 2, source: 'imported', note: 'Modifiée dans Project OS' });
    expect(v2.fileName).toMatch(/\.xlsx$/);
    expect(sha(v1.absolutePath)).toBe(v1Sha);
    expect(changedParts(v1.absolutePath, v2.absolutePath)).toEqual(['xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']);
    const s1 = readZipPart(v2.absolutePath, 'xl/worksheets/sheet1.xml');
    expect(s1).toContain('<f>SUM(B2:B4)</f>');
    expect(s1).toContain('<f t="array" ref="F2:F3">B2:B3*2</f>');
    expect(s1).toContain('<f t="shared" si="0"/>');
    expect(readZipPart(v2.absolutePath, 'xl/worksheets/sheet2.xml')).toContain('<f>B1*Suivi!B2</f>');
    expect(readZipPart(v2.absolutePath, 'xl/workbook.xml')).toContain('fullCalcOnLoad="1"');
    const read = await app.call('documents.readNative', { documentId });
    const cell2 = (sheet: number, ref: string) => read.sheets![sheet]!.rows.flatMap((r) => r.cells).find((c) => c.ref === ref)!;
    expect([cell2(0, 'B2').text, cell2(0, 'C3').text, cell2(0, 'A2').text, cell2(1, 'B1').text]).toEqual(['14,25', '20/04/2026', 'Recette fonctionnelle', '1300']);
    // Résultat enregistré de la formule : inchangé jusqu'à l'ouverture dans un tableur (perte dite).
    expect(cell2(0, 'D2').text).toBe('33,5');
    const found = (await app.call('search.run', { query: 'fonctionnelle' })) as SearchResult;
    expect(found.hits.map((h) => h.title)).toContain('Suivi du partenaire');

    const bin = python('openpyxl');
    if (bin) {
      const script = 'import sys, json\nfrom openpyxl import load_workbook\nwb = load_workbook(sys.argv[1])\ns = wb["Suivi"]\nprint(json.dumps([s["B2"].value, s["A2"].value, s["D2"].value, str(s["C3"].value), wb["Budget"]["B1"].value, wb.calculation.fullCalcOnLoad]))';
      const out = JSON.parse(execFileSync(bin, ['-I', '-c', script, after.workingPath!], { encoding: 'utf8', timeout: 60_000 })) as unknown[];
      expect(out).toEqual([14.25, 'Recette fonctionnelle', '=SUM(B2:B4)', '2026-04-20 00:00:00', 1300, true]);
    }
  });
});

describe('matrice des formats et réponse d’un document Word', () => {
  it('formats:matrice — PPTX et XLSX « Modifier dans Project OS » partiels F2 prouvés par cet essai ; aucun écart bloquant', () => {
    const rows = buildMatrix();
    for (const f of ['pptx', 'xlsx']) {
      const edit = rows.find((r) => r.format.key === f && r.module === 'documents')!.cells.edit;
      expect(edit, f).toMatchObject({ state: 'partial', fidelity: 2, proofs: [PROOF] });
    }
    expect(essentialCells(rows).filter((e) => e.cell.state === 'blocking')).toEqual([]);
  });

  it('document Word : réponse de readNative identique, champ par champ, à celle de la base (j2b lit cette réponse)', async () => {
    const { documentId, v1 } = await importRecu('Courrier', join(CORPUS_DIR, 'texte', 'note.docx'));
    const doc = await app.call('documents.readNative', { documentId });
    expect(Object.keys(doc)).toEqual(['documentId', 'versionId', 'version', 'latestVersion', 'latestVersionId', 'fileName', 'title', 'editable', 'refusal', 'blocks', 'header']);
    expect(doc.documentId).toBe(documentId);
    expect([doc.versionId, doc.latestVersionId]).toEqual([v1.id, v1.id]);
    const { documentId: _d, versionId: _v, latestVersionId: _l, header, ...rest } = doc;
    expect(header).toEqual({ part: 'word/header1.xml', lines: [[{ kind: 'text', text: 'Référence {{reference}}' }]] });
    // Réponse complète obtenue sur la base 94e230be (avant la tranche Doc-G), même fichier du corpus, figée ici mot pour mot ; identique
    // hors `header` (doc-i : l'en-tête de `note.docx` est lu) et hors D-590 (tableau mis en forme dans Word, désormais modifiable) et D-754 (tailles de texte et en-tête en gras montrés).
    expect(rest).toEqual({
      "version": 1,
      "latestVersion": 1,
      "fileName": "v1-DOC-1 Courrier.docx",
      "title": "Courrier",
      "editable": true,
      "refusal": null,
      "blocks": [
        {
          "kind": "text",
          "text": "Note — {{projet}}",
          "links": [],
          "spans": expect.any(Array),
          "styled": true
        },
        {
          "kind": "text",
          "text": "Objectif : {{objectif}}",
          "links": [],
          "spans": [
            {
              "kind": "text",
              "text": "Objectif : {{objectif}}"
            }
          ]
        },
        {
          "kind": "text",
          "text": "Responsable : {{responsable}}",
          "links": [],
          "spans": [
            {
              "kind": "text",
              "text": "Responsable : {{responsable}}"
            }
          ]
        },
        {
          "kind": "text",
          "text": "Rédacteur : {{redacteur}} — statut {{statut}}",
          "links": [],
          "spans": [
            {
              "kind": "text",
              "text": "Rédacteur : {{redacteur}} — statut {{statut}}"
            }
          ]
        },
        {
          "kind": "table",
          "columns": ["Réf.", "Action", "Échéance"],
          "rows": [{ "cells": ["{{actions.ref}}", "{{actions.titre}}", "{{actions.echeance}}"], "links": [[], [], []] }]
        },
        {
          "kind": "text",
          "text": "Généré le {{date}}.",
          "links": [],
          "spans": [
            {
              "kind": "text",
              "text": "Généré le {{date}}."
            }
          ]
        }
      ]
    });
  });
});
