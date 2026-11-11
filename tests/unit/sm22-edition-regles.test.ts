/**
 * SM-22 — édition des règles de la méthode : fonctions pures de `studio/rule-editing.ts` et `studio/rule-templates.ts` (critères (1),
 * (3), (6), (8) ; ARB-I-07, ARB-I-23, §3.6 : « règle de la méthode », jamais « règle » seul). Aucun écran.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { ConditionalRuleSchema } from '../../src/core/contracts/method-v2';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { addRule, duplicateRule, fieldRemovalRefusal, fromFlat, newFlatCondition, pointDetachments, toFlat, pointRemovalRefusal, possibleContradictions, removeRule, ruleProblems, ruleReadingField, rulesOf, ruleSentence, targetChoices, updateRule } from '../../src/core/studio/rule-editing';
import { RULE_TEMPLATES, ruleFromTemplate } from '../../src/core/studio/rule-templates';
import { atelier } from '../helpers/sm22-atelier';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const DEF = atelier();
const ok = <T extends object>(r: T | { refused: string }): T => {
  expect(r, JSON.stringify(r)).not.toHaveProperty('refused');
  return r as T;
};
const refus = (r: unknown): string => {
  expect(r).toHaveProperty('refused');
  return (r as { refused: string }).refused;
};
/** « règle » seul est interdit à l’écran ; « règle de la méthode » est le mot (§3.6). */
const regleSeule = (t: string) => /(?<![A-Za-zé])[rR]ègles?(?! de la méthode)(?![a-zé])/.test(t.replace(/Règles automatiques/g, ''));
const regle = (def: MethodDefinition, id: string) => rulesOf(def).find((r) => r.id === id)!;

describe('SM-22 (1) — une règle se lit en phrase, sans syntaxe', () => {
  it('les 3 règles de l’Atelier : « Si … alors … » avec les mots de la méthode, aucune clé', () => {
    const dp = ruleSentence(DEF, regle(DEF, 'regle_dp'));
    expect(dp.when).toBe('« Le projet contient des données personnelles » est « Oui »');
    expect(dp.then).toEqual(['« Analyse des données personnelles » devient obligatoire']);
    expect(dp.inClear).toBe('Si « Le projet contient des données personnelles » est « Oui », alors « Analyse des données personnelles » devient obligatoire.');
    const crit = ruleSentence(DEF, regle(DEF, 'regle_crit'));
    expect(crit.when).toBe('« Criticité du projet » est au moins « Élevée »');
    expect(crit.then).toEqual(['« Réunion de bilan » devient obligatoire']);
    expect(ruleSentence(DEF, regle(DEF, 'regle_fourn')).then).toEqual(['« Réunion de lancement » devient obligatoire']);
    for (const r of rulesOf(DEF)) {
      const s = ruleSentence(DEF, r);
      for (const t of [s.when, ...s.then, s.inClear]) for (const clef of ['donnees_perso', 'at_least', 'regle_', 'doc_', 'reu_', '"op"', 'require', '(s)']) expect(t, clef).not.toContain(clef);
    }
  });
  it('ET / OU : « et » / « ou » entre les conditions ; une décision de point : accordé, refusé, passé par exception, pas encore décidé', () => {
    const d = ok(updateRule(DEF, 'regle_dp', { when: { op: 'all', conditions: [{ op: 'eq', field: 'fournisseur', value: 'oui' }, { op: 'any', conditions: [{ op: 'point', point: 'sortie_etude', is: 'refused' }, { op: 'point', point: 'sortie_real', is: 'undecided' }] }] } })).def;
    expect(ruleSentence(d, regle(d, 'regle_dp')).when).toBe('« Fournisseur externe » est « Oui » et (« Validation de l’étude » est refusé ou « Recette prononcée » n’est pas encore décidé)');
    const a = ok(updateRule(DEF, 'regle_dp', { when: { op: 'point', point: 'sortie_etude', is: 'approved' } })).def;
    expect(ruleSentence(a, regle(a, 'regle_dp')).when).toBe('« Validation de l’étude » est accordé');
    const e = ok(updateRule(DEF, 'regle_dp', { when: { op: 'point', point: 'sortie_etude', is: 'derogated' } })).def;
    expect(ruleSentence(e, regle(e, 'regle_dp')).when).toBe('« Validation de l’étude » est passé par exception');
  });
  it('les quatre effets en toutes lettres ; un point : « est ajouté » ou « est retiré »', () => {
    const d = ok(updateRule(DEF, 'regle_dp', { then: [{ do: 'make_optional', target: { kind: 'deliverable', id: 'doc_dp' } }, { do: 'include', target: { kind: 'meeting', id: 'reu_bilan' } }, { do: 'exclude', target: { kind: 'point', id: 'pt_suivi' } }] })).def;
    expect(ruleSentence(d, regle(d, 'regle_dp')).then).toEqual(['« Analyse des données personnelles » devient facultatif', '« Réunion de bilan » est ajouté', '« Point de suivi » est retiré']);
  });
});

