/**
 * SM-22 — règles de la méthode exécutées par le moteur (UC-20, UC-22 ; critères (4), (5) du plan ; D-139 Q-RETROACTIF, ARB-I-26,
 * ARB-I-07). Application réelle sur un dossier temporaire, horloge imposée. Les obligations se calculent à chaque lecture : rien
 * n'est stocké, l'étape et les décisions ne bougent jamais à cause d'une règle de la méthode.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';
import { atelier } from '../helpers/sm22-atelier';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string; details?: unknown };

const JOUR = 86_400_000;
const horloge = { at: Date.parse('2026-11-02T08:00:00.000Z') };
const aujourdhui = (jour: number) => { horloge.at = Date.parse('2026-11-02T08:00:00.000Z') + (jour - 2) * JOUR; };

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  aujourdhui(2);
  env = testEnv();
  app = env.makeApp({ clock: () => new Date(horloge.at) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const refus = (p: Promise<unknown>): Promise<Refus> => p.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const DOCS = 'Documents obligatoires fournis';
const REUNIONS = 'Réunions obligatoires tenues';

/** L'Atelier, plus « Criticité critique » (la fiche de risques et la réunion de bilan deviennent obligatoires) et « Revue si données personnelles » (ajoute un point). */
function methode(): MethodDefinition {
  const d: Souple = atelier('user.atelier_moteur');
  d.conditionalRules.push({ id: 'regle_critique', label: 'Criticité critique', when: { op: 'at_least', field: 'criticite', value: 'critique' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] });
  d.expectedMeetings.push({ id: 'reu_revue', label: 'Revue de conception', phase: 'etude', obligation: 'optional' });
  d.conditionalRules.push({ id: 'regle_reunion', label: 'Revue si fournisseur', when: { op: 'eq', field: 'fournisseur', value: 'oui' }, then: [{ do: 'require', target: { kind: 'meeting', id: 'reu_revue' } }] });
  d.conditionalRules.push({ id: 'regle_revue', label: 'Revue si données personnelles', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_revue' } }] });
  return d as MethodDefinition;
}
async function projet(fields: Json = { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' }, def: MethodDefinition = methode()): Promise<string> {
  await app.call('methods.importDefinition', { definition: def });
  return (await app.call('projects.create', { name: 'Projet Atelier', methodKey: def.key, fields })).id;
}
const projet_ = async (id: string) => (await app.call('projects.get', { id })).project as Json;
const reglages = async (id: string, fields: Json) => app.call('projects.update', { id, rev: (await projet_(id)).rev, fields });
const decider = async (id: string, phaseKey: string, params: Json): Promise<Json> =>
  (await app.call('phases.decide', { projectId: id, rev: (await projet_(id)).rev, phaseKey, ...params } as never)) as Json;
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const check = (checks: Json[], nom = DOCS): Json | undefined => checks.find((c) => c.message === nom);
async function fournir(id: string, methodElement: string, titre = 'Pièce'): Promise<Json> {
  const it = (await app.call('items.create', { projectId: id, typeKey: 'livrable', title: titre, methodElement } as never)) as Json;
  return (await app.call('items.transition', { id: it.id, rev: it.rev, to: 'valide' })) as Json;
}
/** Demande passée le 4 novembre ; l'Étude est en cours. */
async function enEtude(id: string): Promise<void> {
  aujourdhui(3);
  await fournir(id, 'doc_demande', 'Fiche de demande');
  aujourdhui(4);
  await decider(id, 'demande', { kind: 'approved' });
}
/** L'Étude validée le 10 novembre : le projet est en Réalisation. */
async function enRealisation(id: string): Promise<void> {
  await enEtude(id);
  aujourdhui(9);
  await fournir(id, 'doc_etude', 'Dossier d’étude');
  aujourdhui(10);
  await decider(id, 'etude', { kind: 'approved' });
}

describe('SM-22 (1) — une réponse change l’obligation, calculée à chaque lecture', () => {
  it('données personnelles : « Non » puis « Oui » ; « Non » de nouveau : l’analyse n’est demandée qu’aussi longtemps que la règle de la méthode l’impose', async () => {
    const id = await projet();
    await enEtude(id);
    expect(check((await vue(id)).checks)?.detail).toBe('0 sur 1 fourni. Manquant : « Dossier d’étude ».');
    await reglages(id, { donnees_perso: 'oui' });
    expect(check((await vue(id)).checks)?.detail).toBe('0 sur 2 fournis. Manquants : « Dossier d’étude », « Analyse des données personnelles ».');
    await reglages(id, { donnees_perso: 'non' });
    expect(check((await vue(id)).checks)?.detail).toBe('0 sur 1 fourni. Manquant : « Dossier d’étude ».');
  });
  it('une méthode du format 1 (« Méthode par phases ») : aucun prérequis de plus, aucune règle', async () => {
    const id = (await app.call('projects.create', { name: 'Projet v1', methodKey: phasesMethod.key })).id;
    const o = await vue(id);
    expect(check(o.checks)).toBeUndefined();
    expect(check(o.checks, REUNIONS)).toBeUndefined();
  });
});

describe('SM-22 (1) — une règle de la méthode rend une réunion obligatoire : « tenue » seulement', () => {
  it('fournisseur externe Oui : la revue de conception est demandée à la sortie de l’Étude, et une réunion annulée ne compte pas', async () => {
    const id = await projet();
    await enEtude(id);
    expect(check((await vue(id)).checks, REUNIONS)).toBeUndefined();
    await reglages(id, { fournisseur: 'oui' });
    expect(check((await vue(id)).checks, REUNIONS)).toMatchObject({ ok: false, detail: '0 sur 1 tenue. Manquante : « Revue de conception ».' });
    const plan = (await app.call('items.create', { projectId: id, typeKey: 'reunion', title: 'Revue', fields: { date_reunion: '2026-11-20' }, methodElement: 'reu_revue' } as never)) as Json;
    await app.call('items.transition', { id: plan.id, rev: plan.rev, to: 'annulee' });
    expect(check((await vue(id)).checks, REUNIONS)?.ok).toBe(false);
    const autre = (await app.call('items.create', { projectId: id, typeKey: 'reunion', title: 'Revue 2', fields: { date_reunion: '2026-11-21' }, methodElement: 'reu_revue' } as never)) as Json;
    await app.call('items.transition', { id: autre.id, rev: autre.rev, to: 'tenue' });
    expect(check((await vue(id)).checks, REUNIONS)).toMatchObject({ ok: true, detail: '1 sur 1 tenue.' });
  });
});

describe('SM-22 (4) — aucun effet sur l’étape ni sur une décision', () => {
  it('changer les réponses ne bouge ni l’étape courante, ni les étapes passées, ni une décision enregistrée', async () => {
    const id = await projet();
    await enRealisation(id);
    const avant = await vue(id);
    aujourdhui(12);
    await reglages(id, { criticite: 'critique', donnees_perso: 'oui', fournisseur: 'oui' });
    const apres = await vue(id);
    expect(apres.current).toBe(avant.current);
    expect(apres.phases).toEqual(avant.phases);
    expect(apres.decisions).toEqual(avant.decisions);
    expect(apres.phases.find((p: Json) => p.key === 'etude').status).toBe('passed');
  });
  it('la lecture des règles n’écrit rien : deux lectures de suite laissent la même version du projet', async () => {
    const id = await projet();
    await enEtude(id);
    const rev = (await projet_(id)).rev;
    await vue(id);
    await vue(id);
    expect((await projet_(id)).rev).toBe(rev);
  });
});

describe('SM-22 (5) — « Critique » après l’Étude validée : le passé est gardé, l’élément s’ajoute au prochain point', () => {
  async function critique(id: string): Promise<void> {
    await enRealisation(id);
    aujourdhui(12);
    await reglages(id, { criticite: 'critique' });
  }
  it('l’Étude reste validée, rien n’est rouvert, la décision de l’Étude est gardée', async () => {
    const id = await projet();
    await critique(id);
    const o = await vue(id);
    expect(o.current).toBe('realisation');
    expect(o.phases.find((p: Json) => p.key === 'etude').status).toBe('passed');
    expect(o.decisions.filter((d: Json) => d.phaseKey === 'etude' && d.kind === 'approved')).toHaveLength(1);
  });
  it('au prochain point (la sortie de la Réalisation) : « Fiche de risques » manquante, devenue obligatoire le 12/11/2026', async () => {
    const id = await projet();
    await critique(id);
    const c = check((await vue(id)).checks)!;
    expect(c.ok).toBe(false);
    expect(c.detail).toContain('« Fiche de risques » (manquant, devenu obligatoire le 12/11/2026)');
    expect(c.detail).toContain('« Procès-verbal de recette »');
  });
  it('le passage est refusé tant que la fiche n’est pas fournie (le texte dit pourquoi) ; l’exception justifiée est permise par le point', async () => {
    const id = await projet();
    await critique(id);
    await fournir(id, 'doc_pv', 'Procès-verbal');
    const r = await refus(decider(id, 'realisation', { kind: 'approved' }));
    expect(r.code).toBe('VALIDATION');
    expect(JSON.stringify(r.details)).toContain(DOCS);
    expect(r.message).toMatch(/exception justifiée/);
    expect(check((await vue(id)).checks)?.detail).toContain('devenu obligatoire le 12/11/2026');
    aujourdhui(13);
    const ok = await decider(id, 'realisation', { kind: 'derogation', comment: 'La fiche de risques sera faite avec le bilan' });
    expect(JSON.stringify(ok)).toContain('La fiche de risques sera faite');
    // L'historique garde le texte du prérequis tel qu'il était, date comprise.
    const d = (await vue(id)).decisions.find((x: Json) => x.phaseKey === 'realisation');
    expect(check(d.checks)?.detail).toContain('« Fiche de risques » (manquant, devenu obligatoire le 12/11/2026)');
  });
  it('fournie, la fiche permet « Validé » ; la décision garde le texte du prérequis', async () => {
    const id = await projet();
    await critique(id);
    await fournir(id, 'doc_pv', 'Procès-verbal');
    await fournir(id, 'doc_risques', 'Fiche de risques');
    aujourdhui(13);
    await decider(id, 'realisation', { kind: 'approved' });
    const d = (await vue(id)).decisions.find((x: Json) => x.phaseKey === 'realisation');
    expect(d.kind).toBe('approved');
    expect(check(d.checks)?.ok).toBe(true);
  });
  it('devenue obligatoire AVANT la décision de l’Étude : elle y était déjà demandée, rien ne se déplace', async () => {
    const id = await projet();
    await enEtude(id);
    aujourdhui(6);
    await reglages(id, { criticite: 'critique' });
    expect(check((await vue(id)).checks)?.detail).toBe('0 sur 2 fournis. Manquants : « Dossier d’étude », « Fiche de risques ».');
    expect(check((await vue(id)).checks)?.detail).not.toContain('devenu obligatoire');
  });
});

describe('SM-22 — un point ajouté par une règle de la méthode (ARB-I-07 : « est ajouté » seulement)', () => {
  it('« Revue intermédiaire » n’existe que si les données personnelles sont Oui ; sans elle, elle ne se décide pas ; avec elle, elle est obligatoire et la sortie l’attend', async () => {
    const id = await projet();
    await enEtude(id);
    expect((await vue(id)).points.map((p: Json) => p.key)).toEqual(['pt_suivi']);
    expect((await refus(decider(id, 'etude', { pointKey: 'pt_revue', kind: 'approved' }))).code).toBe('VALIDATION');
    await reglages(id, { donnees_perso: 'oui' });
    const o = await vue(id);
    expect(o.points.map((p: Json) => p.key)).toEqual(['pt_revue', 'pt_suivi']);
    expect(o.missingPoints.map((p: Json) => p.key)).toEqual(['pt_revue']);
    expect(o.canApprove).toBe(false);
    await decider(id, 'etude', { pointKey: 'pt_revue', kind: 'approved' });
    expect((await vue(id)).missingPoints).toEqual([]);
  });
  it('une décision déjà prise sur un point reste dans l’historique quand une règle le retire', async () => {
    const id = await projet({ criticite: 'standard', donnees_perso: 'oui', fournisseur: 'non' });
    await enEtude(id);
    await decider(id, 'etude', { pointKey: 'pt_revue', kind: 'approved' });
    await reglages(id, { donnees_perso: 'non' });
    const o = await vue(id);
    expect(o.points.map((p: Json) => p.key)).toEqual(['pt_suivi']);
    expect(o.decisions.some((d: Json) => d.pointKey === 'pt_revue' && d.kind === 'approved')).toBe(true);
  });
});
