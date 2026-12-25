/**
 * Mandat D-288, tranche studio-suites (Demandes D1 à D3 de s05 ; UC-07, UC-11, UC-12) — fonctions pures du Studio, sans écran.
 *
 * D1 : une règle de la méthode compare un nombre (« Montant estimé » est inférieur à 40 000) ou une date ; « 40 000 » et « 12,5 » sont
 * lus ici ; la phrase « En clair » ; les comparaisons proposées par type ; ce qui est dit sous la règle.
 * D2 : `addMeetingKind` ajoute un seul type « Réunion » (usage « Réunion ») et son suivi ; jamais en double, jamais sur un homonyme.
 * D3 : `suggestPlural` (table de cas) et le pluriel proposé par `newObjectType`.
 * Données fictives (« Aménagement de quartier »).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { interpretMethod } from '../../src/core/domain/method-reader';
import { validateMethodDraft } from '../../src/core/domain/method-validation';
import { deliverableObligations, resolveRules } from '../../src/core/domain/obligations';
import { phasesMethod } from '../../src/core/methods/builtin';
import { newObjectType } from '../../src/core/studio/editing';
import { addMeeting, addMeetingKind, homonymMeetingKind, meetingKinds, updateMeeting } from '../../src/core/studio/meeting-editing';
import { suggestPlural } from '../../src/core/studio/plural';
import { comparisonChoices, fromFlat, numberFromText, numberRefusal, ruleNotes, ruleProblems, ruleSentence, toFlat, type FlatRule } from '../../src/core/studio/rule-editing';

/** Comparaisons proposées pour toute question (G-studio-7). */
const RENSEIGNE = ['est renseigné', 'n’est pas renseigné'];

type Souple = any;

/** Méthode fictive : « Montant estimé » (nombre), « Date de lancement » (date), « Secteur » (liste), « Commentaire » (texte), « Urgent » (case). */
function quartier(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  Object.assign(d, { key: 'user.amenagement_quartier', version: '1.1.0', name: 'Aménagement de quartier', formatVersion: 2 });
  d.projectFields = [
    ...d.projectFields,
    { key: 'montant', label: 'Montant estimé', type: 'number' },
    { key: 'lancement', label: 'Date de lancement', type: 'date' },
    { key: 'secteur', label: 'Secteur', type: 'enum', options: [{ key: 'nord', label: 'Nord' }, { key: 'sud', label: 'Sud' }] },
    { key: 'commentaire', label: 'Commentaire', type: 'text' },
    { key: 'urgent', label: 'Urgent', type: 'boolean' },
  ];
  d.deliverables = [{ id: 'doc_delib', label: 'Délibération budgétaire', phase: d.phases[0].key, typeKey: 'document', obligation: 'required' }];
  d.conditionalRules = [{ id: 'regle_petit', label: 'Petit montant', when: { op: 'lt', field: 'montant', value: 40000 }, then: [{ do: 'exclude', target: { kind: 'deliverable', id: 'doc_delib' } }] }];
  return d as MethodDefinition;
}
const DEF = quartier();
const regle = (when: Souple): Souple => ({ id: 'regle_x', label: 'Essai', when, then: [{ do: 'exclude', target: { kind: 'deliverable', id: 'doc_delib' } }] });
const avec = (when: Souple, def = DEF): MethodDefinition => ({ ...structuredClone(def), conditionalRules: [regle(when)] }) as MethodDefinition;
const plat = (field: string, op: Souple, value: string): FlatRule => ({ combinator: 'all', conditions: [{ kind: 'answer', field, op, value }] });