describe('SM-22 (3) — un point lu par une condition ne peut pas être visé (ARB-I-07)', () => {
  const lit = ok(updateRule(DEF, 'regle_dp', { when: { op: 'point', point: 'pt_revue', is: 'refused' } })).def;
  it('viser un point lu : refusé, avec la phrase de l’écran', () => {
    const r = refus(updateRule(lit, 'regle_crit', { then: [{ do: 'exclude', target: { kind: 'point', id: 'pt_revue' } }] }));
    expect(r).toBe('Ce point est déjà lu par une règle de la méthode : il ne peut pas être ajouté ou retiré par une autre.');
    expect(regleSeule(r)).toBe(false);
  });
  it('lire un point déjà visé : refusé, même phrase côté lecture', () => {
    const vise = ok(updateRule(DEF, 'regle_crit', { then: [{ do: 'include', target: { kind: 'point', id: 'pt_revue' } }] })).def;
    expect(refus(updateRule(vise, 'regle_dp', { when: { op: 'point', point: 'pt_revue', is: 'refused' } }))).toMatch(/déjà visé par une règle de la méthode/);
  });
  it('une règle ne peut pas lire et viser le même point', () => {
    const r = refus(updateRule(DEF, 'regle_dp', { when: { op: 'point', point: 'pt_revue', is: 'refused' }, then: [{ do: 'exclude', target: { kind: 'point', id: 'pt_revue' } }] }));
    expect(r).toMatch(/règle de la méthode/);
  });
  it('un point non lu se vise par « est ajouté » ou « est retiré » ; jamais par « devient obligatoire »', () => {
    expect(ok(updateRule(DEF, 'regle_dp', { then: [{ do: 'include', target: { kind: 'point', id: 'pt_revue' } }] })).def).toBeDefined();
    const oblig = refus(updateRule(DEF, 'regle_dp', { then: [{ do: 'require', target: { kind: 'point', id: 'pt_revue' } }] as Souple }));
    expect(oblig).toMatch(/point/i);
    expect(regleSeule(oblig)).toBe(false);
  });
  it('une sortie d’étape et la clôture ne se visent pas : seul un point d’étape s’ajoute ou se retire', () => {
    expect(refus(updateRule(DEF, 'regle_dp', { then: [{ do: 'include', target: { kind: 'point', id: 'sortie_etude' } }] }))).toMatch(/pas une sortie d’étape ni la clôture/);
    expect(refus(updateRule(DEF, 'regle_dp', { then: [{ do: 'exclude', target: { kind: 'point', id: 'fin_projet' } }] }))).toMatch(/pas une sortie d’étape ni la clôture/);
    expect(refus(updateRule(DEF, 'regle_dp', { then: [{ do: 'exclude', target: { kind: 'point', id: 'pt_inconnu' } }] }))).toBe('Ce point n’existe plus.');
  });
  it('la liste des cibles : un point lu est marqué, un point offre « est ajouté » et « est retiré » seulement', () => {
    const points = targetChoices(lit).filter((c) => c.kind === 'point');
    expect(points.find((c) => c.id === 'pt_revue')).toMatchObject({ label: 'Revue intermédiaire', readByCondition: true });
    expect(points.map((c) => c.id)).toEqual(['pt_revue', 'pt_suivi']); // les sorties d’étape et la clôture ne se visent pas
    expect(points.find((c) => c.id === 'pt_suivi')).toMatchObject({ readByCondition: false, effects: ['include', 'exclude'] });
    expect(targetChoices(lit).find((c) => c.id === 'doc_dp')!.effects).toEqual(['require', 'make_optional', 'include', 'exclude']);
  });
});

