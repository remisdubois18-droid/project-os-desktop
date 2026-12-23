/**
 * Mandat D-288, tranche b3-editeur (vague 11 ; L2bis-B1, B7) — l'API réelle (base temporaire) sur le diaporama d'un point :
 * exporté avec des notes et une photo (b3-notes), rangé comme document du projet, puis modifié dans Project OS
 * (`documents.saveNativeVersion`, `slideOrder`) : réordonné, une diapositive dupliquée (notes comprises), une retirée, une cellule
 * de tableau corrigée. Version 2 écrite, version 1 intacte à l'octet ; version 2 relue par un lecteur **indépendant du produit**
 * (python-pptx, MIT, essais seulement ; essai sauté et dit s'il manque) et convertie par LibreOffice s'il est installé.
 * Pannes : duplication d'une diapositive à graphique refusée avec son motif ; partie inconnue ; présentation vidée ; version
 * concurrente — rien n'est écrit.
 *
 * Dépend du passage demandé à la coordination (contrat `documents.saveNativeVersion` : `slideOrder` ; service des documents).
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { slideNotes } from '../../src/backend/modules/documents/pptx';
import { COPY_LOCK_CHART } from '../../src/core/presentations/slide-order';
import { methodePV } from '../fixtures/bao14/methode';
import { writeRecuPptx } from '../fixtures/formats/recus-builder';
import { STORED_PNG_PASTED } from '../fixtures/tableau-blanc/images-rangees';
import { testEnv, type TestEnv } from '../helpers/backend';
import { pathToFileURL } from 'node:url';
import { existsSync, readFileSync } from '../../src/backend/util/fs';

let env: TestEnv;
afterEach(() => env?.cleanup());

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const READER = `
import json, sys
from pptx import Presentation
prs = Presentation(sys.argv[1])
out = []
for slide in prs.slides:
    title = slide.shapes.title.text if slide.shapes.title is not None else None
    notes = slide.notes_slide.notes_text_frame.text if slide.has_notes_slide else None
    cells = [c.text for sh in slide.shapes if sh.has_table for r in sh.table.rows for c in r.cells]
    pictures = len([sh for sh in slide.shapes if sh.shape_type == 13])
    out.append({'id': slide.slide_id, 'title': title, 'notes': notes, 'cells': cells, 'pictures': pictures})
print(json.dumps(out))
`;
interface ReadSlide {
  id: number;
  title: string | null;
  notes: string | null;
  cells: string[];
  pictures: number;
}
const python = (): string | null => {
  for (const c of ['/usr/local/bin/python3', '/usr/bin/python3']) if (existsSync(c) && spawnSync(c, ['-I', '-c', 'import pptx'], { stdio: 'ignore' }).status === 0) return c;
  return null;
};
const read = (bin: string, file: string): ReadSlide[] => JSON.parse(execFileSync(bin, ['-I', '-c', READER, file], { encoding: 'utf8', timeout: 60_000 })) as ReadSlide[];
const soffice = (): string | null => ['/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice'].find((c) => existsSync(c)) ?? null;

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: methodePV('test.recette') });
  const p = await app.call('projects.create', { name: 'Tablettes', code: 'TAB', methodKey: 'test.recette' });
  const point = await app.call('report.create', { projectId: p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité jeudi' });
  const out = mkdtempSync(join(tmpdir(), 'mandat-b3-editeur-'));
  return { app, p, point, out };
}

/** Diaporama du point avec une note sur « Météo » et une photo, rangé comme document du projet (version 1). */
async function deckDocument(w: Awaited<ReturnType<typeof setup>>) {
  const deck = { notes: [{ slide: 'meteo' as const, text: 'Insister sur le commentaire' }], images: [{ after: 'meteo' as const, title: 'Photo de la salle', alt: 'Salle équipée', data: STORED_PNG_PASTED }] };
  const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'comite.pptx'), deck });
  const d = await w.app.call('documents.importFile', { projectId: w.p.id, typeKey: 'document', sourcePath: r.written.path, title: 'Diaporama du comité' });
  return { documentId: d.item.id, v1: d.versions[0]! };
}