describe('D1 — une règle de la méthode compare un nombre : aller-retour à plat', () => {
  it('lt, lte, gt, gte sur une question nombre : lus à plat (plus « avancés »), réécrits à l’identique', () => {
    for (const op of ['lt', 'lte', 'gt', 'gte'] as const) {
      const when = { op, field: 'montant', value: 40000 };
      const flat = toFlat(when as Souple);
      expect(flat, op).toEqual({ combinator: 'all', conditions: [{ kind: 'answer', field: 'montant', op, value: '40000' }] });
      expect(fromFlat(flat!, DEF), op).toEqual(when);
    }
  });
  it('« est inférieur à » écrit `lt`, jamais `eq` ; plusieurs conditions gardent chacune leur comparaison', () => {
    expect(fromFlat(plat('montant', 'lt', '40000'), DEF)).toEqual({ op: 'lt', field: 'montant', value: 40000 });
    const deux: FlatRule = { combinator: 'any', conditions: [{ kind: 'answer', field: 'montant', op: 'gte', value: '100000' }, { kind: 'answer', field: 'secteur', op: 'eq', value: 'nord' }] };
    expect(fromFlat(deux, DEF)).toEqual({ op: 'any', conditions: [{ op: 'gte', field: 'montant', value: 100000 }, { op: 'eq', field: 'secteur', value: 'nord' }] });
  });
  it('un nombre saisi à la française : « 40 000 » lu 40000, « 12,5 » lu 12.5 ; l’illisible reste un texte, signalé', () => {
    expect(numberFromText('40 000')).toBe(40000);
    expect(numberFromText('40 000')).toBe(40000);
    expect(numberFromText('12,5')).toBe(12.5);
    expect(numberFromText('12.5')).toBe(12.5);
    expect(numberFromText('-3')).toBe(-3);
    for (const x of ['', 'quarante', '12,', '1,2,3']) expect(numberFromText(x), x).toBeNull();
  });
  it('relance 1, C1 — la lecture est celle du noyau (`parseNumber`) : « 40 000 € » lu, « 4 0000 » refusé avec la phrase du noyau', () => {
    expect(numberFromText('40 000 €')).toBe(40000);
    expect(numberFromText('1.234,5')).toBe(1234.5);
    expect(numberFromText('-3')).toBe(-3);
    expect(numberFromText('4 0000')).toBeNull();
    expect(numberRefusal('4 0000')).toBe('« 4 0000 » n’est pas un nombre reconnu.');
    expect(numberRefusal('40 000 €')).toBeNull();
    expect(numberRefusal('')).toBeNull();
    expect(fromFlat(plat('montant', 'lt', '40 000 €'), DEF)).toEqual({ op: 'lt', field: 'montant', value: 40000 });
    expect(fromFlat(plat('montant', 'lt', '4 0000'), DEF)).toEqual({ op: 'lt', field: 'montant', value: '4 0000' });
    expect(fromFlat(plat('montant', 'lt', '40 000'), DEF)).toEqual({ op: 'lt', field: 'montant', value: 40000 });
    expect(fromFlat(plat('montant', 'lte', '12,5'), DEF)).toEqual({ op: 'lte', field: 'montant', value: 12.5 });
    expect(fromFlat(plat('montant', 'eq', '40 000'), DEF)).toEqual({ op: 'eq', field: 'montant', value: 40000 });
    const illisible = fromFlat(plat('montant', 'lt', 'quarante mille'), DEF);
    expect(illisible).toEqual({ op: 'lt', field: 'montant', value: 'quarante mille' });
    expect(ruleProblems(DEF, regle(illisible))).toContain('« Montant estimé » est un nombre : la valeur « quarante mille » n’en est pas un.');
    // Le champ relit une décimale avec la virgule.
    expect(toFlat({ op: 'lte', field: 'montant', value: 12.5 } as Souple)!.conditions[0]).toMatchObject({ value: '12,5' });
  });
  it('une date vidée : aucune comparaison au texte vide (valeur absente, condition fausse), dite sous la règle', () => {
    const vide = fromFlat(plat('lancement', 'gt', ''), DEF);
    expect(vide).toEqual({ op: 'gt', field: 'lancement', value: null });
    expect(toFlat(vide)).toEqual(plat('lancement', 'gt', ''));
    expect(ruleProblems(DEF, regle(vide))).toContain('« Date de lancement » : choisissez une date.');
    // « est » vide garde son sens d'avant (texte vide).
    expect(fromFlat(plat('lancement', 'eq', ''), DEF)).toEqual({ op: 'eq', field: 'lancement', value: '' });
  });
  it('une date : comparée telle que le format l’écrit (AAAA-MM-JJ), dite JJ/MM/AAAA', () => {
    const when = { op: 'lt', field: 'lancement', value: '2027-03-01' };
    expect(fromFlat(toFlat(when as Souple)!, DEF)).toEqual(when);
    expect(ruleSentence(DEF, regle(when)).inClear).toBe('Si « Date de lancement » est avant le « 01/03/2027 », alors « Délibération budgétaire » est retiré.');
    expect(ruleSentence(DEF, regle({ ...when, op: 'gte' })).when).toBe('« Date de lancement » est au plus tôt le « 01/03/2027 »');
  });
});