describe('SM-22 — ajouter, dupliquer, retirer', () => {
  it('ajouter : identifiant neuf, jamais tiré du nom ; nom vide ou déjà pris refusé', () => {
    const { def, ruleId } = ok(addRule(DEF, 'Budget élevé'));
    expect(ruleId).toMatch(/^regle_/);
    expect(ruleId).not.toContain('budget');
    expect(def.conditionalRules).toHaveLength(4);
    expect(refus(addRule(DEF, '  '))).toMatch(/Donnez un nom/);
    expect(refus(addRule(DEF, 'données personnelles'))).toMatch(/existe déjà/);
    for (const m of [refus(addRule(DEF, '')), refus(addRule(DEF, 'Données personnelles'))]) expect(regleSeule(m), m).toBe(false);
  });
  it('« Dupliquer » (ARB-I-23) : même condition, mêmes effets, identifiant et nom neufs ; l’originale ne change pas', () => {
    const { def, ruleId } = ok(duplicateRule(DEF, 'regle_crit'));
    const copie = regle(def, ruleId);
    expect(copie.id).not.toBe('regle_crit');
    expect(copie.label).toBe('Criticité élevée (copie)');
    expect(copie.when).toEqual(regle(DEF, 'regle_crit').when);
    expect(copie.then).toEqual(regle(DEF, 'regle_crit').then);
    expect(copie.when).not.toBe(regle(def, 'regle_crit').when);
    expect(regle(def, 'regle_crit')).toEqual(regle(DEF, 'regle_crit'));
    const encore = ok(duplicateRule(def, 'regle_crit'));
    expect(regle(encore.def, encore.ruleId).label).toBe('Criticité élevée (copie 2)');
    expect(ConditionalRuleSchema.safeParse(copie).success).toBe(true);
  });
  it('retirer une règle de la méthode', () => {
    expect(rulesOf(removeRule(DEF, 'regle_dp')).map((r) => r.id)).toEqual(['regle_crit', 'regle_fourn']);
  });
});

describe('SM-22 (8) — retirer une question lue par une règle de la méthode : refusé à l’écran (§40)', () => {
  it('la règle qui lit la question est trouvée, dans une condition imbriquée aussi', () => {
    expect(ruleReadingField(DEF, 'donnees_perso')?.id).toBe('regle_dp');
    const imbrique = ok(updateRule(DEF, 'regle_crit', { when: { op: 'all', conditions: [{ op: 'not', condition: { op: 'eq', field: 'fournisseur', value: 'non' } }, { op: 'at_least', field: 'criticite', value: 'elevee' }] } })).def;
    expect(ruleReadingField(imbrique, 'fournisseur')?.id).toBe('regle_crit');
    expect(ruleReadingField(DEF, 'budget')).toBeUndefined();
  });
  it('le refus nomme la règle de la méthode et dit quoi faire', () => {
    const r = fieldRemovalRefusal(DEF, 'donnees_perso')!;
    expect(r.refused).toBe('Cette question est lue par la règle de la méthode « Données personnelles » : modifiez-la d’abord.');
    expect(fieldRemovalRefusal(DEF, 'budget')).toBeNull();
  });
  it('retirer un point cité (lu ou visé) : refusé, avec le nom de la règle de la méthode ; ce qui serait détaché est dit', () => {
    const vise = ok(updateRule(DEF, 'regle_crit', { then: [{ do: 'exclude', target: { kind: 'point', id: 'pt_suivi' } }] })).def;
    const r = pointRemovalRefusal(vise, 'pt_suivi')!;
    expect(r.refused).toContain('« Criticité élevée »');
    expect(r.refused).toMatch(/règle de la méthode/);
    expect(regleSeule(r.refused)).toBe(false);
    expect(pointRemovalRefusal(DEF, 'pt_suivi')).toBeNull();
  });
});

