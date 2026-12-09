/**
 * Mandat D-288, tranche s05 (situation 05 ; L3.5-b, L3.5-c, L3.5-d, EXT-A-4, L2.4-a, L2.4-e) — la méthode adaptable sans code, sur
 * l'application réelle (backend sur un dossier temporaire, sans écran).
 *
 * La méthode fictive « Aménagement de quartier » est écrite ici (c'est un essai, pas un geste d'auteur ; le geste d'auteur est rejoué à
 * l'écran par `tests/e2e/mandat-s05-methode-adaptable.spec.ts`). La 1.0.0 : quatre étapes, le champ « Montant estimé » (nombre). La
 * 1.1.0 ajoute le type « Contribution » et sa vue, l'étape « Consultation » et sa réunion publique facultative, deux rôles de projet,
 * le point « Arbitrage budgétaire » (approbation réservée au « Responsable du budget », délégataire prévu « Suppléant »), le document
 * « Délibération budgétaire » demandé pour ce point avec la preuve « Visas nominatifs » du « Responsable du budget », la règle « Petit
 * montant » (sous 40 000, le point et le document sont retirés) et l'encart du tableau de bord « Contributions ».
 *
 * Deux projets suivent la 1.0.0 ; seul « Square des Tilleuls » (60 000) est migré ; « Rue des Écoles » (20 000) reste en 1.0.0, intact.
 * Poste seul (D-289, D-291 Q25) : la personne du poste décide, avec la trace « station ».
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string; details?: unknown };

const KEY = 'user.amenagement_quartier';
const POINT = 'pt_arbitrage';
const DELIB = 'doc_delib';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Quartiers' });
});
afterEach(() => env.cleanup());

const refus = (x: Promise<unknown>): Promise<Refus> => x.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);

/** Version 1.0.0 : quatre étapes sans prérequis, le champ « Montant estimé », la sorte « Document » (trait document) de la méthode fournie. */
function v100(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  Object.assign(d, { key: KEY, version: '1.0.0', name: 'Aménagement de quartier', formatVersion: 2 });
  d.description = 'Méthode fictive d’essai : projets d’aménagement de quartier.';
  d.projectFields = [...d.projectFields, { key: 'montant', label: 'Montant estimé', type: 'number' }];
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Fin du cadrage', checks: [] } },
    { key: 'etudes', label: 'Études', exit: { id: 'sortie_etudes', label: 'Fin des études', checks: [] } },
    { key: 'travaux', label: 'Travaux', exit: { id: 'sortie_travaux', label: 'Fin des travaux', checks: [] } },
    { key: 'reception', label: 'Réception', exit: { id: 'sortie_reception', label: 'Réception prononcée', checks: [] } },
  ];
  d.closure = { checks: [] };
  return d as MethodDefinition;
}

/** Version 1.1.0 : tout ce que Claire ajoute au Studio dans le parcours d'écran. */
function v110(): MethodDefinition {
  const d: Souple = structuredClone(v100());
  d.version = '1.1.0';
  d.objectTypes.push({
    key: 'contribution',
    label: 'Contribution',
    pluralLabel: 'Contributions',
    refPrefix: 'CTB',
    traits: [],
    fields: [
      { key: 'canal', label: 'Canal', type: 'enum', options: [{ key: 'reunion', label: 'Réunion' }, { key: 'courrier', label: 'Courrier' }] },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'avis', label: 'Avis', type: 'longtext' },
    ],
  });
  d.views.push({ key: 'contributions', label: 'Contributions', kind: 'list', typeKeys: ['contribution'], columns: ['ref', 'title', 'canal', 'date'] });
  d.phases.splice(1, 0, { key: 'consultation', label: 'Consultation', exit: { id: 'sortie_consultation', label: 'Fin de la consultation', checks: [] } });
  d.expectedMeetings = [{ id: 'reu_publique', label: 'Réunion publique', phase: 'consultation', obligation: 'optional' }];
  d.projectRoles = [{ key: 'resp_budget', label: 'Responsable du budget' }, { key: 'suppleant', label: 'Suppléant' }];
  d.phases[0].points = [{ id: POINT, label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] }];
  d.deliverables = [{ id: DELIB, label: 'Délibération budgétaire', phase: 'cadrage', point: POINT, typeKey: 'document', obligation: 'required', evidence: { level: 'visa', visaRoles: ['resp_budget'] } }];
  d.conditionalRules = [
    {
      id: 'regle_petit',
      label: 'Petit montant',
      when: { op: 'lt', field: 'montant', value: 40000 },
      then: [
        { do: 'exclude', target: { kind: 'point', id: POINT } },
        { do: 'exclude', target: { kind: 'deliverable', id: DELIB } },
      ],
    },
  ];
  d.dashboard = { cards: [{ kind: 'builtin', key: 'avancement' }, { kind: 'view', view: 'contributions' }] };
  return d as MethodDefinition;
}

