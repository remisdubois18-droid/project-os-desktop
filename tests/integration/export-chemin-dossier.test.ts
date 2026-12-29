/**
 * EXPORT-CHEMIN-DOSSIER (CH-286, CH-12, demande de BAO-22) — témoins de conduite des huit exports qui refusaient eux-mêmes
 * un chemin tapé qui est un dossier, et du paquet de méthode. La conduite existait avant la factorisation : ces essais
 * sont verts dès le départ et prouvés par les mutations (journal de la fiche). Montages repris des essais existants
 * (`bao8-export`, `bao22-dossier-refus-dossier`, `t9-impression-api`, `plan-pdf-api`, `schemas-t4-export`,
 * `bao-16-tableau-de-bord`, `bao-16-portefeuille`, `studio`) ; dossiers créés sous `env.root`, hors de l'espace.
 */
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { diagramSvg } from '../../src/core/diagrams';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { sampleProcedure } from '../fixtures/schemas/models';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const PHRASE = 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.';
const BAD_NAME = 'Ce nom de fichier n’est pas utilisable : évitez les « : », les noms réservés de Windows et les noms de programmes.';
const TODAY = '2031-02-01';
let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let financeProject: string;
let noteProject: string;
let actionId: string;
let simpleProject: string;
let dossierId: string;
let diagramId: string;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  // Budget, tableau de bord et portefeuille (montages `bao8-export`, `bao-16-tableau-de-bord`).
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.dossier', name: 'Méthode des exports' });
  const def: MethodDefinition = withRecommendedRisks(withRecommendedFinance(draft.definition));
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  financeProject = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key })).id;
  await app.call('items.create', { projectId: financeProject, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 1500 } } as never);
  // Tableau et frise (montages `t9-impression-api`, `plan-pdf-api`).
  const note = noteMethod();
  note.views.push({ key: 'tableau', label: 'Tableau des actions', kind: 'kanban', typeKeys: ['action'], columns: ['ref', 'title', 'state'] });
  await app.call('methods.importDefinition', { definition: note });
  noteProject = (await app.call('projects.create', { name: 'Projet des notes', code: 'NOT', methodKey: NOTE_METHOD_KEY })).id;
  actionId = (await app.call('items.create', { projectId: noteProject, typeKey: 'action', title: 'Recenser les besoins', fields: { debut: '2031-10-13', echeance: '2031-10-15' } })).id;
  // Dossier d'opportunité et schéma (montages `bao22-dossier-refus-dossier`, `schemas-t4-export`).
  simpleProject = (await app.call('projects.create', { name: 'Premier projet', methodKey: 'builtin.simple' })).id;
  dossierId = (await app.call('analysis.create', { projectId: simpleProject, kind: 'opportunity', title: 'Dossier' })).id;
  diagramId = (await app.call('documents.createDiagram', { projectId: simpleProject, typeKey: 'document', title: 'Procédure', content: sampleProcedure() })).item.id;
});
afterEach(() => env.cleanup());

interface Method {
  name: string;
  ext: string;
  pdf: boolean;
  run: (targetPath: string) => Promise<{ path: string }>;
}

const pngBase64 = () => {
  const { width, height } = diagramSvg(sampleProcedure(), { title: 'Procédure' });
  return Buffer.from(makePng(width, height)).toString('base64');
};

const METHODS: Method[] = [
  { name: 'budget (finance.exportBudget)', ext: '.pdf', pdf: true, run: (targetPath) => app.call('finance.exportBudget', { projectId: financeProject, format: 'pdf', targetPath } as never) },
  { name: 'dossier d’opportunité (analysis.exportPdf)', ext: '.pdf', pdf: true, run: (targetPath) => app.call('analysis.exportPdf', { projectId: simpleProject, id: dossierId, targetPath }) },
  {
    name: 'tableau (documents.exportBoardPdf)',
    ext: '.pdf',
    pdf: true,
    run: (targetPath) => app.call('documents.exportBoardPdf', { projectId: noteProject, viewKey: 'tableau', columns: [{ label: 'À faire', itemIds: [actionId] }], targetPath }),
  },
  {
    name: 'frise (documents.exportTimelinePdf)',
    ext: '.pdf',
    pdf: true,
    run: (targetPath) => app.call('documents.exportTimelinePdf', { projectId: noteProject, viewKey: 'planning', scale: 'day', groupBy: 'none', groups: [{ label: null, itemIds: [actionId] }], unplannedIds: [], targetPath }),
  },
  {
    name: 'Gantt (documents.exportGanttPdf)',
    ext: '.pdf',
    pdf: true,
    run: (targetPath) => app.call('documents.exportGanttPdf', { projectId: noteProject, viewKey: 'planning', scale: 'day', fit: 'page', rowIds: [actionId], links: true, targetPath }),
  },
  { name: 'schéma SVG (documents.exportDiagram)', ext: '.svg', pdf: false, run: (targetPath) => app.call('documents.exportDiagram', { documentId: diagramId, format: 'svg', targetPath }) },
  { name: 'schéma PNG (documents.exportDiagramPng)', ext: '.png', pdf: false, run: (targetPath) => app.call('documents.exportDiagramPng', { documentId: diagramId, png: pngBase64(), targetPath }) },
  {
    name: 'tableau de bord (documents.exportDashboard)',
    ext: '.pdf',
    pdf: true,
    run: (targetPath) => app.call('documents.exportDashboard', { projectId: financeProject, today: TODAY, sections: [], format: 'pdf', targetPath }),
  },
  {
    name: 'portefeuille (documents.exportPortfolio)',
    ext: '.pdf',
    pdf: true,
    run: (targetPath) => app.call('documents.exportPortfolio', { today: TODAY, projectIds: [financeProject], format: 'pdf', targetPath }),
  },
  {
    name: 'fiche de méthode (documents.exportMethod)',
    ext: '.pdf',
    pdf: true,
    run: (targetPath) => app.call('documents.exportMethod', { key: 'builtin.simple', version: simpleMethod.version, format: 'pdf', targetPath }),
  },
];
const byName = (prefix: string) => METHODS.find((m) => m.name.startsWith(prefix))!;

