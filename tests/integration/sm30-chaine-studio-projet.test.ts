/**
 * SM-30 (§37) — la chaîne Studio → publication → création du projet → exécution → nouvelle version → changement de version, sur la
 * Méthode Atelier, dans l'application réelle (backend sur un dossier temporaire, sans écran).
 *
 * Critères du plan : (2) un projet A reste en 1.0.0 après la publication d'une 1.1.0, jusqu'à ce qu'on le change de version — avec les
 * éléments restés derrière (SM-26) ; (4) aucune donnée historique perdue (décisions, éléments fournis, Journal) ; Test D : jouer des
 * scénarios n'écrit rien (`total_changes` de la base).
 *
 * L'Atelier est celui de `tests/helpers/sm22-atelier.ts` (STUDIO_PARCOURS §2 : sorties « Validation de l’étude », « Recette prononcée »,
 * trois règles de la méthode). La 1.1.0 retire la réunion de bilan, ajoute un guide et une « Note de cadrage » dans l'étape DÉJÀ passée
 * (l'élément resté derrière le projet A), et ajoute une condition à deux règles.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { compareScenarios, evaluateScenario, newScenario, setScenarioAnswer } from '../../src/core/studio/trial';
import { testEnv, type TestEnv } from '../helpers/backend';
import { atelier } from '../helpers/sm22-atelier';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string };

const KEY = 'user.atelier_sm30';
let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const refus = (p: Promise<unknown>): Promise<Refus> => p.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const num = (sql: string) => app.requireSession().db.get<{ n: number }>(sql)!.n;
const empreinteBase = () => ({
  changes: num('SELECT total_changes() AS n'),
  ops: num('SELECT COUNT(*) AS n FROM sync_ops'),
  events: num('SELECT COUNT(*) AS n FROM events'),
  projects: num('SELECT COUNT(*) AS n FROM projects'),
  items: num('SELECT COUNT(*) AS n FROM items'),
});
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const projet = async (id: string): Promise<Json> => (await app.call('projects.get', { id })).project as Json;
const rev = async (id: string) => (await projet(id)).rev as number;
const decisionsDe = async (id: string): Promise<Json[]> => (await vue(id)).decisions as Json[];
const evenementsDe = async (id: string): Promise<Json[]> => (await app.call('history.list', { projectId: id, limit: 1000 } as never)) as unknown as Json[];

/** Fournit un document attendu (élément créé puis « valide ») : c'est la façon qu'ont les essais des lots de dire « fourni ». */
async function fournir(projectId: string, element: string, titre: string) {
  const it = await app.call('items.create', { projectId, typeKey: 'livrable', title: titre, methodElement: element });
  await app.call('items.transition', { id: it.id, rev: it.rev, to: 'valide' });
}

/** La 1.1.0 : brouillon tiré de la 1.0.0, modifié, publié. Retourne la version. */
async function publier110(): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: KEY, version: '1.0.0' } });
  const d: Souple = structuredClone(draft.definition);
  d.deliverables.push(
    { id: 'doc_guide', label: 'Guide utilisateur', phase: 'bilan', typeKey: 'livrable', obligation: 'optional' },
    { id: 'doc_cadrage', label: 'Note de cadrage', phase: 'demande', typeKey: 'livrable', obligation: 'required' }, // étape déjà passée du projet A
  );
  d.expectedMeetings = d.expectedMeetings.filter((m: Json) => m.id !== 'reu_bilan');
  d.conditionalRules = d.conditionalRules.map((r: Json) => {
    if (r.id === 'regle_crit') return { ...r, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] };
    if (r.id === 'regle_dp') return { ...r, when: { op: 'any', conditions: [r.when, { op: 'at_least', field: 'criticite', value: 'critique' }] } };
    return r;
  });
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: d });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.version as string;
}