/** Publie une version : la 1.0.0 créée depuis sa définition, la suivante tirée de la précédente (comme « Nouvelle version »), puis remplacée. */
async function publier(def: MethodDefinition, from?: string): Promise<Json> {
  if (from) {
    const draft = (await app.call('methods.createDraft', { from: { key: def.key, version: from } } as never)) as Json;
    expect(draft.version).toBe(def.version);
    await app.call('methods.updateDraft', { key: def.key, version: def.version, definition: def } as never);
  } else await app.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: def } as never);
  return (await app.call('methods.publish', { key: def.key, version: def.version })) as Json;
}
const projet = async (id: string): Promise<Json> => (await app.call('projects.get', { id })).project as Json;
const rev = async (id: string) => (await projet(id)).rev as number;
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
/** Le point « Arbitrage budgétaire » dans la vue de l'étape courante, s'il s'applique. */
const point = (v: Json): Json | undefined => (v.points as Json[]).find((x) => x.key === POINT);
const delib = (v: Json): Json | undefined => (v.expected.documents as Json[]).find((d) => d.label === 'Délibération budgétaire');
/** Ce que l'on garde d'un projet : version, réponses, éléments, décisions, Journal, attendus. */
async function instantane(id: string): Promise<Json> {
  const v = await vue(id);
  const pr = await projet(id);
  const items = ((await app.call('items.list', { projectId: id })) as Json[]).map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, state: i.state }));
  const evenements = ((await app.call('history.list', { projectId: id, limit: 1000 } as never)) as unknown as Json[]).map((e) => ({ seq: e.seq, action: e.action, entityId: e.entityId }));
  return { version: pr.methodVersion, rev: pr.rev, fields: pr.fields, courant: v.current, items, decisions: v.decisions, evenements, attendus: v.expected };
}
const derniereDecision = (projectId: string): Json | undefined => {
  const row = app.requireSession().db.get<{ data: string }>(`SELECT data FROM events WHERE project_id = ? AND action = 'milestone_decided' ORDER BY seq DESC LIMIT 1`, projectId);
  return row ? (JSON.parse(row.data) as Json) : undefined;
};

/** 1.0.0 publiée, deux projets, 1.1.0 publiée ; rien n'est migré. */
async function deuxProjets(): Promise<{ a: string; b: string }> {
  await publier(v100());
  const a = (await app.call('projects.create', { name: 'Square des Tilleuls', methodKey: KEY, methodVersion: '1.0.0', fields: { montant: 60000 } } as never)).id as string;
  const b = (await app.call('projects.create', { name: 'Rue des Écoles', methodKey: KEY, methodVersion: '1.0.0', fields: { montant: 20000 } } as never)).id as string;
  await publier(v110(), '1.0.0');
  return { a, b };
}

