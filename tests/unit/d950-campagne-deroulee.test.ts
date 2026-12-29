/** D-950, D-951 — dérouler une campagne : ordre et test suivant, résultats permis, refus dits d'avance, anomalie déjà remplie. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { phasesMethod } from '../../src/core/methods/builtin';
import { findType, findWorkflow } from '../../src/core/domain/method-model';
import { anomalyDraft, anomalyFields, campaignRun, nextToRun, openAnomalies, resultFields, testDetails, testerField, verdictOptions, verdictRefusals } from '../../src/core/quality/campaign-run';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { methodeRecette } from '../fixtures/bao14/methode';

let n = 0;
const item = (id: string, typeKey: string, state: string | null, fields: Item['fields'] = {}, title = id): Item =>
  ({ id, projectId: 'p', typeKey, ref: `${typeKey.slice(0, 2).toUpperCase()}-${++n}`, title, state, fields, phase: null, rev: 1, deletedAt: null, createdBy: 'Camille' }) as unknown as Item;

const def = phasesMethod;
const config = resolveQualityConfig(def).config!;
const ex = (id: string, test: string, state: string, campagne = 'c1', more = {}) => item(id, 'execution', state, { cas_de_test: test, campagne, ...more });
const base = () => {
  n = 0;
  return [
    item('c1', 'campagne', 'preparee', {}, 'Version 2'),
    item('c2', 'campagne', 'preparee', {}, 'Version 1'),
    item('t1', 'cas_de_test', 'pret', { scenario: 'Ouvrir la page', resultat_attendu: 'La page s’affiche' }, 'Accueil'),
    item('t2', 'cas_de_test', 'pret', {}, 'Export'),
    ex('e1', 't1', 'a_executer'),
    ex('e2', 't2', 'reussie'),
    ex('e3', 't2', 'a_executer'),
    ex('autre', 't1', 'en_echec', 'c2'),
  ];
};

describe('ordre des tests', () => {
  it('seulement la campagne, par référence, avec les comptes', () => {
    const { tests, counts } = campaignRun(def, config, base(), 'c1');
    expect(tests.map((t) => [t.execution.id, t.test?.id, t.outcome])).toEqual([['e1', 't1', 'todo'], ['e2', 't2', 'passed'], ['e3', 't2', 'todo']]);
    expect(counts).toMatchObject({ todo: 2, passed: 1, failed: 0, total: 3 });
  });
  it('le suivant saute les tests notés, revient au début, et n’est jamais le test quitté', () => {
    const { tests } = campaignRun(def, config, base(), 'c1');
    expect(nextToRun(tests)).toBe('e1');
    expect(nextToRun(tests, 'e1')).toBe('e3');
    expect(nextToRun(tests, 'e3')).toBe('e1');
    expect(nextToRun(tests.filter((t) => t.execution.id !== 'e1'), 'e3')).toBeNull();
    expect(nextToRun([])).toBeNull();
  });
});

describe('résultats', () => {
  it('suit les passages de la méthode ; un test réussi ne se met en échec qu’après « Rejouer »', () => {
    const [e1, e2] = [base()[4]!, base()[5]!];
    expect(Object.fromEntries(Object.entries(verdictOptions(def, config, e1)).map(([k, o]) => [k, o.to]))).toEqual({ passed: 'reussie', failed: 'en_echec' });
    const again = verdictOptions(def, config, e2);
    expect(again.failed).toBeUndefined();
    expect(again.todo).toMatchObject({ to: 'a_executer', label: 'Rejouer' });
  });
  it('dit d’avance que le constat manque, et se tait une fois écrit', () => {
    const e1 = base()[4]!;
    expect(verdictRefusals(def, e1, 'en_echec', e1.fields, '', '2031-01-06')).toEqual(['Notez le résultat obtenu.']);
    expect(verdictRefusals(def, e1, 'en_echec', { ...e1.fields, resultat_obtenu: 'Page blanche' }, '', '2031-01-06')).toEqual([]);
    expect(verdictRefusals(def, e1, 'reussie', e1.fields, '', '2031-01-06')).toEqual([]);
  });
  it('champs du test : le constat d’abord, sans les liens ; le testeur est le seul champ « personne »', () => {
    const e1 = base()[4]!;
    expect(resultFields(def, config, e1, e1.fields).map((f) => f.key)).toEqual(['resultat_obtenu', 'testeur']);
    expect(testerField(def, e1)?.key).toBe('testeur');
    expect(testDetails(def, base()[2]!).map((d) => d.text)).toEqual(['Ouvrir la page', 'La page s’affiche']);
  });
});

describe('anomalie déjà remplie', () => {
  it('titre, lien, constat, scénario, attendu ; gravité par défaut de la méthode', () => {
    const items = base();
    const d = anomalyDraft(def, config, { ...items[4]!, fields: { ...items[4]!.fields, resultat_obtenu: 'Page blanche' } }, items)!;
    expect(d.title).toBe('Échec de CA-3 : Accueil');
    expect(d.fields).toMatchObject({ execution: 'e1', gravite: 'mineure' });
    expect(d.fields.description).toBe('Résultat obtenu : Page blanche\nScénario : Ouvrir la page\nRésultat attendu : La page s’affiche\nCas de test : CA-3 « Accueil ».\nCampagne : CA-1 « Version 2 ».\nExécution : EX-5.');
    expect(d.shown.map((f) => f.key)).toEqual(['gravite', 'correcteur', 'description']);
  });
  it('anomalies déjà ouvertes : celles des autres campagnes sur le même cas de test, jamais les closes', () => {
    const items = [...base(), item('a1', 'anomalie', 'ouverte', { execution: 'autre' }), item('a2', 'anomalie', 'corrigee', { execution: 'e1' }), item('a3', 'anomalie', 'ouverte', { execution: 'e2' })];
    expect(openAnomalies(def, config, items, items[4]!).map((a) => a.id)).toEqual(['a1']);
  });
  it('méthode qui relie l’anomalie au cas de test, sans passages déclarés', () => {
    const libre = methodeRecette('test.d950');
    const cfg = resolveQualityConfig(libre).config!;
    const items = [item('t', 'cas_test', null, {}, 'Net'), item('c', 'campagne', 'preparee'), item('e', 'execution', 'a_executer', { cas_test: 't', campagne: 'c' })];
    expect(anomalyDraft(libre, cfg, items[2]!, items)!.fields).toMatchObject({ cas_test: 't' });
    expect(verdictOptions(libre, cfg, items[2]!)).toMatchObject({ passed: { to: 'reussie' }, failed: { to: 'en_echec' } });
  });
  it('méthode sans anomalies : rien n’est proposé', () => {
    const { anomalies: _none, ...sans } = config;
    expect(anomalyDraft(def, sans, base()[4]!, base())).toBeNull();
  });
});

describe('méthodes modifiées au Studio', () => {
  const edited = (change: (d: typeof def) => void) => {
    const d = structuredClone(def);
    change(d);
    return d;
  };
  it('un calcul est refait avec la saisie avant de juger le passage', () => {
    const d = edited((m) => {
      findType(m, 'execution')!.fields.push({ key: 'mesure', label: 'Mesure', type: 'number' }, { key: 'double', label: 'Double', type: 'number', formula: { op: 'mul', args: [{ field: 'mesure' }, { value: 2 }] } });
      for (const t of findWorkflow(m, 'execution')!.transitions ?? []) if (t.to === 'reussie') t.conditions = [{ op: 'gte', field: 'double', value: 8 }];
    });
    const e1 = base()[4]!;
    expect(verdictRefusals(d, e1, 'reussie', { ...e1.fields, mesure: 3 }, '', '2031-01-06')).toHaveLength(1);
    expect(verdictRefusals(d, e1, 'reussie', { ...e1.fields, mesure: 4 }, '', '2031-01-06')).toEqual([]);
  });
  it('le constat reste le premier champ quand il est obligatoire sous condition', () => {
    const d = edited((m) => {
      const fields = findType(m, 'execution')!.fields;
      fields.unshift({ key: 'env', label: 'Env', type: 'text' });
      fields.find((f) => f.key === 'resultat_obtenu')!.requiredWhen = { op: 'filled', field: 'env' };
    });
    const e1 = base()[4]!;
    expect(resultFields(d, resolveQualityConfig(d).config!, e1, { ...e1.fields, env: 'Essai' })[0]!.key).toBe('resultat_obtenu');
  });
  it('un champ de l’anomalie rendu obligatoire en cours de saisie apparaît, et reste une fois rempli', () => {
    const d = edited((m) => void findType(m, 'anomalie')!.fields.push({ key: 'cause', label: 'Cause', type: 'text', requiredWhen: { op: 'eq', field: 'gravite', value: 'majeure' } }));
    const draft = anomalyDraft(d, resolveQualityConfig(d).config!, base()[4]!, base())!;
    const keys = (edits: Item['fields']) => anomalyFields(d, draft, edits).map((f) => f.key);
    expect(keys({})).not.toContain('cause');
    expect(keys({ gravite: 'majeure' })).toContain('cause');
    expect(keys({ gravite: 'majeure', cause: 'Réseau' })).toContain('cause');
  });
});