describe('SM-30 — chaîne Studio → publication → projet → exécution → version 1.1.0 → changement de version', () => {
  it('le brouillon n’est jamais un projet ; l’essai n’écrit rien ; la publication fige la version', async () => {
    const def = atelier(KEY);
    const draft = await app.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Méthode Atelier', definition: def });
    expect(draft.status).toBe('draft');
    // Un brouillon ne sert pas à créer un projet.
    expect((await refus(app.call('projects.create', { name: 'Trop tôt', methodKey: KEY, methodVersion: '1.0.0' }))).code).toBeDefined();
    expect(await app.call('projects.list', {})).toHaveLength(0);

    // Test D : l'essai (deux scénarios de la maquette) ne change rien dans la base.
    const avant = empreinteBase();
    let s1 = newScenario(draft.definition, 's1', 'Scénario 1');
    let s2 = newScenario(draft.definition, 's2', 'Scénario 2', s1);
    s1 = setScenarioAnswer(setScenarioAnswer(setScenarioAnswer(s1, 'criticite', 'standard'), 'donnees_perso', 'oui'), 'fournisseur', 'non');
    s2 = setScenarioAnswer(setScenarioAnswer(setScenarioAnswer(s2, 'criticite', 'critique'), 'donnees_perso', 'non'), 'fournisseur', 'oui');
    const ecarts = compareScenarios(evaluateScenario(draft.definition, s1.answers), evaluateScenario(draft.definition, s2.answers));
    expect(ecarts.length).toBe(3); // le calcul a eu lieu : les trois écarts de la maquette
    expect(empreinteBase()).toEqual(avant);

    // Publication : 1.0.0 publiée, figée.
    const publiee = await app.call('methods.publish', { key: KEY, version: '1.0.0' });
    expect(publiee.status).toBe('published');
    const lue = await app.call('methods.get', { key: KEY, version: '1.0.0' });
    expect(lue.checksum).toBe(publiee.checksum);
    expect((await refus(app.call('methods.updateDraft', { key: KEY, version: '1.0.0', definition: def }))).code).toBeDefined();
    expect((await app.call('methods.get', { key: KEY, version: '1.0.0' })).checksum).toBe(publiee.checksum);
  });

  it('projet A : créé, exécuté (documents attendus, règle, passages) ; rien n’est créé d’office', async () => {
    await app.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Méthode Atelier', definition: atelier(KEY) });
    await app.call('methods.publish', { key: KEY, version: '1.0.0' });
    const a = await app.call('projects.create', { name: 'Projet A', methodKey: KEY, methodVersion: '1.0.0', fields: { criticite: 'elevee', donnees_perso: 'oui', fournisseur: 'non' } });
    expect(a.methodVersion).toBe('1.0.0');
    expect(await app.call('items.list', { projectId: a.id })).toHaveLength(0); // ARB-R-05 : jamais créés d'office
    let v = await vue(a.id);
    expect(v.current).toBe('demande');
    const docs = (label: string) => v.expected.documents.find((d: Json) => d.label === label);
    expect(docs('Fiche de demande').required).toBe(true);
    expect(docs('Analyse des données personnelles').required).toBe(true); // règle « Données personnelles » (A : Oui)
    expect(v.expected.meetings.find((m: Json) => m.label === 'Réunion de bilan').required).toBe(true); // règle « Criticité élevée »
    expect(v.expected.meetings.find((m: Json) => m.label === 'Réunion de lancement').required).toBe(false); // fournisseur : Non

    // Demande : fournie, passée.
    await fournir(a.id, 'doc_demande', 'Fiche de demande');
    await app.call('phases.decide', { projectId: a.id, rev: await rev(a.id), phaseKey: 'demande', kind: 'approved' });
    v = await vue(a.id);
    expect(v.current).toBe('etude');

    // Étude : le passage est refusé sans le dossier ni l'analyse (document obligatoire par la règle), puis accepté.
    const refusPassage = await refus(app.call('phases.decide', { projectId: a.id, rev: await rev(a.id), phaseKey: 'etude', kind: 'approved' }));
    expect(refusPassage.code).toBeDefined();
    expect((await vue(a.id)).current).toBe('etude');
    await fournir(a.id, 'doc_etude', 'Dossier d’étude');
    await fournir(a.id, 'doc_dp', 'Analyse des données personnelles');
    await app.call('phases.decide', { projectId: a.id, rev: await rev(a.id), phaseKey: 'etude', kind: 'approved' });
    expect((await vue(a.id)).current).toBe('realisation');
  });

  it('1.1.0 publiée : A reste en 1.0.0 ; B naît en 1.1.0 ; le changement de A liste l’élément resté derrière, puis rien n’est perdu', async () => {
    await app.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Méthode Atelier', definition: atelier(KEY) });
    const m10 = await app.call('methods.publish', { key: KEY, version: '1.0.0' });
    const a = await app.call('projects.create', { name: 'Projet A', methodKey: KEY, methodVersion: '1.0.0', fields: { criticite: 'elevee', donnees_perso: 'oui', fournisseur: 'non' } });
    await fournir(a.id, 'doc_demande', 'Fiche de demande');
    await app.call('phases.decide', { projectId: a.id, rev: await rev(a.id), phaseKey: 'demande', kind: 'approved' });

    // Critère (2) : la publication d'une 1.1.0 ne touche pas A.
    const avantPublication = { projet: await projet(a.id), vue: await vue(a.id) };
    const v11 = await publier110();
    expect(v11).toBe('1.1.0');
    const apresPublication = { projet: await projet(a.id), vue: await vue(a.id) };
    expect(apresPublication.projet.methodVersion).toBe('1.0.0');
    expect(apresPublication.projet).toEqual(avantPublication.projet);
    expect(apresPublication.vue.expected).toEqual(avantPublication.vue.expected); // A attend toujours la 1.0.0 : pas de « Note de cadrage »
    expect((await app.call('methods.get', { key: KEY, version: '1.0.0' })).checksum).toBe(m10.checksum);

    // B est créé en 1.1.0, avec ses propres réponses.
    const b = await app.call('projects.create', { name: 'Projet B', methodKey: KEY, methodVersion: '1.1.0', fields: { criticite: 'standard', donnees_perso: 'non', fournisseur: 'oui' } });
    expect(b.methodVersion).toBe('1.1.0');
    expect((await app.call('items.list', { projectId: b.id }))).toHaveLength(0);
    const vb = await vue(b.id);
    expect(vb.expected.documents.map((d: Json) => d.label)).toContain('Note de cadrage');
    expect(vb.expected.meetings.map((m: Json) => m.label)).not.toContain('Réunion de bilan');
    expect((await projet(a.id)).methodVersion).toBe('1.0.0'); // créer B ne touche pas A

    // Le changement : la note de cadrage, nouvelle dans une étape déjà passée, est restée derrière ; rien n'est proposé avant de la trancher.
    const plan = (await app.call('projects.migrationPlan', { id: a.id, toVersion: '1.1.0' } as never)) as Json;
    expect(plan.leftBehind.map((x: Json) => x.key)).toEqual(['deliverable:doc_cadrage']);
    expect(plan.blocking.join(' ')).toMatch(/1 élément à trancher/);
    expect(plan.impacts).toEqual(expect.arrayContaining(['La réunion « Réunion de bilan » n’est plus demandée pour ce projet.']));
    const r0 = await rev(a.id);
    expect((await refus(app.call('projects.migrate', { id: a.id, rev: r0, toVersion: '1.1.0' } as never))).code).toBe('VALIDATION');
    expect((await projet(a.id)).methodVersion).toBe('1.0.0');

    // Critère (4) : tout ce qui est historique avant le changement l'est encore après.
    const avant = { decisions: await decisionsDe(a.id), items: await app.call('items.list', { projectId: a.id }), evenements: await evenementsDe(a.id), champs: (await projet(a.id)).fields };
    expect(avant.decisions.length).toBeGreaterThan(0);
    expect(avant.evenements.length).toBeGreaterThan(0);
    const migre = await app.call('projects.migrate', { id: a.id, rev: r0, toVersion: '1.1.0', resolutions: { 'deliverable:doc_cadrage': 'complete' } } as never);
    expect(migre.project.methodVersion).toBe('1.1.0');
    expect((await projet(b.id)).methodVersion).toBe('1.1.0');
    const apres = { decisions: await decisionsDe(a.id), items: await app.call('items.list', { projectId: a.id }), evenements: await evenementsDe(a.id), champs: (await projet(a.id)).fields };
    expect(apres.decisions.map((d: Json) => d.id)).toEqual(expect.arrayContaining(avant.decisions.map((d: Json) => d.id)));
    expect(apres.items.map((i: Json) => [i.id, i.title, i.state])).toEqual(avant.items.map((i: Json) => [i.id, i.title, i.state]));
    expect(apres.champs).toEqual(avant.champs);
    for (const e of avant.evenements) expect(apres.evenements.map((x: Json) => x.id)).toContain(e.id);
    expect(apres.evenements.length).toBeGreaterThan(avant.evenements.length);
    // Le document « à compléter » (tranché) est maintenant attendu ; l'étape passée n'est pas rouverte.
    const v = await vue(a.id);
    expect(v.phases.find((p: Json) => p.key === 'demande').status).toBe('passed');
    expect(v.current).toBe('etude');
    expect(v.expected.documents.map((d: Json) => d.label)).toContain('Note de cadrage');

    // Retour : A revient en 1.0.0 avec la même histoire.
    const migrations = (await app.call('projects.migrations', { id: a.id } as never)) as Json[];
    await app.call('projects.revertMigration', { id: a.id, rev: await rev(a.id), migrationId: migrations[0]!.id });
    expect((await projet(a.id)).methodVersion).toBe('1.0.0');
    expect((await decisionsDe(a.id)).map((d: Json) => d.id)).toEqual(expect.arrayContaining(avant.decisions.map((d: Json) => d.id)));
    expect((await app.call('items.list', { projectId: a.id })).map((i: Json) => [i.id, i.title, i.state])).toEqual(avant.items.map((i: Json) => [i.id, i.title, i.state]));
    expect((await projet(a.id)).fields).toEqual(avant.champs);
  });
});