describe('D1 — la phrase « En clair » et les comparaisons proposées', () => {
  it('« Si « Montant estimé » est inférieur à « 40 000 », alors … »', () => {
    expect(ruleSentence(DEF, DEF.conditionalRules![0]!).inClear).toBe('Si « Montant estimé » est inférieur à « 40 000 », alors « Délibération budgétaire » est retiré.');
    expect(ruleSentence(DEF, regle({ op: 'gte', field: 'montant', value: 12.5 })).when).toBe('« Montant estimé » est supérieur ou égal à « 12,5 »');
  });
  it('relance 1, C2 — la phrase dit la valeur enregistrée, sans arrondi', () => {
    expect(ruleSentence(DEF, regle({ op: 'lt', field: 'montant', value: 0.0005 })).when).toBe('« Montant estimé » est inférieur à « 0,0005 »');
    expect(ruleSentence(DEF, regle({ op: 'lt', field: 'montant', value: 1234567.125 })).when).toBe('« Montant estimé » est inférieur à « 1 234 567,125 »');
  });
  it('par type : nombre et date, cinq comparaisons ; liste de deux choix, texte et case, « est » ; « est renseigné » partout', () => {
    const f = (key: string) => DEF.projectFields.find((x) => x.key === key);
    const mots = (key: string) => comparisonChoices(f(key)).map((c) => c.label);
    expect(mots('montant')).toEqual(['est', 'est inférieur à', 'est inférieur ou égal à', 'est supérieur à', 'est supérieur ou égal à', ...RENSEIGNE]);
    expect(comparisonChoices(f('montant')).map((c) => c.value)).toEqual(['eq', 'lt', 'lte', 'gt', 'gte', 'filled', 'not_filled']);
    expect(mots('lancement')).toEqual(['est', 'est avant le', 'est au plus tard le', 'est après le', 'est au plus tôt le', ...RENSEIGNE]);
    expect(mots('secteur')).toEqual(['est', ...RENSEIGNE]);
    expect(mots('commentaire')).toEqual(['est', ...RENSEIGNE]);
    expect(mots('urgent')).toEqual(['est', ...RENSEIGNE]);
    expect(mots('absente')).toEqual(['est', ...RENSEIGNE]);
  });
  it('sous la règle : sans réponse, la comparaison est fausse (non bloquant) ; rien pour « est »', () => {
    expect(ruleNotes(DEF, DEF.conditionalRules![0]!)).toEqual(['Sans réponse à « Montant estimé », la comparaison « est inférieur à » est fausse.']);
    expect(ruleNotes(DEF, regle({ op: 'eq', field: 'montant', value: 40000 }))).toEqual([]);
    expect(ruleNotes(DEF, regle({ op: 'not', condition: { op: 'lt', field: 'montant', value: 40000 } }))).toEqual([]);
    expect(ruleProblems(DEF, DEF.conditionalRules![0]!)).toEqual([]);
  });
  it('la question a changé de type après coup (nombre → liste, texte) : une phrase sous la règle, la règle reste modifiable', () => {
    const changee: Souple = structuredClone(DEF);
    changee.projectFields.find((x: Souple) => x.key === 'montant').type = 'text';
    expect(ruleProblems(changee, changee.conditionalRules[0])).toContain('« Montant estimé » n’est ni un nombre ni une date : « est inférieur à » ne s’applique pas.');
    expect(toFlat(changee.conditionalRules[0].when)).not.toBeNull();
    expect(ruleProblems(DEF, regle({ op: 'gt', field: 'secteur', value: 'nord' }))).toContain('« Secteur » n’est ni un nombre ni une date : « est supérieur à » ne s’applique pas.');
  });
});

