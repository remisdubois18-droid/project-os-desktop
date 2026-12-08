/**
 * Mandat D-288, tranche v4-suites — sur l'application réelle (intégration).
 *
 * E (passage l3-5 P1, BAO-16) : Claire diffuse le point de janvier en PDF ; l'export du tableau de bord (PDF et classeur) dit, sous
 * « Avancement », la phrase de l'écran (`editionsExcludedText`) ; lecture des points en échec : la phrase de l'écran
 * (`EDITIONS_UNREAD_TEXT`) ; encart « Avancement » non repris : `report.list` n'est pas lu, rien n'est dit ; aucun refus inscrit.
 *
 * F (passage l3-5 P2, export anonymisé) : une action en retard confiée à « Jean Dupont » (nom saisi, sans compte ni personne de
 * l'équipe), un point, puis l'action réaffectée à Claire : l'export anonymisé ne contient plus « Jean Dupont » ; le retard du point
 * porte un pseudonyme « Personne N ».
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { readSheet } from '../../src/core/imports/xlsx';
import { EDITIONS_UNREAD_TEXT, editionsExcludedText } from '../../src/core/reports/edition-progress';
import { attachEdition, storeExport, type Caller } from '../../src/renderer/features/reports/diffuse-steps';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
afterEach(() => env?.cleanup());

/* ------------------------------------------------------------------ E — export du tableau de bord */

async function world() {
  env = testEnv();
  const printer = fakePrinter();
  const app: BackendApp = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
  const def: MethodDefinition = { ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.v4s', name: 'Méthode du comité (v4-suites)' };
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.v4s' });
  await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Cadrer', fields: { responsable: 'Claire', charge: 1 } });
  const src = join(env.root, 'sources');
  mkdirSync(src, { recursive: true });
  const f = join(src, 'plan.pdf');
  writeFileSync(f, makePdf(1));
  await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: f, title: 'Plan de déploiement' });
  const out = mkdtempSync(join(tmpdir(), 'v4-suites-'));
  const point = await app.call('report.create', { projectId: p.id, reportDate: '2027-01-14', weather: 'watch', weatherNote: 'Comité de janvier' });
  return { app, printer, def, p, out, point };
}
type W = Awaited<ReturnType<typeof world>>;

const denials = (w: W) => w.app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

/** « Diffuser… » en PDF, tel que l'écran l'enchaîne (étapes communes `diffuse-steps`) : export, rangement, rattachement. */
async function diffusePdf(w: W) {
  const call = ((m: never, prm: never) => w.app.call(m, prm)) as unknown as Caller;
  const report = await w.app.call('report.get', { id: w.point.id });
  const stored = await storeExport(call, { projectId: w.p.id, report, kind: 'pdf', typeKey: 'document', documentId: null, target: { path: join(w.out, 'edition-janvier.pdf'), replaceConfirmed: false }, sections: [] });
  await attachEdition(call, w.point.id, stored);
  return stored;
}

