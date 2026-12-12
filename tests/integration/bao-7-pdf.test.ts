/**
 * BAO-7, étape 2 b, résultat 11 (UC-15, UC-29 en partie) : `report.exportPdf` sur une application réelle, avec l'imprimeur
 * d'essai (`tests/helpers/print.ts`) ; l'impression réelle est essayée dans l'application construite
 * (`tests/e2e/bao-7-rapport.spec.ts`). Le HTML reçu par le port est celui de la brique commune `printHtml`, tiré du même texte que
 * le Word : titres et retards présents ; un élément supprimé après le point est absent (résultat 2 bis) ; destination R-41
 * contrôlée **avant** toute lecture ; sans imprimeur `UNSUPPORTED` ; sortie sans `%PDF-` refusée. (Les essais des comptes à
 * lecture partielle ont été retirés avec le mode équipe, D-313.)
 */
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { testEnv, type TestEnv } from '../helpers/backend';
import { FAKE_PDF, fakePrinter, type FakePrinter } from '../helpers/print';

const envs: TestEnv[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const e of envs.splice(0)) e.cleanup();
});

/** Texte lisible d'un document HTML imprimable (balises retirées, entités rendues), une cellule ou un titre par ligne. */
const textOf = (html: string) =>
  html
    .replace(/<style>[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

async function setup(withPrinter = true) {
  const env = testEnv();
  envs.push(env);
  const printer = fakePrinter();
  const app = withPrinter ? env.makeApp({ printer }) : env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const late = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2020-01-06' } });
  const toFinish = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Rédiger la note' });
  await app.call('report.create', { projectId: p.id, reportDate: '2026-11-01', weather: 'good', weatherNote: '' });
  const cur = await app.call('items.get', { id: toFinish.id });
  await app.call('items.transition', { id: toFinish.id, rev: cur.rev, to: 'terminee' });
  await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision confidentielle' });
  const point = await app.call('report.create', { projectId: p.id, reportDate: '2026-11-19', weather: 'bad', weatherNote: 'Fournisseur <absent> & "injoignable"' });
  const out = mkdtempSync(join(tmpdir(), 'bao7-pdf-'));
  return { env, app, printer, p, late, toFinish, point, out };
}
type World = Awaited<ReturnType<typeof setup>>;
const exportPdf = (w: World, name: string, extra: Record<string, unknown> = {}) =>
  w.app.call('report.exportPdf', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, name), ...extra } as never);
const lastHtml = (printer: FakePrinter) => printer.calls[printer.calls.length - 1]!.html;