describe('D1 — le moteur, inchangé, applique la règle écrite par le Studio', () => {
  const MODEL = interpretMethod(DEF);
  const requis = (fields: Souple) =>
    deliverableObligations(MODEL, resolveRules(MODEL, { fieldDefs: DEF.projectFields, fields, decisions: [], currentPhaseKey: DEF.phases[0]!.key })).find((o) => o.deliverable.id === 'doc_delib');
  it('20 000 retire la délibération ; 60 000, 40 000 et « sans réponse » la gardent', () => {
    expect(requis({ montant: 20000 })).toBeUndefined();
    for (const fields of [{ montant: 60000 }, { montant: 40000 }, {}]) expect(requis(fields), JSON.stringify(fields)).toMatchObject({ required: true });
  });
  it('une date : avant le 01/03/2027 retire, le 01/03/2027 et sans réponse gardent', () => {
    const def = avec({ op: 'lt', field: 'lancement', value: '2027-03-01' });
    const m = interpretMethod(def);
    const r = (fields: Souple) => deliverableObligations(m, resolveRules(m, { fieldDefs: def.projectFields, fields, decisions: [], currentPhaseKey: def.phases[0]!.key })).find((o) => o.deliverable.id === 'doc_delib');
    expect(r({ lancement: '2027-02-28' })).toBeUndefined();
    expect(r({ lancement: '2027-03-01' })).toMatchObject({ required: true });
    expect(r({})).toMatchObject({ required: true });
  });
});

describe('D2 — le type « Réunion » ajouté d’un clic', () => {
  const sans = (): MethodDefinition => {
    const d: Souple = structuredClone(DEF);
    const parties = new Set(d.objectTypes.filter((t: Souple) => t.traits.includes('meeting')).map((t: Souple) => t.key));
    d.objectTypes = d.objectTypes.filter((t: Souple) => !parties.has(t.key));
    d.views = d.views.filter((v: Souple) => !(v.typeKeys ?? []).some((k: string) => parties.has(k)));
    return d as MethodDefinition;
  };
  it('un seul type de trait « réunion », pluriel « Réunions », suivi « À faire », « En cours », « Terminé » ; puis la réunion', () => {
    const base = sans();
    expect(meetingKinds(base)).toEqual([]);
    expect(validateMethodDraft(base).issues).toEqual([]);
    expect(addMeeting(base, base.phases[0]!.key)).toEqual({ refused: 'Ajoutez d’abord une sorte d’élément « réunion » pour porter les réunions attendues.' });
    const r = addMeetingKind(base);
    expect(r).not.toHaveProperty('refused');
    const { def, typeKey } = r as { def: MethodDefinition; typeKey: string };
    const kinds = meetingKinds(def);
    expect(kinds).toHaveLength(1);
    expect(kinds[0]).toMatchObject({ key: typeKey, label: 'Réunion', pluralLabel: 'Réunions', traits: ['meeting'] });
    const wf = def.workflows.find((w) => w.key === kinds[0]!.workflow)!;
    expect(wf.states.map((s) => [s.label, s.category])).toEqual([['À faire', 'todo'], ['En cours', 'active'], ['Terminé', 'done']]);
    expect(def.objectTypes.slice(0, -1)).toEqual(base.objectTypes);
    // La réunion attendue, rendue obligatoire : « 0 bloquant ».
    const m = addMeeting(def, def.phases[0]!.key) as { def: MethodDefinition; meetingId: string };
    const obligatoire = (updateMeeting(m.def, m.meetingId, { obligation: 'required' }) as { def: MethodDefinition }).def;
    expect(validateMethodDraft(obligatoire).issues).toEqual([]);
    expect(validateMethodDraft(m.def).ok).toBe(true);
  });
  it('un second appel ne crée pas de second type', () => {
    const une = (addMeetingKind(sans()) as { def: MethodDefinition }).def;
    expect(addMeetingKind(une)).toEqual({ refused: 'La méthode a déjà une sorte d’élément « réunion ».' });
    expect(meetingKinds(une)).toHaveLength(1);
  });
  it('un type nommé « Réunion » sans l’usage : aucun second type, la phrase dit de cocher l’usage', () => {
    const base: Souple = sans();
    base.objectTypes.push({ ...newObjectType(base, 'réunion'), traits: [] });
    expect(homonymMeetingKind(base)?.label).toBe('réunion');
    expect(addMeetingKind(base)).toEqual({ refused: 'Le type d’élément « réunion » existe déjà : cochez son usage « Réunion » dans « Types d’éléments ».' });
    expect(homonymMeetingKind(sans())).toBeUndefined();
    // Relance 1, C4 : sans casse ni accents, « Reunion » est aussi un homonyme.
    for (const libelle of ['Reunion', 'REUNION', ' réunion ']) {
      const d: Souple = sans();
      d.objectTypes.push({ key: 'reu', label: libelle, pluralLabel: 'Reunions', refPrefix: 'RE', traits: [], fields: [] });
      expect(homonymMeetingKind(d)?.label, libelle).toBe(libelle);
      expect(addMeetingKind(d), libelle).toHaveProperty('refused');
    }
  });
});

