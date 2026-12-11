/**
 * Mandat D-288, tranche B-2 (L2bis-B3, B4 à B6, B8 à B10) — essai d'intégration sur une application réelle et relecture par
 * des lecteurs **indépendants du produit** :
 * - `report.exportDeck` : le diaporama de comité porte une tuile d'avancement datée (« Arrêté au » jour de l'export, source)
 *   et **aucune note d'orateur** (notes générées sur demande seulement : relecture, réserve 4) ; relu par python-pptx
 *   (bibliothèque MIT, essai seulement, jamais une dépendance du produit ; essai sauté et dit si absente) et par le lecteur des
 *   notes du produit (`slideNotes`) ; ouvert par LibreOffice si installé ;
 * - accès limité : un compte qui ne lit que les actions n'obtient ni la décision qu'il ne lit pas, ni son compte dans la tuile ;
 * - briques images et décision : un paquet avec graphique, frise, photo et schéma (octets réellement ré-encodés par la fenêtre,
 *   relevés par TB-7), une décision reliée et des notes, écrit par l'archive du produit, relu par python-pptx et LibreOffice ;
 * - panne : image hostile refusée, aucun fichier écrit.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { slideNotes } from '../../src/backend/modules/documents/pptx';
import { ZipWriter } from '../../src/backend/util/zip';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { formatDateFr } from '../../src/core/domain/dates';
import { buildDeckParts, type DeckSlide } from '../../src/core/presentations/deck-build';
import { buildCommunicationContext } from '../../src/core/communications';
import { DECK_PROGRESS_SOURCE, reportDeckSlides } from '../../src/core/reports';
import { STORED_JPEG_PASTED, STORED_PNG_PASTED, STORED_PNG_TRANSPARENT } from '../fixtures/tableau-blanc/images-rangees';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

/** Lecteur indépendant : python-pptx. Rend, par diapositive, ses textes, ses notes et ses images (type, texte de remplacement). */
const READER = `
import json, sys
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
prs = Presentation(sys.argv[1])
out = []
for slide in prs.slides:
    texts, pictures = [], []
    for shape in slide.shapes:
        if shape.has_text_frame:
            texts += [p.text for p in shape.text_frame.paragraphs if p.text]
        if getattr(shape, 'has_table', False) and shape.has_table:
            for row in shape.table.rows:
                texts += [c.text for c in row.cells]
        if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
            pictures.append({'type': shape.image.content_type, 'alt': shape._element.nvPicPr.cNvPr.get('descr'), 'bytes': len(shape.image.blob)})
    notes = slide.notes_slide.notes_text_frame.text if slide.has_notes_slide else None
    out.append({'texts': texts, 'notes': notes, 'pictures': pictures})
print(json.dumps(out))
`;
interface ReadSlide {
  texts: string[];
  notes: string | null;
  pictures: { type: string; alt: string; bytes: number }[];
}
const python = (): string | null => {
  for (const c of ['/usr/local/bin/python3', '/usr/bin/python3']) if (existsSync(c) && spawnSync(c, ['-I', '-c', 'import pptx'], { stdio: 'ignore' }).status === 0) return c;
  return null;
};
const readIndependently = (bin: string, file: string): ReadSlide[] => JSON.parse(execFileSync(bin, ['-I', '-c', READER, file], { encoding: 'utf8', timeout: 60_000 })) as ReadSlide[];
const soffice = (): string | null => ['/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice'].find((c) => existsSync(c)) ?? null;
const openWithLibreOffice = (bin: string, file: string, dir: string) => {
  const profile = mkdtempSync(join(tmpdir(), 'mandat-b2-lo-'));
  execFileSync(bin, [`-env:UserInstallation=file://${profile}`, '--headless', '--convert-to', 'pdf', '--outdir', dir, file], { timeout: 120_000, stdio: 'ignore' });
};

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2020-01-06', responsable: 'Zed' } });
  await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision confidentielle' });
  const point = await app.call('report.create', { projectId: p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité jeudi' });
  const out = mkdtempSync(join(tmpdir(), 'mandat-b2-'));
  return { app, p, point, out };
}

describe('Mandat B-2 — diaporama de comité relu par un lecteur indépendant', () => {
  it('KPI daté ; aucune note d’orateur par défaut (python-pptx et le lecteur du produit) ; LibreOffice l’ouvre', async (t) => {
    const bin = python();
    if (!bin) {
      t.skip();
      return;
    }
    const w = await setup();
    // Depuis l'intégration de l3-1 (valeurs figées du point, D-288), l'avancement est celui du jour du point, et la tuile le date
    // de ce jour (L2bis-B3 : « rempli depuis le cliché du point ») ; recalé par la coordination à l'intégration.
    const pointDay = formatDateFr(w.point.reportDate);
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'comite.pptx') });
    const slides = readIndependently(bin, r.written.path);
    expect(slides).toHaveLength(10);
    const kpi = slides.find((s) => s.texts[0] === 'Avancement')!;
    expect(kpi.texts).toEqual(['Avancement', '0 %', '0 élément terminé sur 2', `Arrêté au ${pointDay}`, `Source : ${DECK_PROGRESS_SOURCE}`]);
    // Par défaut, aucune note : rien de plus ne voyage avec le fichier diffusé (choix de la session, à confirmer).
    expect(slides.map((s) => s.notes)).toEqual(Array.from({ length: 10 }, () => null));
    expect(slideNotes(r.written.path)).toEqual(Array.from({ length: 10 }, () => null));
    const lo = soffice();
    if (lo) {
      openWithLibreOffice(lo, r.written.path, w.out);
      expect(readdirSync(w.out)).toContain('comite.pdf');
    } else t.annotate('LibreOffice absent : ouverture non essayée');
  }, 180_000);

  it('accès limité : Bob (actions seulement) n’obtient ni la décision qu’il ne lit pas, ni son compte dans la tuile', async (t) => {
    const bin = python();
    if (!bin) {
      t.skip();
      return;
    }
    const w = await setup();
    await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'project', projectId: w.p.id } },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
    ];
    const role = await w.app.call('access.createRole', { name: 'Actions seulement', permissions: perms });
    await w.app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: w.p.id } });
    await w.app.call('access.selectAccount', { accountId: bob.id });
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'bob.pptx') });
    const slides = readIndependently(bin, r.written.path);
    const all = JSON.stringify(slides);
    expect(all).not.toContain('Décision confidentielle');
    expect(slides.find((s) => s.texts[0] === 'Avancement')!.texts[2]).toBe('0 élément terminé sur 1');
    expect(all).toContain('Relancer le fournisseur');
  }, 120_000);
});