/** Délibération créée sur l'élément qui porte le document attendu, version 1 déposée (modèle), passée à « Terminé ». */
async function deliberation(projectId: string): Promise<string> {
  const it = (await app.call('items.create', { projectId, typeKey: 'document', title: 'Délibération budgétaire', methodElement: DELIB } as never)) as Json;
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modele-deliberation.docx'), p('Délibération budgétaire'), 'Délibération'), name: 'Délibération', methodKey: KEY, typeKey: 'document' });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  await app.call('documents.generate', { projectId, templateId: t.id, documentId: it.id });
  const lu = (await app.call('items.get', { id: it.id })) as Json;
  await app.call('items.transition', { id: it.id, rev: lu.rev, to: 'termine' });
  return it.id as string;
}

describe('s05 — la règle « Petit montant » : sous 40 000, le point et le document sont retirés ; à 60 000, ils sont là', () => {
  it('deux projets créés directement en 1.1.0 : 20 000 sans le point ni la délibération, 60 000 avec les deux', async () => {
    await publier(v100());
    await publier(v110(), '1.0.0');
    const petit = (await app.call('projects.create', { name: 'Petit', methodKey: KEY, methodVersion: '1.1.0', fields: { montant: 20000 } } as never)).id as string;
    const grand = (await app.call('projects.create', { name: 'Grand', methodKey: KEY, methodVersion: '1.1.0', fields: { montant: 60000 } } as never)).id as string;
    const vp = await vue(petit);
    const vg = await vue(grand);
    expect(vp.current).toBe('cadrage');
    expect(delib(vp)).toBeUndefined();
    expect(delib(vg)).toMatchObject({ label: 'Délibération budgétaire', required: true });
    expect(point(vp)).toBeUndefined();
    expect(vp.missingPoints).toEqual([]);
    expect(point(vg)).toMatchObject({ label: 'Arbitrage budgétaire', level: 'required', canApprove: false });
    expect(vg.missingPoints).toEqual([{ key: POINT, label: 'Arbitrage budgétaire' }]);
    // Juste à la borne : 40 000 n'est pas « inférieur à 40 000 ».
    const borne = (await app.call('projects.create', { name: 'Borne', methodKey: KEY, methodVersion: '1.1.0', fields: { montant: 40000 } } as never)).id as string;
    expect(delib(await vue(borne))).toMatchObject({ required: true });
  });
});

describe('s05 — publier la 1.1.0, migrer un seul projet ; l’autre reste en 1.0.0, intact', () => {
  it('Square des Tilleuls migré (point et délibération présents) ; Rue des Écoles inchangée en tout', async () => {
    const { a, b } = await deuxProjets();
    const avantA = await instantane(a);
    const avantB = await instantane(b);
    expect(avantA.version).toBe('1.0.0');
    expect(delib(await vue(a))).toBeUndefined();

    await app.call('projects.migrate', { id: a, rev: await rev(a), toVersion: '1.1.0' });
    const apresA = await instantane(a);
    expect(apresA.version).toBe('1.1.0');
    expect(apresA.fields).toEqual(avantA.fields);
    expect(apresA.items).toEqual(avantA.items);
    expect(apresA.courant).toBe('cadrage');
    for (const e of avantA.evenements) expect(apresA.evenements).toContainEqual(e);
    expect(delib(await vue(a))).toMatchObject({ required: true });
    expect(point(await vue(a))).toMatchObject({ label: 'Arbitrage budgétaire', approval: { mode: 'reserved', role: { key: 'resp_budget', person: null } } });

    const apresB = await instantane(b);
    expect(apresB).toEqual(avantB);
    expect(apresB.version).toBe('1.0.0');
    expect(point(await vue(b))).toBeUndefined();
    expect((await vue(b)).expected.documents).toEqual([]);
    expect((await vue(b)).phases.map((x: Json) => x.key)).toEqual(['cadrage', 'etudes', 'travaux', 'reception']);
    expect((await vue(a)).phases.map((x: Json) => x.key)).toEqual(['cadrage', 'consultation', 'etudes', 'travaux', 'reception']);
  });

  it('Rue des Écoles (1.0.0) ne peut pas créer de « Contribution » ; Square des Tilleuls (1.1.0) le peut', async () => {
    const { a, b } = await deuxProjets();
    await app.call('projects.migrate', { id: a, rev: await rev(a), toVersion: '1.1.0' });
    const r = await refus(app.call('items.create', { projectId: b, typeKey: 'contribution', title: 'Avis de Claire' } as never));
    expect(r.code).toBe('VALIDATION');
    expect(r.message).toBe('Le type « contribution » n’existe pas dans la méthode du projet.');
    expect((await app.call('items.list', { projectId: b })) as Json[]).toHaveLength(0);
    const c = (await app.call('items.create', { projectId: a, typeKey: 'contribution', title: 'Avis du conseil de quartier', fields: { canal: 'reunion', date: '2026-11-18', avis: 'Plus d’ombre sur le square.' } } as never)) as Json;
    expect(c.typeKey).toBe('contribution');
  });
});

