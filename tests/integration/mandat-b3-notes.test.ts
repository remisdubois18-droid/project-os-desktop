/**
 * Mandat D-288, tranche b3-notes (vague 10 ; L2bis-B4, B5, B6, B8, B10) — `report.exportDeck` sur une application réelle, relu par
 * un lecteur **indépendant du produit** (python-pptx, MIT, essais seulement ; essai sauté et dit s'il manque) et ouvert par
 * LibreOffice s'il est installé :
 * - sans option : dix diapositives, titres reconnus comme titres, aucune note, aucune image ;
 * - avec options : notes écrites par Claire (et provenance demandée), frise des jalons **du point** (un jalon créé après le point
 *   n'y est pas), graphique et photo placés après leur diapositive, texte de remplacement ;
 * - pannes : image illisible ou hostile refusée nommée, aucun fichier écrit ; méthode sans type « Jalon » dite ;
 * - accès limité : Bob, qui ne lit que les actions, n'obtient aucun jalon sur la frise.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { slideNotes } from '../../src/backend/modules/documents/pptx';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { MILESTONE_FRISE_TITLE } from '../../src/core/reports';
import { STORED_JPEG_PASTED, STORED_PNG_PASTED } from '../fixtures/tableau-blanc/images-rangees';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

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
        if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
            pictures.append({'type': shape.image.content_type, 'alt': shape._element.nvPicPr.cNvPr.get('descr')})
    title = slide.shapes.title.text if slide.shapes.title is not None else None
    notes = slide.notes_slide.notes_text_frame.text if slide.has_notes_slide else None
    out.append({'title': title, 'texts': texts, 'notes': notes, 'pictures': pictures})
print(json.dumps(out))
`;
interface ReadSlide {
  title: string | null;
  texts: string[];
  notes: string | null;
  pictures: { type: string; alt: string }[];
}
const python = (): string | null => {
  for (const c of ['/usr/local/bin/python3', '/usr/bin/python3']) if (existsSync(c) && spawnSync(c, ['-I', '-c', 'import pptx'], { stdio: 'ignore' }).status === 0) return c;
  return null;
};
const read = (bin: string, file: string): ReadSlide[] => JSON.parse(execFileSync(bin, ['-I', '-c', READER, file], { encoding: 'utf8', timeout: 60_000 })) as ReadSlide[];
const soffice = (): string | null => ['/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice'].find((c) => existsSync(c)) ?? null;

/** Méthode simple avec un type « Jalon » (trait jalon, rôle date). Données fictives. */
function jalonsMethod(): MethodDefinition {
  const d = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
  d.key = 'exemple.jalons';
  d.version = '1.0.0';
  d.name = 'Méthode avec jalons (essai)';
  d.objectTypes.push({
    key: 'jalon',
    label: 'Jalon',
    pluralLabel: 'Jalons',
    refPrefix: 'J',
    traits: ['milestone'],
    workflow: 'action',
    fields: [{ key: 'date_jalon', label: 'Date', type: 'date' }],
    roles: { date: 'date_jalon' },
  } as never);
  return d;
}

