/**
 * BAO-7, étape 2 b, résultat 11 (UC-15, UC-29 en partie) : `report.exportPdf` sur une application réelle, avec l'imprimeur
 * d'essai (`tests/helpers/print.ts`) ; l'impression réelle est essayée dans l'application construite
 * (`tests/e2e/bao-7-rapport.spec.ts`). Le HTML reçu par le port est celui de la brique commune `printHtml`, tiré du même texte que
 * le Word : titres et retards présents ; un élément que le compte ne lit pas est absent (résultat 2 bis) ; la ligne du budget
 * d'un point relu par un lecteur partiel est absente (règle des fuites, D9) ; destination R-41 contrôlée **avant** toute
 * lecture ; sans imprimeur `UNSUPPORTED` ; sortie sans `%PDF-` refusée ; aucun refus inscrit.
 */
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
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

const WS = { kind: 'workspace' } as const;
const denials = (app: { requireSession(): { db: { get<T>(sql: string): T | undefined } } }) => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;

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

  it('deux comptes : l’élément que B ne lit pas est absent de son PDF (cliché, fait depuis, décisions) ; aucun refus inscrit', async () => {
    const w = await setup();
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'project', projectId: w.p.id } },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
    ];
    const role = await w.app.call('access.createRole', { name: 'Actions seulement', permissions: perms });
    await w.app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: w.p.id } });
    await exportPdf(w, 'a.pdf');
    expect(textOf(lastHtml(w.printer)).join('\n')).toContain('Décision confidentielle');
    await w.app.call('access.selectAccount', { accountId: bob.id });
    const before = denials(w.app);
    await exportPdf(w, 'b.pdf', { sections: ['risks', 'budget', 'baseline'] });
    const text = textOf(lastHtml(w.printer)).join('\n');
    expect(text).not.toContain('Décision confidentielle');
    expect(text).toContain('Relancer le fournisseur');
    expect(text).toContain('En difficulté');
    expect(denials(w.app)).toBe(before);
    await w.app.call('access.selectAccount', { accountId: camille.id });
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

describe('BAO-7 — rapport en PDF : ligne du budget et lecteur partiel (règle des fuites, D9)', () => {
  /** Ce qui ne vient que de la ligne cachée « Matériel » et des totaux du projet entier. */
  const HIDDEN = [/Matériel/, /7\s?777/, /8\s?277/, /3\s?000/, /\b333\b/, /\b433\b/];

  it('point créé par un lecteur complet, relu par un lecteur partiel : aucune ligne du budget dans son PDF ; témoin : ligne présente', async () => {
    const env = testEnv();
    envs.push(env);
    const printer = fakePrinter();
    const app = env.makeApp({ printer });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.bao7pdf', name: 'Méthode PDF' });
    const def: MethodDefinition = withRecommendedFinance(draft.definition);
    (def.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: draft.key, fields: { enveloppe_budgetaire: 5000 } })).id;
    const line = async (title: string, fields: Record<string, unknown>) => (await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title, fields } as never)).id;
    const licences = await line('Licences', { montant_prevu: 2000, montant_engage: 500, montant_realise: 100, categorie: 'logiciel', nature: 'fonctionnement', date_commande: '2026-03-12' });
    await line('Matériel', { montant_prevu: 1000, montant_engage: 7777, montant_realise: 333, categorie: 'materiel', nature: 'investissement', date_commande: '2027-05-02' });
    const admin = (await app.call('access.enableTeam', { confirm: true, accountName: 'Admin' })).currentAccount!;
    const basile = await app.call('access.createAccount', { name: 'Basile' });
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const role = await app.call('access.createRole', { name: 'Licences seulement', permissions: [group('projects'), group('finance'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: licences } }] });
    await app.call('access.assign', { accountId: basile.id, roleId: role.id, scope: WS });
    const created = await app.call('report.create', { projectId, reportDate: '2026-06-01', weather: 'good', weatherNote: '' } as never);
    const pdf = (name: string) => app.call('report.exportPdf', { projectId, reportId: created.id, targetPath: join(env.root, name), sections: ['budget'] });
    // Témoin : l'administrateur (lecteur de tout le projet) imprime la ligne d'écart du budget, totaux du projet entier.
    await pdf('admin.pdf');
    expect(textOf(printer.calls[0]!.html).join('\n')).toMatch(/Budget au 01\/06\/2026 : prévu 3\s000 €, commandé 8\s277 €, payé 433 €/);
    await app.call('access.selectAccount', { accountId: basile.id });
    const before = denials(app);
    await pdf('basile.pdf');
    const text = textOf(printer.calls[1]!.html).join('\n');
    expect(text).toContain('Refonte intranet');
    expect(text).not.toContain('Budget au');
    for (const h of HIDDEN) expect(text, String(h)).not.toMatch(h);
    expect(denials(app)).toBe(before);
    await app.call('access.selectAccount', { accountId: admin.id });
  }, 60_000);
});
