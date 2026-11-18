/**
 * PLAN-PDF (UC-16) — `documents.exportTimelinePdf` sur l'API réelle (port d'impression `fakePrinter` : il rend un PDF factice, l'essai lit donc le HTML reçu par le
 * port et l'en-tête `%PDF-` du fichier écrit ; le PDF réel est prouvé par l'e2e). Dates du serveur, croisement des identifiants, destination, lecture seule, compte à
 * lecture partielle, bornes forgées. Aucun essai ne dépend du jour.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { exportTimeline } from '../../src/backend/modules/documents/timeline-pdf';
import type { ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let otherProjectItem: string;
const ids: Record<string, string> = {};
const VIEW = 'planning';

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  const other = (await app.call('projects.create', { name: 'Autre projet', code: 'OTH', methodKey: NOTE_METHOD_KEY })).id;
  const mk = async (key: string, title: string, fields: Record<string, string> = {}, project = projectId, typeKey = 'action') => {
    ids[key] = (await app.call('items.create', { projectId: project, typeKey, title, fields })).id;
  };
  await mk('a', 'Recenser les besoins', { debut: '2031-10-13', echeance: '2031-10-15' });
  await mk('b', 'Rédiger le cahier', { debut: '2031-10-14', echeance: '2031-10-20' });
  await mk('c', 'Planifier la recette', { echeance: '2031-12-01' });
  await mk('d', 'Valider le périmètre');
  await mk('n', 'Note hors planning', {}, projectId, 'note');
  await mk('s', 'Secret ailleurs', { echeance: '2031-10-15' }, other);
  otherProjectItem = ids.s!;
});
afterEach(() => env.cleanup());

const group = (itemIds: string[], label: string | null = null) => ({ label, itemIds });
const print = (name: string, groups: ReturnType<typeof group>[], extra: Record<string, unknown> = {}) =>
  app.call('documents.exportTimelinePdf', { projectId, viewKey: VIEW, scale: 'day', groupBy: 'none', groups, unplannedIds: [], targetPath: join(env.root, name), ...extra } as never);
const isPdf = (file: string) => readFileSync(file).subarray(0, 5).toString('latin1') === '%PDF-';
const lastHtml = () => printer.calls[printer.calls.length - 1]!.html;

async function fingerprint(): Promise<string> {
  const parts = [await app.call('projects.list', {}), await app.call('items.list', { projectId }), await app.call('history.list', { projectId } as never)];
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

describe('impression de la frise', () => {
  it('écrit un PDF (%PDF-) : A4 paysage, titre du projet, vue, échelle, dates du serveur, pages numérotées', async () => {
    const r = await print('f.pdf', [group([ids.a!, ids.b!])]);
    expect(r).toMatchObject({ items: 2, unplanned: 0, tables: 1, replaced: false });
    expect(isPdf(r.path)).toBe(true);
    expect(r.sha256).toBe(createHash('sha256').update(readFileSync(r.path)).digest('hex'));
    expect(printer.calls).toHaveLength(1);
    expect(printer.calls[0]!.options).toMatchObject({ orientation: 'landscape', pageSize: 'A4' });
    const html = lastHtml();
    expect(html).toContain('Refonte intranet');
    expect(html).toContain('Planning — frise par jour');
    expect(html).toContain('A-1 · Recenser les besoins');
    expect(html).toContain('13/10/2031');
    expect(html).toContain('20/10/2031');
    expect(html).toContain('counter(page)');
    expect(html).toContain('Produit par Project OS le');
    expect(html).not.toMatch(/aujourd|demain|en retard/i);
  });

  it('l’échelle choisie est celle du document : semaine, mois', async () => {
    await print('s.pdf', [group([ids.a!, ids.c!])], { scale: 'week' });
    expect(lastHtml()).toContain('frise par semaine');
    await print('m.pdf', [group([ids.a!, ids.c!])], { scale: 'month' });
    expect(lastHtml()).toContain('frise par mois');
    expect(lastHtml()).toContain('oct. 31');
    expect(lastHtml()).toContain('déc. 31');
  });

  it('regroupement : titres de groupe avec effectif ; un élément dans deux groupes est compté une fois', async () => {
    const r = await print('g.pdf', [group([ids.a!, ids.b!], 'Étiquette X'), group([ids.a!], 'Étiquette Y')], { groupBy: 'label' });
    expect(r.items).toBe(2);
    expect(lastHtml()).toContain('Étiquette : Étiquette X (2)');
    expect(lastHtml()).toContain('Étiquette : Étiquette Y (1)');
    expect(lastHtml()).toContain('regroupée par étiquette');
  });

  it('éléments sans date (envoyés en groupe ou en « non planifiés ») : tableau « Non planifiés », une fois ; un élément daté envoyé comme non planifié n’y entre pas', async () => {
    const r = await print('n.pdf', [group([ids.a!, ids.d!])], { unplannedIds: [ids.d!, ids.a!] });
    expect(r).toMatchObject({ items: 1, unplanned: 1, tables: 2 });
    expect(lastHtml()).toContain('Non planifiés (1)');
    expect(lastHtml().match(/Valider le périmètre/g)).toHaveLength(1);
    // Seuls des non planifiés : imprimable.
    const only = await print('seul.pdf', [], { unplannedIds: [ids.d!] });
    expect(only).toMatchObject({ items: 0, unplanned: 1, tables: 1 });
  });

  it('croisement : élément d’un autre projet, supprimé, inconnu ou d’un autre type ignoré sans le dire ; son titre n’atteint jamais le document', async () => {
    await app.call('items.delete', { id: ids.b!, rev: (await app.call('items.get', { id: ids.b! })).rev });
    const unknown = '00000000-0000-7000-8000-000000000000';
    const r = await print('x.pdf', [group([ids.a!, otherProjectItem, unknown, ids.b!, ids.n!, ids.a!])]);
    expect(r.items).toBe(1);
    const html = lastHtml();
    expect(html).toContain('Recenser les besoins');
    for (const t of ['Secret ailleurs', 'Rédiger le cahier', 'Note hors planning']) expect(html).not.toContain(t);
    expect(html.match(/Recenser les besoins/g)).toHaveLength(1);
  });

  it('aucun élément restant : refus « Aucun élément à imprimer. », rien d’écrit, le port n’est pas appelé', async () => {
    await expect(print('rien.pdf', [group([otherProjectItem])])).rejects.toMatchObject({ code: 'VALIDATION', message: 'Aucun élément à imprimer.' });
    await expect(print('rien2.pdf', [])).rejects.toMatchObject({ message: 'Aucun élément à imprimer.' });
    expect(existsSync(join(env.root, 'rien.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });

  it('vue inconnue : refus, rien d’écrit', async () => {
    await expect(print('v.pdf', [group([ids.a!])], { viewKey: 'inconnue' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(existsSync(join(env.root, 'v.pdf'))).toBe(false);
  });

  it('frise de plus de 400 unités : refus expliqué avant le port ; l’échelle plus large l’accepte', async () => {
    await app.call('items.update', { id: ids.a!, rev: (await app.call('items.get', { id: ids.a! })).rev, fields: { debut: '2031-01-01', echeance: '2032-06-30' } } as never);
    await expect(print('long.pdf', [group([ids.a!])])).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('400') });
    expect(printer.calls).toHaveLength(0);
    expect(isPdf((await print('long.pdf', [group([ids.a!])], { scale: 'week' })).path)).toBe(true);
  });
});

describe('opérations forgées', () => {
  const run = (params: Record<string, unknown>) => print('ok.pdf', [group([ids.a!])], params);
  it('refus entier avant toute écriture', async () => {
    const id = () => '00000000-0000-7000-8000-000000000000';
    await expect(run({ scale: 'year' })).rejects.toBeDefined();
    await expect(run({ groupBy: 'x' })).rejects.toBeDefined();
    await expect(run({ groups: [group([ids.a!], 'a\nb')] })).rejects.toBeDefined();
    await expect(run({ groups: [group([ids.a!], 'x'.repeat(201))] })).rejects.toBeDefined();
    await expect(run({ groups: Array.from({ length: 101 }, () => group([])) })).rejects.toBeDefined();
    await expect(run({ groups: [group(Array.from({ length: 501 }, id))] })).rejects.toBeDefined();
    await expect(run({ groups: [group(['pas-un-id'])] })).rejects.toBeDefined();
    await expect(run({ groups: Array.from({ length: 5 }, () => group(Array.from({ length: 400 }, id))) })).rejects.toBeDefined();
    await expect(run({ unplannedIds: Array.from({ length: 2001 }, id) })).rejects.toBeDefined();
    await expect(run({ extra: 1 })).rejects.toBeDefined();
    expect(existsSync(join(env.root, 'ok.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });
});

describe('destination', () => {
  it('un fichier existant n’est pas remplacé sans accord ; avec `overwrite` il l’est', async () => {
    const target = join(env.root, 'deja.pdf');
    writeFileSync(target, 'ancien');
    await expect(print('deja.pdf', [group([ids.a!])])).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(target, 'utf8')).toBe('ancien');
    const r = await print('deja.pdf', [group([ids.a!])], { overwrite: true });
    expect(r.replaced).toBe(true);
    expect(isPdf(target)).toBe(true);
  });
  it('extension .pdf imposée ; nom réservé de Windows, « : » et programme refusés ; dossier absent ou espace : refus', async () => {
    expect((await print('frise', [group([ids.a!])])).path).toBe(join(env.root, 'frise.pdf'));
    for (const bad of ['CON.pdf', 'a:b.pdf', 'setup.exe']) await expect(print(bad, [group([ids.a!])])).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(print(join('absent', 'x.pdf'), [group([ids.a!])])).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const wsDir = join(env.workspacesDir, 'ws');
    await expect(app.call('documents.exportTimelinePdf', { projectId, viewKey: VIEW, scale: 'day', groupBy: 'none', groups: [group([ids.a!])], unplannedIds: [], targetPath: join(wsDir, 'x.pdf') } as never)).rejects.toMatchObject({ code: expect.any(String) });
    expect(existsSync(join(wsDir, 'x.pdf'))).toBe(false);
    mkdirSync(join(env.root, 'sortie'));
    expect(isPdf((await print(join('sortie', 'ok.pdf'), [group([ids.a!])])).path)).toBe(true);
  });
  it('un PDF que le port ne rend pas est refusé : rien d’écrit', async () => {
    const orig = printer.htmlToPdf.bind(printer);
    printer.htmlToPdf = async () => new TextEncoder().encode('pas un pdf');
    await expect(print('faux.pdf', [group([ids.a!])])).rejects.toMatchObject({ code: 'VALIDATION' });
    printer.htmlToPdf = orig;
    expect(existsSync(join(env.root, 'faux.pdf'))).toBe(false);
  });
});

describe('lecture seule', () => {
  it('l’impression ne change ni les éléments, ni les projets, ni l’historique', async () => {
    const before = await fingerprint();
    await print('a.pdf', [group([ids.a!, ids.b!])]);
    await print('b.pdf', [group([otherProjectItem])]).catch(() => undefined);
    expect(await fingerprint()).toBe(before);
  });
});

describe('compte à lecture partielle', () => {
  const WS = { kind: 'workspace' } as const;
  const canPrint: AccessPermission = { grant: { kind: 'capability', method: 'documents.exportTimelinePdf' }, scope: WS };
  async function member(name: string, permissions: AccessPermission[]) {
    await app.call('access.enableTeam', { confirm: true });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
  }
  const secrets = ['Rédiger le cahier', 'Planifier la recette', 'Valider le périmètre'];

  it('sans droit d’impression : FORBIDDEN, rien d’écrit, port non appelé', async () => {
    await member('Sans droit', [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS }]);
    await expect(print('x.pdf', [group([ids.a!])])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'x.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });
  it('par ÉLÉMENT : refusé sans fuite de titre', async () => {
    await member('Limité', [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS }, canPrint, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: ids.a! } }]);
    const err = await print('lim.pdf', [group([ids.a!, ids.b!, ids.c!])]).catch((e: unknown) => e as { code: string });
    expect(err).toMatchObject({ code: 'FORBIDDEN' });
    for (const s of [...secrets, 'Recenser les besoins']) expect(JSON.stringify(err)).not.toContain(s);
    expect(printer.calls).toHaveLength(0);
  });
  it('un compte qui lit tout le projet imprime comme le propriétaire', async () => {
    await member('Lecteur', [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS }, { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS }, canPrint]);
    expect((await print('l.pdf', [group([ids.a!, ids.b!])])).items).toBe(2);
  });
  it('lecture partielle servie par `items.list` : seuls les éléments lus sont imprimés, jamais le titre des autres', async () => {
    const detail = await app.call('projects.get', { id: projectId });
    const full = await app.call('items.list', { projectId, typeKeys: ['action'] });
    const sent: string[] = [];
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string) => (m === 'projects.get' ? detail : m === 'items.list' ? full.filter((i) => i.id === ids.a!) : Promise.reject(new Error(`appel inattendu ${m}`))) },
      print: { htmlToPdf: async (html: string) => (sent.push(html), new TextEncoder().encode('%PDF-1.7')) },
    } as unknown as ModuleContext;
    const r = await exportTimeline(ctx, { projectId, viewKey: VIEW, scale: 'day', groupBy: 'none', groups: [group([ids.a!, ids.b!, ids.c!])], unplannedIds: [ids.d!], targetPath: join(env.root, 'partiel.pdf') });
    expect(r).toMatchObject({ items: 1, unplanned: 0 });
    expect(sent[0]).toContain('Recenser les besoins');
    for (const s of secrets) expect(sent[0]).not.toContain(s);
  });
});