const rowsOf = (file: string) => readSheet(zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8'), [], new Set(), false).records.map((r) => r.cells.filter((c) => c !== ''));
async function exportBoth(w: W, name: string) {
  await w.app.call('documents.exportDashboard', { projectId: w.p.id, today: '2027-01-20', sections: [], format: 'pdf', targetPath: join(w.out, `${name}.pdf`) });
  const html = w.printer.calls[w.printer.calls.length - 1]!.html;
  const x = await w.app.call('documents.exportDashboard', { projectId: w.p.id, today: '2027-01-20', sections: [], format: 'xlsx', targetPath: join(w.out, `${name}.xlsx`) });
  return { html, rows: rowsOf(x.path) };
}
/** Appels de l'application pendant `fn` ; `fail` : méthodes qui échouent (panne simulée). */
async function spied<T>(w: W, fn: () => Promise<T>, fail: readonly string[] = []): Promise<{ result: T; calls: string[] }> {
  const calls: string[] = [];
  const real = w.app.call.bind(w.app);
  (w.app as { call: unknown }).call = (m: string, prm: unknown) => {
    calls.push(m);
    if (fail.includes(m)) return Promise.reject(new Error('Base occupée'));
    return (real as (m: string, p: unknown) => Promise<unknown>)(m, prm);
  };
  try {
    return { result: await fn(), calls };
  } finally {
    (w.app as { call: unknown }).call = real;
  }
}

describe('v4-suites E — l’export du tableau de bord dit qu’une édition diffusée n’est pas comptée', () => {
  it('PDF et classeur : la phrase de l’écran sous « Avancement » ; avant la diffusion, rien ; aucun refus inscrit', async () => {
    const w = await world();
    const phrase = editionsExcludedText(1);
    const before = await exportBoth(w, 'avant');
    expect(before.html).not.toContain('édition diffusée');
    expect(JSON.stringify(before.rows)).not.toContain('édition diffusée');
    await diffusePdf(w);
    const n = denials(w);
    const after = await exportBoth(w, 'apres');
    expect(denials(w)).toBe(n);
    // PDF : la phrase suit le tableau « Avancement », avant le tableau suivant.
    const html = after.html;
    const at = html.indexOf(phrase);
    expect(at).toBeGreaterThan(html.indexOf('<h2>Avancement'));
    expect(at).toBeLessThan(html.indexOf('<h2>', html.indexOf('<h2>Avancement') + 1));
    // Classeur : la phrase, une fois, juste après les lignes de l'avancement.
    const flat = after.rows.map((r) => r.join(' | '));
    expect(flat.filter((r) => r.includes(phrase))).toHaveLength(1);
    const docRow = flat.findIndex((r) => r.startsWith('Documents |'));
    expect(flat.findIndex((r) => r.includes(phrase))).toBeGreaterThan(docRow);
    // Les lignes de l'avancement elles-mêmes ne changent pas (l3-5) : seule la phrase s'ajoute.
    expect(flat.filter((r) => !r.includes(phrase) && r !== 'Remarques')).toEqual(before.rows.map((r) => r.join(' | ')).filter((r) => r !== 'Remarques'));
  }, 120_000);

  it('lecture des points en échec : le fichier dit la phrase de l’écran, au lieu de recompter en silence', async () => {
    const w = await world();
    await diffusePdf(w);
    const { result } = await spied(w, () => exportBoth(w, 'panne'), ['report.list']);
    expect(result.html).toContain(EDITIONS_UNREAD_TEXT);
    expect(JSON.stringify(result.rows)).toContain(EDITIONS_UNREAD_TEXT);
    expect(result.html).not.toContain(editionsExcludedText(1));
  }, 120_000);

  it('relance 1 — aperçu des droits illisible (`access.myPermissions` en échec) : `report.list` non lu, le fichier le dit', async () => {
    const w = await world();
    await diffusePdf(w);
    const { result, calls } = await spied(w, () => exportBoth(w, 'droits'), ['access.myPermissions']);
    expect(calls).not.toContain('report.list');
    expect(result.html).toContain(EDITIONS_UNREAD_TEXT);
    expect(JSON.stringify(result.rows)).toContain(EDITIONS_UNREAD_TEXT);
  }, 120_000);

  it('encart « Avancement » non repris : `report.list` n’est pas lu, aucune phrase ; compte sans la lecture des points : rien lu, aucun refus', async () => {
    const w = await world();
    await diffusePdf(w);
    const detail = await w.app.call('projects.get', { id: w.p.id });
    const order = ['builtin:prochaine-action', 'builtin:prochaine-reunion', 'builtin:prochain-jalon', 'builtin:retards', 'builtin:blocages', 'builtin:decisions', 'builtin:alertes', 'builtin:propositions', 'builtin:activite', 'builtin:avancement'];
    await w.app.call('ui.setPreferences', { scope: `dashboard:${detail.method.key}`, data: { format: 'project-os/ui-dashboard', version: 1, methodKey: detail.method.key, seenMethodVersion: detail.method.version, order, hidden: ['builtin:avancement'], known: order } });
    const hidden = await spied(w, () => exportBoth(w, 'masque'));
    expect(hidden.calls).not.toContain('report.list');
    expect(hidden.result.html).not.toContain('<h2>Avancement');
    expect(hidden.result.html).not.toContain('édition');
    await w.app.call('ui.setPreferences', { scope: `dashboard:${detail.method.key}`, data: null } as never).catch(() => undefined);

    // Accès limité (espace d'équipe simulé, D-291 Q25) : un compte qui lit les éléments sans la lecture des points.
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const perms: AccessPermission[] = [{ grant: { kind: 'capability', method: 'projects.get' }, scope }, { grant: { kind: 'group', group: 'items', nature: 'read' }, scope }, { grant: { kind: 'capability', method: 'documents.exportDashboard' }, scope }];
    const sans = await w.app.call('access.createAccount', { name: 'Sans points' });
    await w.app.call('access.assign', { accountId: sans.id, roleId: (await w.app.call('access.createRole', { name: 'Éléments sans points', permissions: perms })).id, scope });
    await w.app.call('access.selectAccount', { accountId: sans.id });
    const n = denials(w);
    const limited = await spied(w, async () => {
      const x = await w.app.call('documents.exportDashboard', { projectId: w.p.id, today: '2027-01-20', sections: [], format: 'xlsx', targetPath: join(w.out, 'sans.xlsx') });
      return rowsOf(x.path);
    });
    expect(limited.calls).not.toContain('report.list');
    expect(JSON.stringify(limited.result)).not.toContain('édition');
    expect(denials(w)).toBe(n);
    await w.app.call('access.selectAccount', { accountId: camille.id });
  }, 120_000);
});

/* ------------------------------------------------------------------ F — export anonymisé */

describe('v4-suites F — l’export anonymisé ne laisse en clair aucun nom saisi à la main', () => {
  it('retard confié à « Jean Dupont », point, réaffecté à Claire : « Jean Dupont » absent de l’export, pseudonyme « Personne N » au point', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
    await app.call('methods.importDefinition', { definition: { ...pilotageSimpleMethod(), key: 'essai.v4sf', name: 'Méthode du comité (anonymisation)' } });
    const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.v4sf' });
    // « Jean Dupont » : nom saisi dans l'élément (ni compte, ni personne de l'équipe).
    const late = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2027-06-01', responsable: 'Jean Dupont' } });
    const point = await app.call('report.create', { projectId: p.id, reportDate: '2027-06-15', weather: 'watch', weatherNote: 'Comité de juin' });
    expect((await app.call('report.get', { id: point.id })).frozen?.overdue.map((e) => e.assignee)).toEqual(['Jean Dupont']);
    const cur = await app.call('items.get', { id: late.id });
    await app.call('items.update', { id: cur.id, rev: cur.rev, fields: { ...cur.fields, responsable: 'Claire' } });

    // Témoin : l'export en clair garde le nom (point et historique).
    const clair = join(env.root, 'clair.json');
    await app.call('backup.exportData', { destination: clair, plain: true });
    expect(readFileSync(clair, 'utf8')).toContain('Jean Dupont');

    const dest = join(env.root, 'anonyme.json');
    await app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(dest, 'utf8');
    expect(text).not.toContain('Jean Dupont');
    expect(text).not.toMatch(/Dupont/);
    const doc = JSON.parse(text) as { tables: { name: string; columns: string[]; rows: Record<string, unknown>[] }[] };
    const row = doc.tables.find((t) => t.name === 'progress_reports')!.rows.find((r) => r.id === point.id)!;
    const snapshot = JSON.parse(row.snapshot as string) as { frozen: { overdue: { assignee: string | null }[] } };
    expect(snapshot.frozen.overdue.map((e) => e.assignee)).toEqual([expect.stringMatching(/^Personne \d+$/)]);
  }, 120_000);

  it('historique seul : nom saisi puis remplacé, sans point — « Jean Dupont » absent de l’export anonymisé ; Claire, l’autre nom, gardée sous son pseudonyme', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
    await app.call('methods.importDefinition', { definition: { ...pilotageSimpleMethod(), key: 'essai.v4sh', name: 'Méthode du comité (historique)' } });
    const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.v4sh' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Commander les tablettes', fields: { responsable: 'Jean Dupont' } });
    const cur = await app.call('items.get', { id: a.id });
    await app.call('items.update', { id: cur.id, rev: cur.rev, fields: { ...cur.fields, responsable: 'Claire' } });
    const dest = join(env.root, 'anonyme.json');
    await app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(dest, 'utf8');
    expect(text).not.toMatch(/Dupont/);
    const doc = JSON.parse(text) as { items: { id: string; fields: Record<string, unknown> }[] };
    expect(doc.items.find((i) => i.id === a.id)!.fields.responsable).toMatch(/^Personne \d+$/);
  }, 120_000);
  it('champ retiré par un changement de méthode après le point : seul le cliché du point garde « Jean Dupont » — il est relevé et remplacé', async () => {
    env = testEnv();
    const app: BackendApp = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
    await app.call('methods.importDefinition', { definition: { ...pilotageSimpleMethod(), key: 'essai.v4ss', name: 'Méthode du comité (cliché)' } });
    const p = await app.call('projects.create', { name: 'Tablettes', methodKey: 'essai.v4ss' });
    const late = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2027-06-01', responsable: 'Jean Dupont' } });
    const point = await app.call('report.create', { projectId: p.id, reportDate: '2027-06-15', weather: 'watch', weatherNote: 'Comité de juin' });
    // Version 2 de la méthode : l'action n'a plus de champ « responsable » ; le projet y passe (la valeur perdue reste à l'historique).
    const draft = await app.call('methods.createDraft', { from: { key: 'essai.v4ss', version: (await app.call('projects.get', { id: p.id })).method.version } });
    const def = structuredClone(draft.definition) as MethodDefinition;
    const action = def.objectTypes.find((t) => t.key === 'action')!;
    action.fields = action.fields.filter((f) => f.key !== 'responsable');
    delete (action.roles as Record<string, unknown> | undefined)?.assignee;
    // La charge suivie par personne demande un responsable : la version 2 ne la suit plus.
    delete ((def.modules as Record<string, Record<string, unknown>> | undefined)?.finance ?? {}).workload;
    action.rules = action.rules?.filter((r) => !JSON.stringify(r).includes('responsable'));
    def.views = def.views.map((v) => ({ ...v, ...(v.columns ? { columns: v.columns.filter((c) => c !== 'responsable') } : {}) })) as MethodDefinition['views'];
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    await app.call('projects.migrate', { id: p.id, rev: (await app.call('projects.get', { id: p.id })).project.rev, toVersion: draft.version, acceptDataLoss: true } as never);
    expect((await app.call('items.get', { id: late.id })).fields.responsable).toBeUndefined();
    const dest = join(env.root, 'anonyme.json');
    await app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(dest, 'utf8');
    expect(text).not.toMatch(/Dupont/);
    const doc = JSON.parse(text) as { tables: { name: string; rows: Record<string, unknown>[] }[] };
    const row = doc.tables.find((t) => t.name === 'progress_reports')!.rows.find((r) => r.id === point.id)!;
    expect((JSON.parse(row.snapshot as string) as { frozen: { overdue: { assignee: string }[] } }).frozen.overdue.map((e) => e.assignee)).toEqual([expect.stringMatching(/^Personne \d+$/)]);
  }, 120_000);

  /* --------------------------------------------------------------- Relance 1 : aucun remplacement en trop */

  /** Méthode du comité, l'action portant un champ `cle` du genre donné ; projet, export anonymisé lu en texte. */
  async function comite(key: string, cle: Record<string, unknown>) {
    env = testEnv();
    const app: BackendApp = env.makeApp({ printer: fakePrinter() });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Comité' });
    const def = { ...pilotageSimpleMethod(), key, name: `Méthode ${key}` } as MethodDefinition;
    def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'cle', label: 'Clé', ...cle } as never);
    await app.call('methods.importDefinition', { definition: def });
    const p = await app.call('projects.create', { name: 'Tablettes', methodKey: key });
    const anonyme = async () => {
      const dest = join(env.root, `anonyme-${Date.now()}.json`);
      await app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
      return readFileSync(dest, 'utf8');
    };
    const migrerCle = async (type: Record<string, unknown>) => {
      const draft = await app.call('methods.createDraft', { from: { key, version: (await app.call('projects.get', { id: p.id })).method.version } });
      const d = structuredClone(draft.definition) as MethodDefinition;
      const f = d.objectTypes.find((t) => t.key === 'action')!.fields.find((x) => x.key === 'cle')! as unknown as Record<string, unknown>;
      for (const k of Object.keys(f)) if (k !== 'key' && k !== 'label') delete f[k];
      Object.assign(f, type);
      await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: d });
      await app.call('methods.publish', { key: draft.key, version: draft.version });
      await app.call('projects.migrate', { id: p.id, rev: (await app.call('projects.get', { id: p.id })).project.rev, toVersion: draft.version, acceptDataLoss: true } as never);
    };
    return { app, p, anonyme, migrerCle };
  }
  const reaffecter = async (app: BackendApp, id: string, fields: Record<string, unknown>) => {
    const cur = await app.call('items.get', { id });
    await app.call('items.update', { id, rev: cur.rev, fields: { ...cur.fields, ...fields } as typeof cur.fields });
  };

  it('relance 1 — migration date → personne : aucune date de l’export n’est remplacée', async () => {
    const { app, p, anonyme, migrerCle } = await comite('essai.v4r1', { type: 'date' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Livrer', fields: { cle: '2027-03-01' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Recetter', fields: { echeance: '2027-03-01' } });
    await app.call('report.create', { projectId: p.id, reportDate: '2027-03-01', weather: 'good', weatherNote: '' });
    await migrerCle({ type: 'person' });
    // La date n'est plus écrite que dans l'historique de « Livrer » : remplacée par une personne.
    await reaffecter(app, a.id, { cle: 'Claire' });
    const text = await anonyme();
    expect(text).toMatch(/\\?"echeance\\?": ?\\?"2027-03-01/);
    expect(text).toMatch(/report_date\\?": ?\\?"2027-03-01/);
    expect(text).not.toMatch(/Personne \d+-03-01|"echeance": "Personne/);
  }, 120_000);

  it('relance 1 — liste devenue « personne » : l’ancienne valeur de la liste, gardée par l’historique, n’est pas relevée (genre au moment de l’événement)', async () => {
    const { app, p, anonyme, migrerCle } = await comite('essai.v4r2', { type: 'enum', options: [{ key: 'comptabilite', label: 'Comptabilité' }, { key: 'informatique', label: 'Informatique' }] });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Livrer', fields: { cle: 'comptabilite' } });
    await reaffecter(app, a.id, { cle: 'informatique' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Former le service comptabilite', fields: {} });
    await migrerCle({ type: 'person' });
    await reaffecter(app, a.id, { cle: 'Claire' });
    const text = await anonyme();
    expect(text).toContain('Former le service comptabilite');
  }, 120_000);

  it('relance 1 — « ? » saisi puis remplacé dans un champ « personne » : aucun « ? » n’est remplacé', async () => {
    const { app, p, anonyme } = await comite('essai.v4r3', { type: 'text' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Qui relance ?', fields: { responsable: '?' } });
    await reaffecter(app, a.id, { responsable: 'Claire' });
    const text = await anonyme();
    expect(text).toContain('Qui relance ?');
    expect(text).not.toContain('Qui relance Personne');
  }, 120_000);

  it('relance 1 — date écrite dans un champ « personne » puis remplacée : la date reste ailleurs', async () => {
    const { app, p, anonyme } = await comite('essai.v4r4', { type: 'text' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Livraison du 01/03/2027', fields: { responsable: '01/03/2027' } });
    await reaffecter(app, a.id, { responsable: 'Claire' });
    const text = await anonyme();
    expect(text).toContain('Livraison du 01/03/2027');
  }, 120_000);

  it('relance 1 — responsable d’un retard lu dans un champ texte (« Prestataire ») : ni relevé, ni remplacé', async () => {
    const { app, p, anonyme } = await comite('essai.v4r5', { type: 'text' });
    // Le rôle « responsable » de l'action pointe sur le champ texte `cle`.
    const draft = await app.call('methods.createDraft', { from: { key: 'essai.v4r5', version: (await app.call('projects.get', { id: p.id })).method.version } });
    const d = structuredClone(draft.definition) as MethodDefinition;
    const action = d.objectTypes.find((t) => t.key === 'action')!;
    (action.roles as Record<string, string>).assignee = 'cle';
    action.rules = action.rules?.filter((r) => !JSON.stringify(r).includes('responsable'));
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: d });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    await app.call('projects.migrate', { id: p.id, rev: (await app.call('projects.get', { id: p.id })).project.rev, toVersion: draft.version } as never);
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer', fields: { echeance: '2027-06-01', cle: 'Prestataire' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Contrat du Prestataire', fields: {} });
    const point = await app.call('report.create', { projectId: p.id, reportDate: '2027-06-15', weather: 'watch', weatherNote: '' });
    expect((await app.call('report.get', { id: point.id })).frozen?.overdue.map((e) => e.assignee)).toEqual(['Prestataire']);
    await reaffecter(app, a.id, { cle: 'Équipe interne' });
    const text = await anonyme();
    expect(text).toContain('Contrat du Prestataire');
  }, 120_000);

  it('relance 1 — champ du responsable devenu texte après le point : seul le cliché garde « Jean Dupont », il est relevé', async () => {
    const { app, p, anonyme, migrerCle } = await comite('essai.v4r6', { type: 'person' });
    const draft = await app.call('methods.createDraft', { from: { key: 'essai.v4r6', version: (await app.call('projects.get', { id: p.id })).method.version } });
    const d = structuredClone(draft.definition) as MethodDefinition;
    const action = d.objectTypes.find((t) => t.key === 'action')!;
    (action.roles as Record<string, string>).assignee = 'cle';
    action.rules = action.rules?.filter((r) => !JSON.stringify(r).includes('responsable'));
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: d });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    await app.call('projects.migrate', { id: p.id, rev: (await app.call('projects.get', { id: p.id })).project.rev, toVersion: draft.version } as never);
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2027-06-01', cle: 'Jean Dupont' } });
    const point = await app.call('report.create', { projectId: p.id, reportDate: '2027-06-15', weather: 'watch', weatherNote: '' });
    expect((await app.call('report.get', { id: point.id })).frozen?.overdue.map((e) => e.assignee)).toEqual(['Jean Dupont']);
    // Le champ devient un texte, puis la valeur est remplacée : l'historique ne relève plus ce champ.
    await migrerCle({ type: 'text' });
    await reaffecter(app, a.id, { cle: 'Claire' });
    expect(await anonyme()).not.toMatch(/Dupont/);
  }, 120_000);
});