describe('BAO-7 — rapport en PDF', () => {
  it('PDF écrit ; HTML reçu par le port : même texte que le Word (titres, météo, fait depuis, retards), A4 portrait, texte échappé', async () => {
    const w = await setup();
    const r = await exportPdf(w, 'rapport');
    expect(r.fileName).toBe('rapport.pdf');
    expect(r.written.path).toBe(join(w.out, 'rapport.pdf'));
    expect(readFileSync(r.written.path)).toEqual(Buffer.from(FAKE_PDF));
    expect(w.printer.calls).toHaveLength(1);
    expect(w.printer.calls[0]!.options).toEqual({ orientation: 'portrait', pageSize: 'A4' });
    const html = lastHtml(w.printer);
    expect(html).toContain('Fournisseur &lt;absent&gt; &amp; &quot;injoignable&quot;');
    expect(html).not.toContain('<absent>');
    const text = textOf(html);
    for (const t of ['Météo', 'Fait depuis le dernier point', 'Retards', 'Écarts', 'Décisions attendues', 'Prochaines échéances']) expect(text, t).toContain(t);
    expect(text).toContain(`• Terminé : ${w.toFinish.ref} — Rédiger la note`);
    expect(text.some((l) => l.startsWith(`• ${w.late.ref} — Relancer le fournisseur`))).toBe(true);
    expect(text.join('\n')).toContain('Décision confidentielle');
    // Même texte que le fichier Word du même point (un seul moteur de texte) : chaque ligne du Word est dans le PDF, dans l'ordre.
    const word = await w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'rapport.docx') });
    const wordLines = docxAdapter.read(word.written.path).text.split('\n').map((l) => l.trim()).filter(Boolean);
    let at = 0;
    for (const l of wordLines) {
      const found = text.indexOf(l, at);
      expect(found, l).toBeGreaterThanOrEqual(0);
      at = found + 1;
    }
  });

  it('copie du projet du texte fourni : c’est elle qui est imprimée', async () => {
    const w = await setup();
    const copy = await w.app.call('communications.copyStandard', { projectId: w.p.id, standardKey: 'rapport_comite' });
    await w.app.call('communications.update', { projectId: w.p.id, id: copy.id, title: copy.title, subject: 'Comité de pilotage {{projet}}', body: '## Notre météo\n{{meteo}}', rev: copy.rev });
    await exportPdf(w, 'copie.pdf');
    const text = textOf(lastHtml(w.printer));
    expect(text).toContain('Comité de pilotage Alpha');
    expect(text).toContain('Notre météo');
    expect(text).not.toContain('Fait depuis le dernier point');
  });

  it('destination R-41 avant toute lecture : refus dans l’espace, fichier existant non remplacé sans accord ; rien d’imprimé', async () => {
    const w = await setup();
    const spy = vi.spyOn(w.app, 'call');
    await expect(w.app.call('report.exportPdf', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.env.workspacesDir, 'ws', 'r.pdf') })).rejects.toMatchObject({ code: 'VALIDATION' });
    const existing = join(w.out, 'existant.pdf');
    writeFileSync(existing, 'ancien');
    await expect(exportPdf(w, 'existant.pdf')).rejects.toMatchObject({ code: 'CONFLICT' });
    // Aucune lecture (ni `items.list`, ni rien d'autre) n'a suivi les refus : seul l'appel de l'essai est passé.
    expect(spy.mock.calls.map((c) => c[0])).toEqual(['report.exportPdf', 'report.exportPdf']);
    expect(w.printer.calls).toHaveLength(0);
    expect(readFileSync(existing, 'utf8')).toBe('ancien');
    const r = await exportPdf(w, 'existant.pdf', { overwrite: true });
    expect(r.written.replaced).toBe(true);
    expect(readFileSync(existing).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('sortie du port sans `%PDF-` : refusée, rien d’écrit', async () => {
    const w = await setup();
    w.printer.htmlToPdf = async () => new TextEncoder().encode('pas un pdf');
    await expect(exportPdf(w, 'faux.pdf')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(w.out, 'faux.pdf'))).toBe(false);
  });

  it('sans imprimeur (hors de l’application de bureau) : `UNSUPPORTED`, rien d’écrit', async () => {
    const w = await setup(false);
    await expect(exportPdf(w, 'sans.pdf')).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect(existsSync(join(w.out, 'sans.pdf'))).toBe(false);
  });

});

describe('BAO-7 — rapport en PDF : élément du cliché que le lecteur ne lit plus (résultat 2 bis)', () => {
  it('élément supprimé après le point : absent du PDF (« fait depuis »), alors que le cliché le garde ; témoin avant suppression', async () => {
    const env = testEnv();
    envs.push(env);
    const printer = fakePrinter();
    const app = env.makeApp({ printer });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action gardée' });
    await app.call('report.create', { projectId: p.id, reportDate: '2026-11-01', weather: 'good', weatherNote: '' });
    const gone = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action retirée ensuite' });
    const point = await app.call('report.create', { projectId: p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: '' });
    const out = mkdtempSync(join(tmpdir(), 'bao7-pdf-'));
    const pdf = async (name: string) => {
      await app.call('report.exportPdf', { projectId: p.id, reportId: point.id, targetPath: join(out, name) });
      return textOf(printer.calls[printer.calls.length - 1]!.html).join('\n');
    };
    expect(await pdf('avant.pdf')).toContain(`Nouveau : ${gone.ref} — Action retirée ensuite`);
    await app.call('items.delete', { id: gone.id, rev: (await app.call('items.get', { id: gone.id })).rev } as never);
    const text = await pdf('apres.pdf');
    expect(text).toContain('Action gardée');
    expect(text).not.toContain('Action retirée ensuite');
  });
});
