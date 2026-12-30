/**
 * D-1312 — procès-verbal de recette préparé par le bouton « Procès-verbal », sur la méthode par phases fournie, par l'API réelle :
 * les exécutions, les anomalies et les réserves de la campagne sont dans le fichier, avec leur statut ; la décision, sa date et les
 * signataires écrits dans la fenêtre y sont aussi ; une copie préparée avant cette décision est remplacée une seule fois.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ApiParams } from '../../src/core/contracts/api';
import type { Binding, ListRestriction } from '../../src/core/contracts/api/documents';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { campaignListsLeftToFill, proposeDeliverableBindings } from '../../src/core/documents/library-deliverables';
import { FILL_LIST, REDACTION_SOURCE } from '../../src/core/documents/sources';
import { askedSlots } from '../../src/core/documents/written-slots';
import { phasesMethod } from '../../src/core/methods/builtin';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { PV_LIBRARY_KEY } from '../../src/core/quality/proces-verbal';
import { createDeliverable } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { testEnv, type TestEnv } from '../helpers/backend';

type Request = { templateId?: string | null; restrictLists: ListRestriction[] };
type Open = (p: { ctx: { project: unknown; method: unknown; items: readonly Item[] }; config: unknown; campaign: Item; read: unknown; generate: (r: Request) => void; prepare: unknown }) => Promise<void>;
/** L'écran « Recette », chargé à l'exécution : cet essai se vérifie avec les types du service, sans ceux d'une page. */
const SCREEN = '../../src/renderer/features/quality/RecetteTab';
const { openProcesVerbal } = (await import(SCREEN)) as { openProcesVerbal: Open };

const def = phasesMethod;
const config = resolveQualityConfig(def).config!;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
const ids: Record<string, string> = {};
const stepCall = ((m: string, p: unknown) => app.call(m as never, p as never)) as StepCall;
const read = (m: string, p: unknown) => app.call(m as never, p as never);
const prepare = (docTypeKey: string) => createDeliverable(stepCall, { libraryKey: PV_LIBRARY_KEY, def, docTypeKey });
const create = async (typeKey: string, title: string, fields: Record<string, string> = {}) => (await app.call('items.create', { projectId, typeKey, title, fields })).id;
const text = async (documentId: string) => (await app.call('documents.previewFile', { documentId })).paragraphs.join('\n');
const copies = async () => (await app.call('documents.listTemplates', { projectId })).filter((t) => (t.originRef ?? '').startsWith(PV_LIBRARY_KEY));

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  projectId = (await app.call('projects.create', { name: 'Portail fictif', code: 'POR', methodKey: def.key, methodVersion: def.version })).id;
  ids.c1 = await create('campagne', 'Campagne du portail');
  ids.c2 = await create('campagne', 'Autre campagne');
  ids.t1 = await create('cas_de_test', 'Se connecter');
  ids.e1 = await create('execution', 'Connexion refusée', { cas_de_test: ids.t1, campagne: ids.c1, resultat_obtenu: 'Le mot de passe est refusé.' });
  const e1 = await app.call('items.get', { id: ids.e1 });
  await app.call('items.transition', { id: ids.e1, rev: e1.rev, to: 'en_echec' });
  await create('execution', 'Connexion ailleurs', { cas_de_test: ids.t1, campagne: ids.c2 });
  await create('anomalie', 'Message d’erreur vide', { execution: ids.e1 });
  await create('reserve', 'Page d’accueil à corriger', { campagne: ids.c1 });
  await create('reserve', 'Réserve d’ailleurs', { campagne: ids.c2 });
});
afterEach(() => env.cleanup());

/** Le bouton « Procès-verbal » de la campagne 1 : ce que la fenêtre reçoit. */
async function press(): Promise<Request> {
  const { project, method } = await app.call('projects.get', { id: projectId });
  const items = await app.call('items.list', { projectId });
  const asked: Request[] = [];
  await openProcesVerbal({ ctx: { project, method, items }, config, campaign: items.find((i) => i.id === ids.c1)!, read, generate: (r) => void asked.push(r), prepare });
  return asked[0]!;
}