const refusal = async (call: Promise<unknown>): Promise<{ code: string; message: string; details?: unknown }> => {
  try {
    await call;
  } catch (e) {
    return e as { code: string; message: string; details?: unknown };
  }
  throw new Error('Un refus était attendu.');
};

const exportPack = (path: string) => app.call('studio.exportPack', { key: 'builtin.simple', version: '1.0.0', path });

describe('Hugo : un chemin tapé qui est un dossier existant est refusé', () => {
  it.each(METHODS)('$name', async (m) => {
    for (const name of ['Exports', `Exports${m.ext}`]) {
      const dir = join(env.root, name);
      mkdirSync(dir);
      const e = await refusal(m.run(dir));
      expect(e).toMatchObject({ code: 'VALIDATION', message: PHRASE });
      expect((e.details as { path?: string } | undefined)?.path).toBe(dir);
      expect(readdirSync(dir)).toEqual([]);
    }
    // Rien n'est écrit à côté du dossier « Exports » (pas de « Exports.<ext> » fabriqué) ; aucune impression.
    expect(readdirSync(join(env.root, `Exports${m.ext}`))).toEqual([]);
    expect(existsSync(join(env.root, `Exports${m.ext}${m.ext}`))).toBe(false);
    if (m.pdf) expect(printer.calls).toHaveLength(0);
  });
});

describe('Nadia : paquet de méthode vers un dossier existant', () => {
  it('même phrase, aucun détail (comme avant)', async () => {
    const dir = join(env.root, 'Paquets');
    mkdirSync(dir);
    const e = await refusal(exportPack(dir));
    expect(e).toMatchObject({ code: 'VALIDATION', message: PHRASE });
    expect(e.details).toBeUndefined();
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe('Léa : ordre des contrôles gardé', () => {
  // Sous Windows, un dossier « a:b » ne peut pas exister (« : » interdit dans un nom) : la situation n'a pas lieu, essai sauté.
  it.skipIf(process.platform === 'win32').each(['tableau', 'frise', 'schéma SVG', 'tableau de bord'])('%s : un dossier existant « a:b » est refusé par le nom, pas par le dossier', async (prefix) => {
    const dir = join(env.root, 'a:b');
    mkdirSync(dir);
    const e = await refusal(byName(prefix).run(dir));
    expect(e).toMatchObject({ code: 'VALIDATION', message: BAD_NAME });
  });

  it('budget : un dossier existant dans l’espace est refusé par la phrase du dossier (avant le contrôle de l’espace)', async () => {
    const dir = join(env.workspacesDir, 'ws', 'Exports');
    mkdirSync(dir);
    const e = await refusal(byName('budget').run(dir));
    expect(e).toMatchObject({ code: 'VALIDATION', message: PHRASE });
  });

  it('paquet : le même dossier dans l’espace est refusé par la phrase de l’espace (ordre de packs.ts gardé)', async () => {
    const dir = join(env.workspacesDir, 'ws', 'Exports');
    mkdirSync(dir);
    const e = await refusal(exportPack(dir));
    expect(e).toMatchObject({ code: 'VALIDATION', message: 'Le paquet de méthode exporté doit se trouver en dehors du dossier de l’Espace de travail ouvert.' });
  });
});

describe('témoin : un nom neuf est permis', () => {
  it.each(METHODS)('$name', async (m) => {
    const target = join(env.root, `Neuf${m.ext}`);
    const r = await m.run(target);
    expect(r.path).toBe(target);
    expect(existsSync(target)).toBe(true);
  });

  it('paquet de méthode', async () => {
    const target = join(env.root, 'methode.json');
    expect((await exportPack(target)).path).toBe(target);
    expect(existsSync(target)).toBe(true);
  });
});
