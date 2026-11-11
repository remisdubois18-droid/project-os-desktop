/**
 * SM-23 — « Essayer ma méthode » par scénarios (§21, parcours E10) : noyau pur. Critères (1) durée, (2) scénarios de la maquette.
 * Les attendus ne sont jamais recalculés ici : on les compare à ce que `obligations.ts` rend (fonction unique des attendus, D-195).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { deliverableStatuses, meetingStatuses, resolveRules } from '../../src/core/domain/obligations';
import { interpretMethod } from '../../src/core/domain/method-reader';
import { phasesMethod, simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import {
  compareScenarios,
  defaultAnswers,
  evaluateScenario,
  newScenario,
  scenarioFirst,
  scenarioMaterial,
  scenarioQuestions,
  setScenarioAnswer,
  setScenarioTitle,
} from '../../src/core/studio/trial';
import { atelier } from '../helpers/sm22-atelier';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// Les deux scénarios de la maquette (E10).
const S1 = { criticite: 'standard', donnees_perso: 'oui', fournisseur: 'non' };
const S2 = { criticite: 'critique', donnees_perso: 'non', fournisseur: 'oui' };

const all = (o: ReturnType<typeof evaluateScenario>) => o.steps.flatMap((s) => [...s.documents, ...s.meetings]);
const find = (o: ReturnType<typeof evaluateScenario>, label: string) => all(o).find((x) => x.label === label);

describe('critère (2) — les scénarios de la maquette donnent les différences attendues', () => {
  const def = atelier();
  const a = evaluateScenario(def, S1);
  const b = evaluateScenario(def, S2);

  it('« Analyse des données personnelles » est obligatoire seulement dans le scénario 1', () => {
    expect(find(a, 'Analyse des données personnelles')?.required).toBe(true);
    expect(find(b, 'Analyse des données personnelles')?.required).toBe(false);
  });
  it('« Réunion de lancement » et « Réunion de bilan » sont obligatoires seulement dans le scénario 2', () => {
    for (const label of ['Réunion de lancement', 'Réunion de bilan']) {
      expect(find(a, label)?.required).toBe(false);
      expect(find(b, label)?.required).toBe(true);
    }
  });
  it('la comparaison ne rend que ces trois écarts, avec la règle de la méthode qui les explique', () => {
    const diff = compareScenarios(a, b);
    expect(diff.map((d) => `${d.kind}:${d.label}:${d.a}>${d.b}`).sort()).toEqual([
      'document:Analyse des données personnelles:required>optional',
      'meeting:Réunion de bilan:optional>required',
      'meeting:Réunion de lancement:optional>required',
    ]);
    expect(diff.find((d) => d.label === 'Analyse des données personnelles')?.because).toEqual(['Données personnelles']);
    expect(diff.find((d) => d.label === 'Réunion de bilan')?.because).toEqual(['Criticité élevée']);
    expect(diff.find((d) => d.label === 'Réunion de lancement')?.because).toEqual(['Lancement si fournisseur']);
    expect(diff.find((d) => d.label === 'Réunion de bilan')?.stepLabel).toBe('Bilan');
  });
  it('deux scénarios identiques : aucun écart', () => {
    expect(compareScenarios(a, evaluateScenario(def, { ...S1 }))).toEqual([]);
  });
  it('la comparaison est symétrique : échanger les scénarios échange les présences', () => {
    const d = compareScenarios(b, a);
    expect(d.find((x) => x.label === 'Réunion de bilan')).toMatchObject({ a: 'required', b: 'optional' });
  });
});

describe('étapes, points, documents, réunions, obligations, blocages', () => {
  const def = atelier();
  const o = evaluateScenario(def, S1);

  it('les étapes de la méthode, dans l’ordre, puis la clôture', () => {
    expect(o.steps.map((s) => s.label)).toEqual(['Demande', 'Étude', 'Réalisation', 'Bilan', 'Clôture du projet']);
    expect(o.steps.at(-1)?.key).toBeNull();
  });
  it('les points de chaque étape : sortie obligatoire, point « pour information », point non appliqué absent', () => {
    const etude = o.steps.find((s) => s.key === 'etude')!;
    expect(etude.points.map((p) => `${p.label}:${p.presence}`)).toEqual(['Validation de l’étude:required', 'Point de suivi:info']);
    // « Revue intermédiaire » n'existe que si une règle l'ajoute : aucune ici.
    expect(etude.points.some((p) => p.label === 'Revue intermédiaire')).toBe(false);
  });
  it('un document ou une réunion dit où il est contrôlé', () => {
    const etude = o.steps.find((s) => s.key === 'etude')!;
    expect(etude.documents.find((d) => d.label === 'Dossier d’étude')?.where).toEqual({ kind: 'exit', label: 'Validation de l’étude' });
    expect(etude.documents.find((d) => d.label === 'Planning')?.where.kind).toBe('exit');
    expect(o.steps.find((s) => s.key === 'demande')!.documents[0]?.where.kind).toBe('reminder');
  });
  it('un blocage par obligation : sortie à valider, document à fournir, réunion à tenir ; un rappel ne bloque jamais', () => {
    const etude = o.steps.find((s) => s.key === 'etude')!;
    expect(etude.blockers).toEqual([
      'Valider « Validation de l’étude ».',
      'Fournir le document « Dossier d’étude ».',
      'Fournir le document « Analyse des données personnelles ».',
    ]);
    // « Fiche de demande » est obligatoire mais n'est contrôlée qu'en rappel (étape sans point) : aucun blocage.
    expect(o.steps.find((s) => s.key === 'demande')!.blockers).toEqual([]);
    const b = evaluateScenario(def, S2);
    expect(b.steps.find((s) => s.key === 'bilan')!.blockers).toEqual([]); // réunion obligatoire en rappel seulement
  });
  it('la clôture du projet est une dernière rubrique : son point de validation est un blocage', () => {
    const fin = o.steps.at(-1)!;
    expect(fin).toMatchObject({ key: null, label: 'Clôture du projet' });
    expect(fin.points).toEqual([{ key: 'fin_projet', label: 'Clôture du projet', kind: 'closure', presence: 'required', addedByRule: false }]);
    expect(fin.blockers).toEqual(['Valider « Clôture du projet ».']);
  });
  it('rien n’est dit bloquant pour un facultatif', () => {
    const joined = o.steps.flatMap((s) => s.blockers).join(' ');
    expect(joined).not.toContain('Planning');
    expect(joined).not.toContain('Fiche de risques');
  });
});

describe('parité avec le noyau des attendus (D-195) : jamais recalculé', () => {
  const def = atelier();
  for (const answers of [S1, S2, { criticite: 'elevee', donnees_perso: 'oui', fournisseur: 'oui' }, {}]) {
    it(`mêmes obligatoires que obligations.ts pour ${JSON.stringify(answers)}`, () => {
      const model = interpretMethod(def);
      const first = model.phases[0]!.key;
      const rules = resolveRules(model, { fieldDefs: def.projectFields, fields: answers, decisions: [], currentPhaseKey: first });
      const docs = deliverableStatuses(model, [], rules).filter((s) => s.obligation.required).map((s) => s.obligation.deliverable.label).sort();
      const meets = meetingStatuses(model, [], rules).filter((s) => s.obligation.required).map((s) => s.obligation.meeting.label).sort();
      const o = evaluateScenario(def, answers);
      expect(o.steps.flatMap((s) => s.documents).filter((d) => d.required).map((d) => d.label).sort()).toEqual(docs);
      expect(o.steps.flatMap((s) => s.meetings).filter((d) => d.required).map((d) => d.label).sort()).toEqual(meets);
    });
  }
  it('un point ajouté par une règle de la méthode apparaît, marqué ; un point retiré disparaît', () => {
    const d: Souple = atelier();
    d.conditionalRules.push({ id: 'regle_revue', label: 'Revue si données personnelles', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_revue' } }] });
    d.conditionalRules.push({ id: 'regle_sans_suivi', label: 'Pas de suivi si critique', when: { op: 'eq', field: 'criticite', value: 'critique' }, then: [{ do: 'exclude', target: { kind: 'point', id: 'pt_suivi' } }] });
    const etude = (answers: Record<string, string>) => evaluateScenario(d as MethodDefinition, answers).steps.find((s) => s.key === 'etude')!;
    expect(etude(S1).points.find((p) => p.label === 'Revue intermédiaire')).toMatchObject({ presence: 'required', addedByRule: true });
    expect(etude(S1).points.some((p) => p.label === 'Point de suivi')).toBe(true);
    expect(etude(S2).points.some((p) => p.label === 'Revue intermédiaire')).toBe(false);
    expect(etude(S2).points.some((p) => p.label === 'Point de suivi')).toBe(false);
    // Le point ajouté devient un blocage.
    expect(etude(S1).blockers).toContain('Valider « Revue intermédiaire ».');
    const diff = compareScenarios(evaluateScenario(d as MethodDefinition, S1), evaluateScenario(d as MethodDefinition, S2));
    expect(diff.filter((x) => x.kind === 'point').map((x) => `${x.label}:${x.a}>${x.b}`).sort()).toEqual(['Point de suivi:optional>absent', 'Revue intermédiaire:required>absent']);
  });
});

describe('contradictions et règles impossibles à évaluer', () => {
  it('« obligatoire » l’emporte, et le texte de obligations.ts est repris', () => {
    const d: Souple = atelier();
    d.conditionalRules.push({ id: 'regle_non', label: 'Facultatif si fournisseur', when: { op: 'eq', field: 'fournisseur', value: 'oui' }, then: [{ do: 'make_optional', target: { kind: 'deliverable', id: 'doc_dp' } }] });
    const o = evaluateScenario(d, { ...S1, fournisseur: 'oui' });
    expect(find(o, 'Analyse des données personnelles')?.required).toBe(true);
    expect(o.contradictions).toHaveLength(1);
    expect(o.contradictions[0]).toMatch(/obligatoire/);
  });
  it('une règle impossible à évaluer est dite, sans effet', () => {
    const d: Souple = atelier();
    d.conditionalRules.push({ id: 'regle_cassee', label: 'Règle cassée', when: { op: 'eq', field: 'question_disparue', value: 'x' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_planning' } }] });
    const o = evaluateScenario(d, S1);
    expect(o.unevaluable).toEqual([{ label: 'Règle cassée', reason: expect.stringContaining('question_disparue') }]);
    expect(find(o, 'Planning')?.required).toBe(false);
  });
});

describe('questions et réponses d’un scénario', () => {
  const def = atelier();
  it('les questions sont celles de la fiche du projet', () => {
    expect(scenarioQuestions(def).map((q) => q.key)).toEqual(expect.arrayContaining(['criticite', 'donnees_perso', 'fournisseur']));
  });
  it('réponses de départ : ce que reçoit un vrai projet (aucune valeur par défaut : non renseigné, jamais le premier choix ni « Non »)', () => {
    expect(defaultAnswers(def)).toEqual({});
    const d: any = structuredClone(def);
    d.projectFields.push({ key: 'accord', label: 'Accord', type: 'boolean' });
    d.projectFields.find((f: any) => f.key === 'fournisseur').defaultValue = 'non';
    expect(defaultAnswers(d as MethodDefinition)).toEqual({ fournisseur: 'non' });
  });
  it('changer une réponse rend un scénario neuf, l’ancien est intact', () => {
    const s = newScenario(def, 's1', 'Scénario 1');
    const t = setScenarioAnswer(s, 'criticite', 'critique');
    expect(t).not.toBe(s);
    expect(t.answers.criticite).toBe('critique');
    expect(s.answers.criticite).toBeUndefined();
    expect(newScenario(def, 's2', 'Scénario 2', t).answers).toEqual(t.answers);
  });
  it('une réponse effacée retire la clé (jamais null), comme le moteur', () => {
    const t = setScenarioAnswer(setScenarioAnswer(newScenario(def, 's1', 'S'), 'criticite', 'critique'), 'criticite', '');
    expect('criticite' in t.answers).toBe(false);
    expect('criticite' in setScenarioAnswer(t, 'criticite', null).answers).toBe(false);
  });
  it('le titre du projet est vide au départ, se change sans toucher l’original et suit un scénario copié', () => {
    const s = newScenario(def, 's1', 'S');
    expect(s.title).toBe('');
    const t = setScenarioTitle(s, 'Projet Alpha');
    expect(s.title).toBe('');
    expect(newScenario(def, 's2', 'S2', t).title).toBe('Projet Alpha');
  });
  it('un élément obligatoire rattaché à un point qui ne s’applique pas à ce scénario se contrôle à la sortie de l’étape (intégration g39, ARB-I-08)', () => {
    const d: any = atelier('user.nc');
    d.deliverables.push({ id: 'doc_revue', label: 'Compte rendu de revue', phase: 'etude', point: 'pt_revue', typeKey: 'livrable', obligation: 'required' });
    const etude = (a: Record<string, string>) => evaluateScenario(d as MethodDefinition, a).steps.find((x) => x.key === 'etude')!;
    expect(etude(S1).points.some((p) => p.key === 'pt_revue')).toBe(false);
    const doc = etude(S1).documents.find((x) => x.label === 'Compte rendu de revue')!;
    expect(doc.where.kind).toBe('exit');
    expect(etude(S1).blockers.some((b) => b.includes('Compte rendu de revue'))).toBe(true);
  });
  it('un titre lu par une règle se juge : jamais « impossible »', () => {
    const d: any = atelier('user.titre');
    d.conditionalRules.push({ id: 'r_t', label: 'Titre Alpha', when: { op: 'eq', field: 'title', value: 'Projet Alpha' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] });
    const risques = (o: ReturnType<typeof evaluateScenario>) => o.steps.flatMap((x) => x.documents).find((x) => x.id === 'doc_risques')!.required;
    expect(evaluateScenario(d, S1).unevaluable).toEqual([]);
    expect(risques(evaluateScenario(d, S1))).toBe(false);
    expect(risques(evaluateScenario(d, S1, 'Projet Alpha'))).toBe(true);
  });
});

describe('pureté : l’essai n’écrit rien et ne touche pas la définition', () => {
  it('la définition (gelée en profondeur) est lue sans erreur ni changement', () => {
    const freeze = (x: unknown): void => {
      if (x && typeof x === 'object' && !Object.isFrozen(x)) {
        Object.freeze(x);
        Object.values(x).forEach(freeze);
      }
    };
    const def = atelier();
    const before = JSON.stringify(def);
    freeze(def);
    expect(() => compareScenarios(evaluateScenario(def, S1), evaluateScenario(def, S2))).not.toThrow();
    expect(JSON.stringify(def)).toBe(before);
    expect(evaluateScenario(def, S1).steps.length).toBeGreaterThan(0);
  });
});

describe('méthodes sans objet neuf : comportement conservé', () => {
  it('une méthode du format 1 sans étape : aucun scénario à montrer', () => {
    expect(scenarioMaterial(simpleMethod_1_6_0)).toBe(false);
    expect(evaluateScenario(simpleMethod_1_6_0, {}).steps).toEqual([]);
  });
  it('l’Atelier a de quoi montrer, et les scénarios s’ouvrent d’abord', () => {
    expect(scenarioMaterial(atelier())).toBe(true);
    expect(scenarioFirst(atelier())).toBe(true);
  });
  it('une méthode à étapes du format 1 a l’onglet des scénarios, mais l’essai des cartes s’ouvre d’abord', () => {
    expect(scenarioMaterial(phasesMethod)).toBe(true);
    expect(scenarioFirst(phasesMethod)).toBe(false);
    expect(scenarioFirst(simpleMethod_1_6_0)).toBe(false);
  });
});

describe('critère (1) — durée', () => {
  /** 100 règles de la méthode, 40 documents, 20 réunions, 8 étapes (largement au-dessus du jeu §33). */
  function gros(): MethodDefinition {
    const d: Souple = atelier('user.gros_sm23');
    for (let i = 0; i < 4; i++) d.phases.splice(2, 0, { key: `p${i}`, label: `Étape ${i}`, points: [{ id: `pt${i}`, label: `Point ${i}`, level: 'required', derogable: true, checks: [] }] });
    for (let i = 0; i < 40; i++) d.deliverables.push({ id: `d${i}`, label: `Document ${i}`, phase: `p${i % 4}`, point: `pt${i % 4}`, typeKey: 'livrable', obligation: 'optional' });
    for (let i = 0; i < 20; i++) d.expectedMeetings.push({ id: `m${i}`, label: `Réunion ${i}`, phase: `p${i % 4}`, obligation: 'optional' });
    for (let i = 0; i < 97; i++) {
      const kind = i % 2 === 0 ? 'deliverable' : 'meeting';
      d.conditionalRules.push({ id: `r${i}`, label: `Règle ${i}`, when: { op: 'at_least', field: 'criticite', value: i % 3 === 0 ? 'elevee' : 'critique' }, then: [{ do: 'require', target: { kind, id: kind === 'deliverable' ? `d${i % 40}` : `m${i % 20}` } }] });
    }
    return d;
  }
  it('changer une réponse puis tout recalculer, comparaison comprise : bien en dessous de 300 ms', () => {
    const d = gros();
    expect((d.conditionalRules ?? []).length).toBeGreaterThanOrEqual(100);
    const other = evaluateScenario(d, S1);
    const t0 = performance.now();
    const o = evaluateScenario(d, { ...S2, criticite: 'critique' });
    const diff = compareScenarios(other, o);
    const ms = performance.now() - t0;
    expect(diff.length).toBeGreaterThan(0);
    expect(ms).toBeLessThan(100);
  });
});