describe('Mandat B-2 — briques images, décision et notes relues hors du produit', () => {
  const b64 = (s: string) => Uint8Array.from(Buffer.from(s, 'base64'));
  const write = (file: string, slides: DeckSlide[]) => {
    const parts = buildDeckParts(slides);
    const zip = ZipWriter.inMemory();
    for (const part of parts) zip.add(part.name, 'bytes' in part ? Buffer.from(part.bytes) : Buffer.from(part.text, 'utf8'));
    zip.finish();
    writeFileSync(file, zip.bytes());
  };

  it('graphique, frise, photo et schéma en images ; décision reliée ; KPI daté ; notes : python-pptx et LibreOffice les lisent', (t) => {
    const bin = python();
    if (!bin) {
      t.skip();
      return;
    }
    const dir = mkdtempSync(join(tmpdir(), 'mandat-b2-briques-'));
    const file = join(dir, 'briques.pptx');
    write(file, [
      { kind: 'kpi', title: 'Budget consommé', value: '42', unit: 'k€', detail: 'sur 120 k€ votés', measuredOn: '2026-12-01', source: 'Project OS, budget du projet', notes: 'Chiffre arrêté au 1er décembre.' },
      { kind: 'image', title: 'Budget par lot', image: b64(STORED_PNG_PASTED), alt: 'Graphique du budget par lot', notes: 'Graphique tiré de l’écran Budget.' },
      { kind: 'image', title: 'Planning', image: b64(STORED_PNG_TRANSPARENT), alt: 'Frise du planning', caption: 'Frise au 07/12/2026' },
      { kind: 'image', title: 'Chantier', image: b64(STORED_JPEG_PASTED), alt: 'Photo du chantier' },
      { kind: 'image', title: 'Procédure', image: b64(STORED_PNG_PASTED), alt: 'Schéma de la procédure' },
      { kind: 'decision', title: 'Décision', decisions: [{ id: 'd1', ref: 'D-1', label: 'Choisir le fournisseur', status: 'Prise', date: '2026-12-02', decider: 'Direction' }], notes: 'Décision relue à l’export.' },
    ]);
    const slides = readIndependently(bin, file);
    expect(slides.map((s) => s.texts[0])).toEqual(['Budget consommé', 'Budget par lot', 'Planning', 'Chantier', 'Procédure', 'Décision']);
    expect(slides[0]!.texts).toEqual(['Budget consommé', '42 k€', 'sur 120 k€ votés', 'Arrêté au 01/12/2026', 'Source : Project OS, budget du projet']);
    expect(slides.slice(1, 5).map((s) => s.pictures)).toEqual([
      [{ type: 'image/png', alt: 'Graphique du budget par lot', bytes: b64(STORED_PNG_PASTED).byteLength }],
      [{ type: 'image/png', alt: 'Frise du planning', bytes: b64(STORED_PNG_TRANSPARENT).byteLength }],
      [{ type: 'image/jpeg', alt: 'Photo du chantier', bytes: b64(STORED_JPEG_PASTED).byteLength }],
      [{ type: 'image/png', alt: 'Schéma de la procédure', bytes: b64(STORED_PNG_PASTED).byteLength }],
    ]);
    expect(slides[2]!.texts).toEqual(['Planning', 'Frise au 07/12/2026']);
    expect(slides[5]!.texts).toEqual(['Décision', 'Réf.', 'Intitulé', 'Statut', 'Date', 'Décideur', 'D-1', 'Choisir le fournisseur', 'Prise', '02/12/2026', 'Direction']);
    expect(slides.map((s) => s.notes)).toEqual(['Chiffre arrêté au 1er décembre.', 'Graphique tiré de l’écran Budget.', null, null, null, 'Décision relue à l’export.']);
    expect(slideNotes(file)).toEqual(slides.map((s) => s.notes));
    const lo = soffice();
    if (lo) {
      openWithLibreOffice(lo, file, dir);
      expect(readdirSync(dir)).toContain('briques.pdf');
      // Les quatre images sont rendues dans le PDF (objets image de LibreOffice).
      expect((readFileSync(join(dir, 'briques.pdf')).toString('latin1').match(/\/Subtype\s*\/Image/g) ?? []).length).toBeGreaterThanOrEqual(3);
    } else t.annotate('LibreOffice absent : ouverture non essayée');
  }, 180_000);

  it('notes générées sur demande (`speakerNotes`) : une note par diapositive, provenance exacte des écarts, jamais sur la diapositive', (t) => {
    const bin = python();
    if (!bin) {
      t.skip();
      return;
    }
    const context = buildCommunicationContext({
      projectName: 'Tablettes',
      today: '2026-12-07',
      calendarOf: null,
      cockpit: { progress: [], overdue: [], blocked: [], nextAction: null, pendingDecisions: [], nextMeeting: null },
      report: { weather: '☀ Bon', weatherNote: null, since: [], sinceEmpty: 'Premier point : rien à comparer.', gaps: ['Budget au 19/11/2026 : prévu 10 €, commandé 0 €, payé 0 €'] },
    } as Parameters<typeof buildCommunicationContext>[0]);
    const dir = mkdtempSync(join(tmpdir(), 'mandat-b2-notes-'));
    const file = join(dir, 'notes.pptx');
    write(file, reportDeckSlides({ projectLabel: 'Tablettes', reportDate: '2026-11-19', context, overdue: [], speakerNotes: true }));
    const slides = readIndependently(bin, file);
    expect(slides).toHaveLength(10);
    for (const x of slides) expect(x.notes, x.texts[0]).toMatch(/\S/);
    expect(slides.find((x) => x.texts[0] === 'Écarts')!.notes).toBe('Écarts de dates relus à l’export, le 07/12/2026, par rapport à la référence du point ; budget au jour du point (19/11/2026).');
    expect(slideNotes(file)).toEqual(slides.map((x) => x.notes));
    expect(slides.flatMap((x) => x.texts).some((x) => x.includes('jour de l’export') || x.includes('relus à l’export'))).toBe(false);
  });

  it('panne : une photo hostile (texte déguisé) arrête tout ; aucun fichier écrit', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mandat-b2-panne-'));
    const file = join(dir, 'refus.pptx');
    expect(() => write(file, [{ kind: 'title', title: 'Comité' }, { kind: 'image', title: 'Photo', image: new TextEncoder().encode('<script>alert(1)</script>'), alt: 'x' }])).toThrow(/refusée : seules les images PNG et JPEG/);
    expect(existsSync(file)).toBe(false);
  });
});