describe('SM-22 (7) — une règle de la méthode impossible à évaluer est signalée dans l’éditeur', () => {
  it('question disparue, option absente, point inexistant, aucun effet', () => {
    const cassee = (when: Souple, then: Souple[] = [{ do: 'require', target: { kind: 'deliverable', id: 'doc_dp' } }]) => ({ id: 'regle_x', label: 'X', when, then }) as Souple;
    expect(ruleProblems(DEF, cassee({ op: 'eq', field: 'disparue', value: 1 }))).toEqual(['La question « disparue » n’existe plus dans la méthode.']);
    expect(ruleProblems(DEF, cassee({ op: 'at_least', field: 'criticite', value: 'extreme' }))).toEqual(['« Criticité du projet » n’a pas de choix « extreme ».']);
    expect(ruleProblems(DEF, cassee({ op: 'point', point: 'pt_fantome', is: 'approved' }))).toEqual(['Le point lu par cette règle de la méthode n’existe plus.']);
    expect(ruleProblems(DEF, cassee({ op: 'eq', field: 'fournisseur', value: 'oui' }, []))).toEqual(['Cette règle de la méthode n’a aucun effet.']);
    expect(ruleProblems(DEF, regle(DEF, 'regle_dp'))).toEqual([]);
  });
});

describe('SM-22 — modèles de règles génériques (§19)', () => {
  it('six modèles : criticité, type, budget, fournisseur, données personnelles, décision d’un point', () => {
    expect(RULE_TEMPLATES.map((t) => t.key)).toEqual(['criticite', 'type', 'budget', 'fournisseur', 'donnees_personnelles', 'point']);
    for (const t of RULE_TEMPLATES) {
      expect(t.label.length).toBeGreaterThan(0);
      expect(regleSeule(t.label + ' ' + t.help), t.label).toBe(false);
    }
  });
  it('criticité : « au moins » le deuxième niveau de la question ; fournisseur et données personnelles : « est Oui » ; point : « est refusé »', () => {
    const c = ruleFromTemplate(DEF, 'criticite', 'regle_t1')!;
    expect(c.when).toEqual({ op: 'at_least', field: 'criticite', value: 'elevee' });
    expect(ruleFromTemplate(DEF, 'fournisseur', 'regle_t2')!.when).toEqual({ op: 'eq', field: 'fournisseur', value: 'oui' });
    expect(ruleFromTemplate(DEF, 'donnees_personnelles', 'regle_t3')!.when).toEqual({ op: 'eq', field: 'donnees_perso', value: 'oui' });
    expect((ruleFromTemplate(DEF, 'point', 'regle_t4')!.when as Souple).is).toBe('refused');
  });
  it('chaque modèle donne une règle valide pour le contrat, avec un nom en toutes lettres et sans effet à choisir encore', () => {
    for (const t of RULE_TEMPLATES) {
      const r = ruleFromTemplate(DEF, t.key, 'regle_t');
      if (r === null) continue;
      expect(ConditionalRuleSchema.safeParse(r).success, t.key).toBe(true);
      expect(r.then).toEqual([]);
      expect(r.label).toBeTruthy();
    }
  });
  it('aucune question du genre : le modèle ne devine pas, il rend null ; une méthode sans point ne propose pas le modèle de point', () => {
    const vide = { ...structuredClone(DEF), projectFields: [], phases: DEF.phases.map((p) => ({ ...p, exit: undefined, points: undefined })), closure: undefined } as MethodDefinition;
    expect(ruleFromTemplate(vide, 'point', 'regle_t')).toBeNull();
    expect(ruleFromTemplate(vide, 'budget', 'regle_t')).toBeNull();
  });
});