async function setup(method: 'jalons' | 'simple' = 'jalons') {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  if (method === 'jalons') await app.call('methods.importDefinition', { definition: jalonsMethod() });
  const p = await app.call('projects.create', method === 'jalons' ? { name: 'Tablettes', methodKey: 'exemple.jalons', methodVersion: '1.0.0', fields: {} } : { name: 'Tablettes', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2020-01-06' } });
  if (method === 'jalons') {
    const recette = await app.call('items.create', { projectId: p.id, typeKey: 'jalon', title: 'Recette', fields: { date_jalon: '2026-11-10' } });
    await app.call('items.transition', { id: recette.id, rev: recette.rev, to: 'terminee' });
    await app.call('items.create', { projectId: p.id, typeKey: 'jalon', title: 'Mise en service', fields: { date_jalon: '2027-01-12' } });
  }
  const point = await app.call('report.create', { projectId: p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité jeudi' });
  const out = mkdtempSync(join(tmpdir(), 'mandat-b3-notes-'));
  return { app, p, point, out };
}

const DECK = {
  provenanceNotes: true,
  notes: [
    { slide: 'meteo' as const, text: 'Insister sur le commentaire\nDemander l’arbitrage du comité' },
    { slide: 'jalons' as const, text: 'La mise en service reste au 12 janvier' },
  ],
  milestones: true,
  images: [
    { after: 'avancement' as const, title: 'Budget du projet', alt: 'Graphique des totaux du budget', caption: 'Budget relu le jour de l’export', data: STORED_PNG_PASTED },
    { after: 'echeances' as const, title: 'Photo de la salle', alt: 'Salle équipée de tablettes', data: STORED_JPEG_PASTED },
  ],
};

describe('Mandat b3-notes — diaporama d’un point avec notes, frise et images', () => {
  it('sans option : dix diapositives, titres reconnus, aucune note, aucune image', async (t) => {
    const bin = python();
    if (!bin) return t.skip();
    const w = await setup();
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'sans.pptx') });
    const slides = read(bin, r.written.path);
    expect(slides).toHaveLength(10);
    expect(slides.map((s) => s.title)).toEqual(slides.map((s) => s.texts[0]));
    expect(slides[0]!.title).toBe('Tablettes — Rapport d’avancement');
    expect(slides.every((s) => s.notes === null && s.pictures.length === 0)).toBe(true);
    expect(slides.map((s) => s.title)).not.toContain(MILESTONE_FRISE_TITLE);
  }, 120_000);

  it('avec options : notes de Claire puis provenance, frise du point, images placées ; LibreOffice l’ouvre', async (t) => {
    const bin = python();
    if (!bin) return t.skip();
    const w = await setup();
    // Jalon créé après le point : absent de la frise (cliché du point).
    await w.app.call('items.create', { projectId: w.p.id, typeKey: 'jalon', title: 'Jalon tardif', fields: { date_jalon: '2026-12-20' } });
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'avec.pptx'), deck: DECK });
    const slides = read(bin, r.written.path);
    const titles = slides.map((s) => s.title);
    expect(titles).toHaveLength(13);
    expect(titles.slice(titles.indexOf('Avancement'), titles.indexOf('Avancement') + 2)).toEqual(['Avancement', 'Budget du projet']);
    expect(titles.slice(titles.indexOf('Prochaines échéances'), titles.indexOf('Prochaines échéances') + 3)).toEqual(['Prochaines échéances', 'Photo de la salle', MILESTONE_FRISE_TITLE]);
    const meteo = slides.find((s) => s.title === 'Météo')!;
    expect(meteo.notes!.split('\n').slice(0, 2)).toEqual(['Insister sur le commentaire', 'Demander l’arbitrage du comité']);
    expect(meteo.notes).toContain('Données du point d’avancement du 19/11/2026.');
    const frise = slides.find((s) => s.title === MILESTONE_FRISE_TITLE)!;
    expect(frise.texts).toEqual(expect.arrayContaining(['10/11/2026', 'J-1 — Recette', 'Atteint', '12/01/2027', 'J-2 — Mise en service', 'Prévu']));
    expect(JSON.stringify(frise.texts)).not.toContain('Jalon tardif');
    expect(frise.notes!.split('\n')[0]).toBe('La mise en service reste au 12 janvier');
    expect(frise.pictures).toEqual([]);
    expect(slides.find((s) => s.title === 'Budget du projet')!.pictures).toEqual([{ type: 'image/png', alt: 'Graphique des totaux du budget' }]);
    expect(slides.find((s) => s.title === 'Photo de la salle')!.pictures).toEqual([{ type: 'image/jpeg', alt: 'Salle équipée de tablettes' }]);
    // Lecteur des notes du produit (séance) : mêmes notes.
    expect(slideNotes(r.written.path)[1]).toContain('Insister sur le commentaire');
    const lo = soffice();
    if (lo) {
      const profile = mkdtempSync(join(tmpdir(), 'mandat-b3-lo-'));
      execFileSync(lo, [`-env:UserInstallation=file://${profile}`, '--headless', '--convert-to', 'pdf', '--outdir', w.out, r.written.path], { timeout: 120_000, stdio: 'ignore' });
      expect(readdirSync(w.out)).toContain('avec.pdf');
    } else t.annotate('LibreOffice absent : ouverture non essayée');
  }, 180_000);

  it('panne : image illisible ou hostile refusée nommée, aucun fichier écrit', async () => {
    const w = await setup();
    const target = join(w.out, 'refus.pptx');
    const bad = { ...DECK, images: [{ after: 'meteo' as const, title: 'Photo du chantier', alt: 'Photo', data: Buffer.from('ceci n’est pas une image').toString('base64') }] };
    await expect(w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: target, deck: bad })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/« Photo du chantier » refusée : .*Rien n’a été produit\./) });
    const notBase64 = { images: [{ after: 'meteo' as const, title: 'Schéma du réseau', alt: 'Schéma', data: 'pas du base64 !' }] };
    await expect(w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: target, deck: notBase64 })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('« Schéma du réseau » refusée') });
    expect(existsSync(target)).toBe(false);
  }, 120_000);

  it('donnée manquante : méthode sans type « Jalon », la frise le dit', async (t) => {
    const bin = python();
    if (!bin) return t.skip();
    const w = await setup('simple');
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'simple.pptx'), deck: { milestones: true } });
    const frise = read(bin, r.written.path).find((s) => s.title === MILESTONE_FRISE_TITLE)!;
    expect(frise.texts[1]).toContain('aucun type « Jalon »');
  }, 120_000);

  it('accès limité : Bob (actions seulement) n’obtient aucun jalon sur la frise', async (t) => {
    const bin = python();
    if (!bin) return t.skip();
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
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'bob.pptx'), deck: { milestones: true } });
    const slides = read(bin, r.written.path);
    const all = JSON.stringify(slides);
    expect(all).not.toContain('Recette');
    expect(all).not.toContain('Mise en service');
    expect(slides.find((s) => s.title === MILESTONE_FRISE_TITLE)!.texts).toEqual([MILESTONE_FRISE_TITLE, 'Aucun jalon daté au jour du point.']);
  }, 120_000);
});