describe('D3 — le pluriel proposé d’un type neuf', () => {
  it('table de cas', () => {
    const cas: [string, string][] = [
      ['Contribution', 'Contributions'],
      ['Réunion', 'Réunions'],
      ['Avis', 'Avis'],
      ['Prix', 'Prix'],
      ['Bureau', 'Bureaux'],
      ['Journal', 'Journaux'],
      ['Ligne budgétaire', 'Lignes budgétaires'],
      ['Demande de changement', 'Demandes de changement'],
      ['Procès-verbal', 'Procès-verbaux'],
      ['PV', 'PV'],
      ['Fiche d’analyse', 'Fiches d’analyse'],
      ['Lieu', 'Lieux'],
      ['Festival', 'Festivals'],
      ['Travail', 'Travaux'],
      ['  Contribution  ', 'Contributions'],
      ['Avant-projet', 'Avant-projets'],
      ['Avant-projet sommaire', 'Avant-projets sommaires'],
      ['Contre-proposition', 'Contre-propositions'],
      ['Pré-étude', 'Pré-études'],
      ['Question et réponse', 'Questions et réponses'],
      ['Document (PDF)', 'Documents (PDF)'],
      ['Question & réponse', 'Questions & réponses'],
      ['Document (version finale)', 'Documents (version finale)'],
      ['Lot 2', 'Lots 2'],
      ['', ''],
    ];
    for (const [l, p] of cas) expect(suggestPlural(l), l).toBe(p);
  });
  it('`newObjectType` propose le pluriel ; un type existant n’est jamais touché', () => {
    expect(newObjectType(DEF, 'Contribution').pluralLabel).toBe('Contributions');
    expect(newObjectType(DEF, 'Avis').pluralLabel).toBe('Avis');
    const avant = structuredClone(DEF.objectTypes);
    newObjectType(DEF, 'Contribution');
    expect(DEF.objectTypes).toEqual(avant);
  });
});