describe('SM-22 (ARB-I-25) — deux règles de la méthode contraires : « obligatoire » l’emporte, et l’éditeur le dit', () => {
  it('obligatoire contre facultatif sur le même document : une phrase qui nomme les deux règles et le document', () => {
    const contraire = ok(addRule(DEF, 'Allègement'));
    const def = ok(updateRule(contraire.def, contraire.ruleId, { when: { op: 'eq', field: 'fournisseur', value: 'oui' }, then: [{ do: 'make_optional', target: { kind: 'deliverable', id: 'doc_dp' } }] })).def;
    const c = possibleContradictions(def);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ targetId: 'doc_dp' });
    expect(c[0]!.text).toBe('Les règles de la méthode « Données personnelles » et « Allègement » se contredisent pour « Analyse des données personnelles » : « obligatoire » l’emporte.');
    expect(regleSeule(c[0]!.text)).toBe(false);
  });
  it('aucune contradiction dans l’Atelier ; ajouté contre retiré se dit aussi', () => {
    expect(possibleContradictions(DEF)).toEqual([]);
    const a = ok(addRule(DEF, 'Ajout'));
    const b = ok(addRule(a.def, 'Retrait'));
    const d1 = ok(updateRule(b.def, a.ruleId, { then: [{ do: 'include', target: { kind: 'meeting', id: 'reu_bilan' } }] })).def;
    const d2 = ok(updateRule(d1, b.ruleId, { then: [{ do: 'exclude', target: { kind: 'meeting', id: 'reu_bilan' } }] })).def;
    expect(possibleContradictions(d2)[0]!.text).toContain('« Réunion de bilan »');
  });
});

describe('SM-22 (8) — bloquant à la vérification : retirer une question lue par une règle de la méthode (§40)', () => {
  it('l’Atelier est valide ; la même méthode sans la question lue est refusée, la règle de la méthode est nommée', () => {
    expect(validateMethodDefinition(DEF).ok).toBe(true);
    const sans: Souple = structuredClone(DEF);
    sans.projectFields = sans.projectFields.filter((f: Souple) => f.key !== 'donnees_perso');
    const v = validateMethodDefinition(sans);
    expect(v.ok).toBe(false);
    // SM-24 (D1 de SM-22) : la phrase s'allonge de « Cette question est lue par la règle de la méthode « ‹nom› » : modifiez-la d’abord. » ; l'ancienne phrase en est le début.
    expect(v.issues.map((i) => i.message)).toContain(
      'La règle de la méthode « Données personnelles » lit une question absente de la fiche du projet. Cette question est lue par la règle de la méthode « Données personnelles » : modifiez-la d’abord.',
    );
  });
  it('lue dans une condition imbriquée, un « au moins » aussi', () => {
    const sans: Souple = structuredClone(DEF);
    sans.projectFields = sans.projectFields.filter((f: Souple) => f.key !== 'criticite');
    expect(validateMethodDefinition(sans).issues.map((i) => i.message).join(' ')).toContain('« Criticité élevée » lit une question absente');
  });
});

describe('SM-22 — la condition à plat (sans syntaxe) et ses limites', () => {
  it('une condition, ET, OU : aller et retour sans perte', () => {
    for (const when of [regle(DEF, 'regle_dp').when, regle(DEF, 'regle_crit').when, { op: 'any', conditions: [{ op: 'eq', field: 'fournisseur', value: 'oui' }, { op: 'point', point: 'sortie_etude', is: 'refused' }] }] as Souple[]) {
      const flat = toFlat(when)!;
      expect(flat).not.toBeNull();
      expect(fromFlat(flat)).toEqual(when);
    }
    expect(toFlat(regle(DEF, 'regle_dp').when)!.combinator).toBe('all');
    expect(toFlat({ op: 'any', conditions: [{ op: 'filled', field: 'fournisseur' }] } as Souple)).toBeNull(); // valeur libre : condition avancée, lisible, non modifiable ici
    expect(toFlat({ op: 'not', condition: { op: 'eq', field: 'fournisseur', value: 'oui' } } as Souple)).toBeNull();
  });
  it('« Ajouter une condition » : la première question à liste égale à son premier choix', () => {
    expect(newFlatCondition(DEF)).toEqual({ kind: 'answer', field: 'criticite', op: 'eq', value: 'standard' });
  });
  it('ce que le retrait d’un point détache : ses documents et ses réunions, nommés', () => {
    const def: Souple = structuredClone(DEF);
    def.expectedMeetings[0].point = 'pt_suivi';
    def.deliverables[0].point = 'pt_suivi';
    expect(pointDetachments(def, 'pt_suivi')).toEqual({ deliverables: ['Fiche de demande'], meetings: ['Réunion de lancement'] });
    expect(pointDetachments(DEF, 'pt_suivi')).toEqual({ deliverables: [], meetings: [] });
  });
});