describe('Mandat b3-editeur — réordonner, dupliquer, retirer dans Project OS', () => {
  it('version 2 écrite (ordre, copie avec notes, retrait, cellule) ; version 1 intacte à l’octet ; python-pptx et LibreOffice la lisent', async (t) => {
    const w = await setup();
    const { documentId, v1 } = await deckDocument(w);
    const v1Sha = sha(v1.absolutePath);
    const doc = await w.app.call('documents.readNative', { documentId });
    const slides = doc.slides!;
    expect(slides.every((s) => s.copyLock === null)).toBe(true);
    const at = (title: string) => slides.find((s) => s.paragraphs.some((p) => p.title && p.text === title))!;
    const meteo = at('Météo');
    const photo = at('Photo de la salle');
    const first = slides[0]!;
    const table = slides.find((s) => s.paragraphs.some((p) => p.cell !== null))!;
    const cell = table.paragraphs.find((p) => p.cell?.row === 0 && p.cell.col === 0)!;
    // Photo avant « Météo », « Météo » dupliquée à la fin, première diapositive retirée ; une cellule corrigée.
    const rest = slides.map((s) => s.part).filter((p) => p !== first.part && p !== meteo.part && p !== photo.part);
    const order = [photo.part, meteo.part, ...rest, meteo.part];
    const saved = await w.app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slides: [{ part: cell.part, paragraph: cell.paragraph, text: 'Référence' }], slideOrder: order });
    expect(saved.versions.map((v) => v.version)).toEqual([1, 2]);
    expect(sha(v1.absolutePath)).toBe(v1Sha);
    // Les lecteurs d'ici sont d'autres programmes : ils lisent la copie de travail, identique à la version 2.
    const v2 = saved.workingPath!;
    expect(v2.endsWith('.pptx')).toBe(true);

    const again = (await w.app.call('documents.readNative', { documentId })).slides!;
    const titles = again.map((s) => s.paragraphs.find((p) => p.title)?.text);
    expect(titles).toHaveLength(order.length);
    expect(titles[0]).toBe('Photo de la salle');
    expect(titles[1]).toBe('Météo');
    expect(titles.at(-1)).toBe('Météo');
    expect(titles).not.toContain(first.paragraphs.find((p) => p.title)!.text);
    expect(again.at(-1)!.notes.map((p) => p.text)).toEqual(['Insister sur le commentaire']);
    expect(again.flatMap((s) => s.paragraphs).some((p) => p.cell !== null && p.text === 'Référence')).toBe(true);
    // Lecteur des notes de la séance (produit) : la copie porte les notes de son original.
    const notes = slideNotes(v2);
    expect(notes[1]).toBe('Insister sur le commentaire');
    expect(notes.at(-1)).toBe('Insister sur le commentaire');

    const bin = python();
    if (!bin) {
      t.annotate('python-pptx absent : relecture indépendante non jouée');
    } else {
      const s2 = read(bin, v2);
      expect(s2.map((s) => s.title)).toEqual(titles);
      expect(new Set(s2.map((s) => s.id)).size).toBe(s2.length);
      expect(s2[0]!.pictures).toBe(1);
      expect(s2.at(-1)!.notes).toBe('Insister sur le commentaire');
      expect(s2.flatMap((s) => s.cells)).toContain('Référence');
      // Version 1 relue : ordre d'origine, rien de changé.
      const older = join(env.root, 'version-1.pptx');
      writeFileSync(older, readFileSync(v1.absolutePath));
      expect(read(bin, older).map((s) => s.title)).toEqual(slides.map((s) => s.paragraphs.find((p) => p.title)?.text));
    }
    const lo = soffice();
    if (lo) {
      const profile = mkdtempSync(join(tmpdir(), 'mandat-b3-editeur-lo-'));
      const pdfDir = mkdtempSync(join(tmpdir(), 'mandat-b3-editeur-pdf-'));
      execFileSync(lo, [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--convert-to', 'pdf', '--outdir', pdfDir, v2], { timeout: 120_000, stdio: 'ignore' });
      expect(readdirSync(pdfDir).some((f) => f.endsWith('.pdf'))).toBe(true);
    } else t.annotate('LibreOffice absent : ouverture non essayée');
  }, 240_000);

  it('pannes : duplication d’une diapositive à graphique refusée avec son motif ; partie inconnue ; présentation vidée ; version concurrente — rien n’est écrit', async () => {
    const w = await setup();
    const recu = await w.app.call('documents.importFile', { projectId: w.p.id, typeKey: 'document', sourcePath: writeRecuPptx(join(w.out, 'support.pptx')), title: 'Support du partenaire' });
    const documentId = recu.item.id;
    const doc = await w.app.call('documents.readNative', { documentId });
    const parts = doc.slides!.map((s) => s.part);
    expect(doc.slides!.map((s) => s.copyLock)).toEqual([null, COPY_LOCK_CHART, null]);
    await expect(w.app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slideOrder: [parts[0]!, parts[1]!, parts[1]!, parts[2]!] })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Ordre des diapositives refusé : la diapositive 2 ne se duplique pas dans Project OS (graphique (partie propre à la diapositive)). Rien n’a été enregistré.',
    });
    await expect(w.app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slideOrder: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slideOrder: ['ppt/slides/slide9.xml'] })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’est pas une diapositive') });
    expect((await w.app.call('documents.get', { documentId })).versions).toHaveLength(1);
    // Version concurrente : une version 2 arrive ; l'ordre envoyé sur la base 1 est refusé (CONFLICT), rien n'est écrit.
    await w.app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slideOrder: [parts[2]!, parts[0]!, parts[1]!] });
    await expect(w.app.call('documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: [], slideOrder: [parts[1]!, parts[0]!, parts[2]!] })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await w.app.call('documents.get', { documentId })).versions).toHaveLength(2);
  }, 120_000);
});