describe('STU-17 — valeur de comparaison vide, question lue et visée par la même règle de la méthode', () => {
  const vise = (when: Souple, effet: Souple): Souple => ({ id: 'regle_y', label: 'Essai', when, then: [effet] });
  it('une valeur vide est dite sous la règle, selon le type de la question (texte, liste, nombre, case, date)', () => {
    expect(ruleProblems(DEF, regle(fromFlat(plat('commentaire', 'eq', ''), DEF)))).toEqual(['« Commentaire » : la valeur à comparer est vide, saisissez le texte attendu.']);
    expect(ruleProblems(DEF, regle({ op: 'eq', field: 'commentaire', value: '   ' }))).toEqual(['« Commentaire » : la valeur à comparer est vide, saisissez le texte attendu.']);
    expect(ruleProblems(DEF, regle(fromFlat(plat('secteur', 'eq', ''), DEF)))).toEqual(['« Secteur » : la valeur à comparer est vide, choisissez un des choix de la liste.']);
    expect(ruleProblems(DEF, regle(fromFlat(plat('montant', 'eq', ''), DEF)))).toEqual(['« Montant estimé » : la valeur à comparer est vide, saisissez un nombre.']);
    expect(ruleProblems(DEF, regle(fromFlat(plat('urgent', 'eq', ''), DEF)))).toEqual(['« Urgent » : la valeur à comparer est vide, choisissez Oui ou Non.']);
    expect(ruleProblems(DEF, regle(fromFlat(plat('lancement', 'eq', ''), DEF)))).toEqual(['« Date de lancement » : choisissez une date.']);
    // Dans une condition composée, et parmi les valeurs d'un « est l’un de ».
    expect(ruleProblems(DEF, regle({ op: 'any', conditions: [{ op: 'eq', field: 'secteur', value: 'nord' }, { op: 'not', condition: { op: 'eq', field: 'commentaire', value: '' } }] }))).toEqual(['« Commentaire » : la valeur à comparer est vide, saisissez le texte attendu.']);
    expect(ruleProblems(DEF, regle({ op: 'in', field: 'secteur', values: ['nord', ''] }))).toEqual(['« Secteur » : la valeur à comparer est vide, choisissez un des choix de la liste.']);
  });
  it('0 et « Non » sont des valeurs : rien n’est dit ; une valeur saisie non plus', () => {
    expect(ruleProblems(DEF, regle(fromFlat(plat('montant', 'eq', '0'), DEF)))).toEqual([]);
    expect(ruleProblems(DEF, regle(fromFlat(plat('urgent', 'eq', 'false'), DEF)))).toEqual([]);
    expect(ruleProblems(DEF, regle(fromFlat(plat('commentaire', 'eq', 'à revoir'), DEF)))).toEqual([]);
    expect(ruleProblems(DEF, regle(fromFlat(plat('secteur', 'eq', 'sud'), DEF)))).toEqual([]);
    expect(ruleProblems(DEF, regle(fromFlat(plat('lancement', 'eq', '2027-03-01'), DEF)))).toEqual([]);
  });
  it('une question lue par la condition et rendue obligatoire ou facultative par la même règle : une remarque, non bloquante', () => {
    const texte = '« Commentaire » est à la fois lue par la condition et visée par cette règle de la méthode : vérifiez que c’est voulu.';
    const oblige = { do: 'require', target: { kind: 'projectField', id: 'commentaire' } };
    expect(ruleNotes(DEF, vise({ op: 'eq', field: 'commentaire', value: 'à revoir' }, oblige))).toEqual([texte]);
    expect(ruleNotes(DEF, vise({ op: 'not', condition: { op: 'filled', field: 'commentaire' } }, { ...oblige, do: 'make_optional' }))).toEqual([texte]);
    // Lue au fond d'une condition composée.
    expect(ruleNotes(DEF, vise({ op: 'all', conditions: [{ op: 'eq', field: 'secteur', value: 'nord' }, { op: 'any', conditions: [{ op: 'eq', field: 'urgent', value: true }, { op: 'filled', field: 'commentaire' }] }] }, oblige))).toEqual([texte]);
    expect(ruleProblems(DEF, vise({ op: 'eq', field: 'commentaire', value: 'à revoir' }, oblige))).toEqual([]);
  });
  it('cas sains : une autre question visée, ou un document visé : aucune remarque', () => {
    expect(ruleNotes(DEF, vise({ op: 'eq', field: 'secteur', value: 'nord' }, { do: 'require', target: { kind: 'projectField', id: 'commentaire' } }))).toEqual([]);
    expect(ruleNotes(DEF, regle({ op: 'eq', field: 'commentaire', value: 'à revoir' }))).toEqual([]);
  });
});