const generate = (r: Request, more: Partial<ApiParams<'documents.generate'>> = {}) =>
  app.call('documents.generate', { projectId, templateId: r.templateId!, title: 'Procès-verbal', restrictLists: r.restrictLists, ...more });

describe('D-1312 — le procès-verbal montre la campagne', () => {
  it('échec, anomalie et réserve de la campagne écrits avec leur statut ; rien d’une autre campagne ; aucun « Aucun élément »', async () => {
    const g = await generate(await press());
    const v1 = await text(g.document.item.id);
    expect(v1).toMatch(/Connexion refusée[\s\S]*En échec/);
    expect(v1).toContain('Message d’erreur vide');
    expect(v1).toContain('Page d’accueil à corriger');
    expect(v1).not.toMatch(/Connexion ailleurs|Réserve d’ailleurs|Aucun élément/);
    expect(Object.fromEntries(g.report.lists.map((l) => [l.slot, l.rows]))).toEqual({ verifications: 1, anomalies_campagne: 1, reserves_campagne: 1 });
  });

  it('décision, date et signataires écrits dans la fenêtre : dans le fichier, plus « à rédiger », jamais dans le compte rendu', async () => {
    const r = await press();
    const t = await app.call('documents.getTemplate', { templateId: r.templateId! });
    const asked = askedSlots(t.originRef, t.versions[0]!.bindings).map((a) => a.slot);
    expect(asked).toEqual(['version_recettee', 'periode', 'decision', 'date_decision', 'signataires']);
    const written = { decision: 'prononcée avec réserves', date_decision: '30/12/2026', signataires: 'Camille Martin, Lucie Bernard' };
    const g = await generate(r, { written });
    const v1 = await text(g.document.item.id);
    for (const answer of Object.values(written)) expect(v1).toContain(answer);
    expect(g.report.missing.map((m) => m.slot)).not.toEqual(expect.arrayContaining(['decision']));
    expect(g.report.missing.map((m) => m.slot)).toContain('periode');
    expect(JSON.stringify(g.report)).not.toContain('Camille Martin');
    expect(JSON.stringify(g.document.item.fields)).not.toContain('prononcée');
  });

  it('une réponse pour un emplacement que le projet remplit : refus, rien n’est généré', async () => {
    const r = await press();
    await expect(generate(r, { written: { nom: 'Autre projet' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('documents.list', { projectId })).toEqual([]);
  });

  it('nouvelle version du même document : les réponses se redonnent, celles d’avant ne sont pas reprises', async () => {
    const r = await press();
    const { document } = await generate(r, { written: { decision: 'ajournée au printemps', signataires: 'Camille Test' } });
    await app.call('documents.generate', { projectId, templateId: r.templateId!, documentId: document.item.id, written: { decision: 'prononcée avec réserves' } });
    const v2 = await text(document.item.id);
    expect(v2).toContain('prononcée avec réserves');
    expect(v2).not.toMatch(/ajournée au printemps|Camille Test/);
    expect((await app.call('documents.get', { documentId: document.item.id })).versions).toHaveLength(2);
  });
});

describe('D-1312 — listes que la méthode ne sait pas limiter à une campagne', () => {
  /** Listes proposées pour la méthode par phases dont le bloc « Recette et qualité » est changé : type relié, ou `à remplir`. */
  async function lists(change: (quality: Record<string, any>) => void): Promise<Record<string, string>> {
    const own: MethodDefinition = structuredClone(def);
    change((own.modules as { quality: Record<string, any> }).quality);
    const { versions } = await app.call('documents.addFromLibrary', { libraryKey: PV_LIBRARY_KEY });
    const { bindings } = proposeDeliverableBindings(PV_LIBRARY_KEY, versions[0]!.slots, [], own, own.objectTypes.find((x) => x.key === 'document')!);
    return Object.fromEntries(bindings.flatMap((b) => (b.kind === 'list' ? [[b.slot, b.typeKey === FILL_LIST ? 'à remplir' : b.typeKey]] : [])));
  }
  it('la méthode fournie : les trois listes sont reliées', async () => {
    expect(await lists(() => undefined)).toEqual({ verifications: 'execution', anomalies_campagne: 'anomalie', reserves_campagne: 'reserve' });
  });
  it('réserves sans champ de campagne : tableau à remplir, le document n’affirme pas qu’il n’y en a aucune', async () => {
    expect(await lists((q) => void delete q.reserves.campaignField)).toMatchObject({ verifications: 'execution', reserves_campagne: 'à remplir' });
  });
  it('sans exécutions : ni les cas de test ni les anomalies ne se rattachent à une campagne', async () => {
    expect(await lists((q) => void delete q.executions)).toMatchObject({ verifications: 'à remplir', anomalies_campagne: 'à remplir' });
  });
});

describe('D-1312 — copie préparée avant', () => {
  /** Copie telle que le geste la préparait : les listes en « tableau à remplir » (`keep` : liste reliée par la personne). */
  async function ancienne(keep?: string): Promise<string> {
    const added = await app.call('documents.addFromLibrary', { libraryKey: PV_LIBRARY_KEY });
    const t = await app.call('documents.associateTemplate', { templateId: added.id, methodKey: def.key, typeKey: 'document' });
    const { id: versionId, slots } = t.versions[0]!;
    const proposed = proposeDeliverableBindings(PV_LIBRARY_KEY, slots, [], def, def.objectTypes.find((x) => x.key === 'document')!).bindings;
    const bindings = proposed.map((b): Binding => (b.kind === 'list' && b.slot !== keep ? { ...b, typeKey: FILL_LIST, columns: b.columns.map((c) => ({ ...c, source: REDACTION_SOURCE })) } : b));
    await app.call('documents.setBindings', { versionId, bindings });
    await app.call('documents.publishTemplateVersion', { versionId, methodVersion: def.version });
    return t.id;
  }

  it('une liste reliée par la personne, l’autre laissée à remplir : sa copie est gardée', async () => {
    const own = await ancienne('verifications');
    expect((await press()).templateId).toBe(own);
    expect(await copies()).toHaveLength(1);
    const template = await app.call('documents.getTemplate', { templateId: own });
    expect(campaignListsLeftToFill(template.versions[0]!.bindings, def)).toBe(false);
  });

  it('deux types de document : la nouvelle copie prend le type de l’ancienne', async () => {
    const typeKeys: string[] = [];
    await openProcesVerbal({
      ctx: { project: { id: projectId }, method: { definition: { ...def, objectTypes: [...def.objectTypes, { ...def.objectTypes.find((t) => t.key === 'document')!, key: 'document_bis' }] } }, items: [] },
      config,
      campaign: { id: ids.c1, ref: 'C-1', title: 'Campagne' } as Item,
      read: async (m: string) => {
        const copy = { id: 'copie', originRef: PV_LIBRARY_KEY, typeKey: 'document_bis', publishedVersion: 1 };
        if (m === 'documents.listTemplates') return [copy];
        return { ...copy, versions: [{ version: 1, status: 'published', bindings: ['verifications', 'reserves_campagne'].map((slot) => ({ slot, kind: 'list', typeKey: FILL_LIST, label: '', filter: 'all', columns: [] })) }] };
      },
      generate: () => undefined,
      prepare: async (typeKey: string) => (typeKeys.push(typeKey), { ok: false, message: '' }),
    });
    expect(typeKeys).toEqual(['document_bis']);
  });

  it('le bouton prépare une copie complète, une seule fois ; l’ancienne reste telle quelle', async () => {
    const old = await ancienne();
    const first = await press();
    expect(first.templateId).not.toBe(old);
    expect(await copies()).toHaveLength(2);
    expect(await text((await generate(first)).document.item.id)).toContain('Page d’accueil à corriger');
    const second = await press();
    expect(second.templateId).toBe(first.templateId);
    expect(await copies()).toHaveLength(2);
    // Choisie à la main, l'ancienne dit « À compléter », jamais « Aucun élément ».
    const kept = await text((await generate({ ...first, templateId: old })).document.item.id);
    expect(kept).toContain('À compléter');
    expect(kept).not.toContain('Aucun élément');
  });
});
