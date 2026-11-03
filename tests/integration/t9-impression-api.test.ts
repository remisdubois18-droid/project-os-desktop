/**
 * T9c, étape 9 — `documents.exportBoardPdf` sur l'API réelle (port d'impression `fakePrinter` : il rend toujours un PDF factice, l'essai lit donc le HTML
 * reçu par le port et l'en-tête `%PDF-` du fichier écrit ; le PDF réel est prouvé par l'e2e). Croisement des identifiants, aucune carte restante,
 * destination existante, lecture seule (aucune écriture en base, aucun événement), compte à lecture partielle. Aucun essai ne dépend du jour.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { exportBoard } from '../../src/backend/modules/documents/export-board';
import type { ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let otherProjectItem: string;
const ids: Record<string, string> = {};
const VIEW = 'tableau';

function method(): MethodDefinition {
  const def = noteMethod();
  def.views.push({ key: VIEW, label: 'Tableau des actions', kind: 'kanban', typeKeys: ['action'], columns: ['ref', 'title', 'state'] });
  return def;
}

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: method() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  const other = (await app.call('projects.create', { name: 'Autre projet', code: 'OTH', methodKey: NOTE_METHOD_KEY })).id;
  const mk = async (key: string, title: string, fields: Record<string, string> = {}) => {
    ids[key] = (await app.call('items.create', { projectId, typeKey: 'action', title, fields })).id;
  };
  await mk('a', 'Recenser les besoins', { echeance: '2031-10-15' });
  await mk('b', 'Rédiger le cahier');
  await mk('c', 'Planifier la recette', { echeance: '2031-12-01' });
  await mk('d', 'Valider le périmètre');
  ids.n = (await app.call('items.create', { projectId, typeKey: 'note', title: 'Note hors tableau', fields: {} })).id;
  otherProjectItem = (await app.call('items.create', { projectId: other, typeKey: 'action', title: 'Secret ailleurs', fields: {} })).id;
});
afterEach(() => env.cleanup());

const print = (name: string, columns: { label: string; itemIds: string[] }[], extra: Record<string, unknown> = {}) =>
  app.call('documents.exportBoardPdf', { projectId, viewKey: VIEW, columns, targetPath: join(env.root, name), ...extra } as never);
const isPdf = (file: string) => readFileSync(file).subarray(0, 5).toString('latin1') === '%PDF-';
const lastHtml = () => printer.calls[printer.calls.length - 1]!.html;

/** Empreinte de tout ce que l'impression ne doit pas toucher : projets, cartes, historique. */
async function fingerprint(): Promise<string> {
  const parts = [await app.call('projects.list', {}), await app.call('items.list', { projectId }), await app.call('history.list', { projectId } as never)];
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

describe('impression d’un tableau en colonnes', () => {
  it('le PDF est écrit à l’emplacement choisi (en-tête %PDF-), le document reçu par le port est en paysage A4 : colonnes dans l’ordre, cartes dans l’ordre de la colonne, échéance en date lisible', async () => {
    const r = await print('t.pdf', [
      { label: 'À faire', itemIds: [ids.c!, ids.a!] },
      { label: 'Fait', itemIds: [ids.b!] },
    ]);
    expect(r).toMatchObject({ columns: 2, cards: 3, tables: 1, replaced: false });
    expect(isPdf(r.path)).toBe(true);
    expect(r.sha256).toBe(createHash('sha256').update(readFileSync(r.path)).digest('hex'));
    expect(printer.calls).toHaveLength(1);
    expect(printer.calls[0]!.options).toMatchObject({ orientation: 'landscape', pageSize: 'A4' });
    const html = lastHtml();
    expect(html).toContain('Refonte intranet');
    expect(html).toContain('Tableau des actions');
    expect(html).toContain('Colonnes 1 à 2');
    expect(html.indexOf('Planifier la recette')).toBeLessThan(html.indexOf('Recenser les besoins'));
    expect(html).toContain('Échéance : 1er décembre 2031');
    expect(html).toContain('Échéance : 15 octobre 2031');
    expect(html).not.toMatch(/aujourd|demain|en retard/i);
  });

  it('plus de cinq colonnes : un tableau imprimé par groupe de cinq, titré « Colonnes 1 à 5 » puis « Colonne 6 »', async () => {
    const cols = Array.from({ length: 6 }, (_, i) => ({ label: `C${i + 1}`, itemIds: i === 0 ? [ids.a!] : i === 5 ? [ids.b!] : [] }));
    const r = await print('six.pdf', cols);
    expect(r.tables).toBe(2);
    expect(lastHtml()).toContain('Colonnes 1 à 5');
    expect(lastHtml()).toContain('Colonne 6');
  });

  it('croisement : une carte d’un autre projet, supprimée, inconnue ou illisible est ignorée sans le dire ; son titre n’atteint jamais le document', async () => {
    await app.call('items.delete', { id: ids.d!, rev: (await app.call('items.get', { id: ids.d! })).rev });
    const unknown = '00000000-0000-7000-8000-000000000000';
    const r = await print('x.pdf', [{ label: 'Tout', itemIds: [ids.a!, otherProjectItem, unknown, ids.d!, ids.a!] }]);
    expect(r.cards).toBe(1);
    const html = lastHtml();
    expect(html).toContain('Recenser les besoins');
    expect(html).not.toContain('Secret ailleurs');
    expect(html).not.toContain('Valider le périmètre');
    expect(html.match(/Recenser les besoins/g)).toHaveLength(1);
  });

  it('une carte hors du tableau (autre type) n’est pas imprimée : seules les cartes du type de la vue', async () => {
    await print('t.pdf', [{ label: 'Tout', itemIds: [ids.a!, ids.n!] }]);
    expect(lastHtml()).not.toContain('Note hors tableau');
  });

  it('aucune carte restante : refus « Aucune carte à imprimer. », rien n’est écrit, le port n’est pas appelé', async () => {
    await expect(print('rien.pdf', [{ label: 'Vide', itemIds: [otherProjectItem] }])).rejects.toMatchObject({ code: 'VALIDATION', message: 'Aucune carte à imprimer.' });
    await expect(print('rien2.pdf', [{ label: 'Vide', itemIds: [] }])).rejects.toMatchObject({ message: 'Aucune carte à imprimer.' });
    expect(existsSync(join(env.root, 'rien.pdf'))).toBe(false);
    expect(existsSync(join(env.root, 'rien2.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });

  it('vue inconnue : refus, rien d’écrit', async () => {
    await expect(app.call('documents.exportBoardPdf', { projectId, viewKey: 'inconnue', columns: [{ label: 'A', itemIds: [ids.a!] }], targetPath: join(env.root, 'v.pdf') } as never)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(existsSync(join(env.root, 'v.pdf'))).toBe(false);
  });
});

describe('destination', () => {
  it('un fichier existant n’est pas remplacé sans accord (CONFLICT) ; avec `overwrite` (venu de la fenêtre) il l’est, le PDF reste valide', async () => {
    const target = join(env.root, 'deja.pdf');
    writeFileSync(target, 'ancien');
    await expect(print('deja.pdf', [{ label: 'A', itemIds: [ids.a!] }])).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(target, 'utf8')).toBe('ancien');
    const r = await print('deja.pdf', [{ label: 'A', itemIds: [ids.a!] }], { overwrite: true });
    expect(r.replaced).toBe(true);
    expect(isPdf(target)).toBe(true);
  });

  it('extension .pdf imposée : « tableau » devient « tableau.pdf » ; si « tableau.pdf » existe, jamais remplacé même avec `overwrite`', async () => {
    const r = await print('tableau', [{ label: 'A', itemIds: [ids.a!] }]);
    expect(r.path).toBe(join(env.root, 'tableau.pdf'));
    await expect(print('tableau', [{ label: 'A', itemIds: [ids.a!] }], { overwrite: true })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('dossier de destination absent : refus ; dans le dossier de l’espace : refus ; rien d’écrit', async () => {
    const col = [{ label: 'A', itemIds: [ids.a!] }];
    await expect(print(join('absent', 'x.pdf'), col)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const wsDir = join(env.workspacesDir, 'ws');
    await expect(app.call('documents.exportBoardPdf', { projectId, viewKey: VIEW, columns: col, targetPath: join(wsDir, 'x.pdf') } as never)).rejects.toMatchObject({ code: expect.any(String) });
    expect(existsSync(join(wsDir, 'x.pdf'))).toBe(false);
  });
});

describe('lecture seule', () => {
  it('l’impression ne change ni les cartes, ni les projets, ni l’historique ; aucun événement', async () => {
    const before = await fingerprint();
    await print('a.pdf', [{ label: 'A', itemIds: [ids.a!, ids.b!] }]);
    await print('b.pdf', [{ label: 'A', itemIds: [otherProjectItem] }]).catch(() => undefined);
    expect(await fingerprint()).toBe(before);
  });
});

describe('compte à lecture partielle', () => {
  const WS = { kind: 'workspace' } as const;
  const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
  const canPrint: AccessPermission = { grant: { kind: 'capability', method: 'documents.exportBoardPdf' }, scope: WS };
  async function member(name: string, permissions: AccessPermission[]) {
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    return owner;
  }
  const secrets = ['Rédiger le cahier', 'Planifier la recette', 'Valider le périmètre'];

  it('par ÉLÉMENT : `items.list` est refusé (FORBIDDEN) : rien n’est écrit, le port d’impression n’est jamais appelé, aucun titre dans le refus', async () => {
    await member('Limité', [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS }, canPrint, { grant: READ, scope: { kind: 'object', objectId: ids.a! } }]);
    const err = await print('lim.pdf', [{ label: 'Tout', itemIds: [ids.a!, ids.b!, ids.c!] }]).catch((e: unknown) => e as { code: string });
    expect(err).toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'lim.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
    for (const s of [...secrets, 'Recenser les besoins']) expect(JSON.stringify(err)).not.toContain(s);
  });

  it('un compte sans aucune lecture : refus, rien d’écrit', async () => {
    await member('Sans droit', []);
    await expect(print('x.pdf', [{ label: 'Tout', itemIds: [ids.a!] }])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'x.pdf'))).toBe(false);
  });

  it('un compte qui lit tout le projet imprime comme le propriétaire', async () => {
    await member('Lecteur', [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS }, { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS }, canPrint]);
    const r = await print('lecteur.pdf', [{ label: 'Tout', itemIds: [ids.a!, ids.b!] }]);
    expect(r.cards).toBe(2);
  });

  it('lecture partielle servie par `items.list` (copie partielle) : seules les cartes lues sont imprimées, jamais le titre des autres', async () => {
    const detail = await app.call('projects.get', { id: projectId });
    const full = await app.call('items.list', { projectId, typeKeys: ['action'] });
    const sent: string[] = [];
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string) => (m === 'projects.get' ? detail : m === 'items.list' ? full.filter((i) => i.id === ids.a!) : Promise.reject(new Error(`appel inattendu ${m}`))) },
      print: { htmlToPdf: async (html: string) => (sent.push(html), new TextEncoder().encode('%PDF-1.7')) },
    } as unknown as ModuleContext;
    const r = await exportBoard(ctx, { projectId, viewKey: VIEW, columns: [{ label: 'Tout', itemIds: [ids.a!, ids.b!, ids.c!, ids.d!] }], targetPath: join(env.root, 'partiel.pdf') });
    expect(r.cards).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('Recenser les besoins');
    for (const s of secrets) expect(sent[0]).not.toContain(s);
  });
});

describe('dossier hors espace', () => {
  it('un sous-dossier existant hors de l’espace convient', async () => {
    mkdirSync(join(env.root, 'sortie'));
    const r = await print(join('sortie', 'ok.pdf'), [{ label: 'A', itemIds: [ids.a!] }]);
    expect(isPdf(r.path)).toBe(true);
  });
});