describe('s05 — jalon budgétaire : passage refusé sans visa, accepté après le visa reçu inscrit ; trace « personne du poste »', () => {
  it('poste seul : rôles nommés, délibération terminée mais non visée → refus ; visa de Marie Martin inscrit → point validé', async () => {
    const { a } = await deuxProjets();
    await app.call('projects.migrate', { id: a, rev: await rev(a), toVersion: '1.1.0' });
    await app.call('phases.assignRole', { projectId: a, roleKey: 'resp_budget', person: 'Marie Martin' });
    await app.call('phases.assignRole', { projectId: a, roleKey: 'suppleant', person: 'Luc Petit' });
    const doc = await deliberation(a);

    // Sans visa : la délibération n'est pas fournie, la raison dit le visa manquant ; le point ne passe pas.
    const p1 = point(await vue(a))!;
    expect(p1).toMatchObject({ state: 'undecided', canApprove: false, approval: { mode: 'reserved', as: 'station', canDecide: true, role: { person: 'Marie Martin' } } });
    expect(p1.checks[0]).toMatchObject({ ok: false, detail: '0 sur 1 fourni. Manquant : « Délibération budgétaire » (visa de Marie Martin (« Responsable du budget ») manquant sur la version 1).' });
    const avant = await instantane(a);
    const r = await refus(app.call('phases.decide', { projectId: a, rev: await rev(a), phaseKey: 'cadrage', pointKey: POINT, kind: 'approved' } as never));
    expect(r.code).toBe('VALIDATION');
    expect(await instantane(a)).toEqual(avant);

    // Visa reçu inscrit, avec sa source (poste seul : relecteur sans compte).
    const detail = (await app.call('documents.get', { documentId: doc })) as Json;
    const v1 = (detail.versions as Json[]).find((v) => v.version === 1)!;
    const c = (await app.call('docReview.open', { documentId: doc, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Marie Martin' }] } as never)) as Json;
    await app.call('docReview.inscribeVisa', { reviewerId: c.circuits[0].reviewers[0].id, verdict: 'favorable', source: 'courriel du 2 décembre' } as never);
    const p2 = point(await vue(a))!;
    expect(p2).toMatchObject({ canApprove: true });
    expect(p2.checks[0]).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });

    await app.call('phases.decide', { projectId: a, rev: await rev(a), phaseKey: 'cadrage', pointKey: POINT, kind: 'approved' } as never);
    const data = derniereDecision(a)!;
    expect(data.reservedApproval).toEqual({ roleKey: 'resp_budget', label: 'Responsable du budget', as: 'station', holder: 'Marie Martin' });
    expect(data.summary).toContain('Point « Arbitrage budgétaire » : validé');
    expect((await vue(a)).decisions.some((x: Json) => x.pointKey === POINT && x.kind === 'approved')).toBe(true);
  });
});
