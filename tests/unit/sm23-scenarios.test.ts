/**
 * SM-23 — « Essayer ma méthode » par scénarios (§21, parcours E10) : noyau pur. Critères (1) durée, (2) scénarios de la maquette.
 * Les attendus ne sont jamais recalculés ici : on les compare à ce que `obligations.ts` rend (fonction unique des attendus, D-195).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { deliverableStatuses, meetingStatuses, resolveRules } from '../../src/core/domain/obligations';
import { interpretMethod } from '../../src/core/domain/method-reader';
import { phasesMethod, simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { etapes_2_2_0 } from '../../src/core/methods/library/etapes-2.2.0';
import {
  compareScenarios,
  defaultAnswers,
  evaluateScenario,
  newScenario,
  scenarioIndicators,
  scenarioFirst,
  scenarioMaterial,
  scenarioQuestions,
  setScenarioAnswer,
  setScenarioTitle,
} from '../../src/core/studio/trial';
import { atelier } from '../helpers/sm22-atelier';

type Souple = any;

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
    // Tranche l3-2 (L3.5-b) : chaque point porte aussi le rôle qui décide (`null` : la méthode n'en précise aucun).
    expect(fin.points).toEqual([{ key: 'fin_projet', label: 'Clôture du projet', kind: 'closure', presence: 'required', addedByRule: false, decider: null }]);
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

describe('tranche l3-2 (L3.5-b) — le rôle qui décide de chaque point, lu dans la méthode', () => {
  const avecRoles = (): Souple => {
    const d: Souple = atelier('user.roles_l32');
    d.projectRoles = [
      { key: 'sponsor', label: 'Commanditaire' },
      { key: 'referent', label: 'Référent technique' },
    ];
    d.phases.find((p: Souple) => p.key === 'etude').exit.deciderRole = 'sponsor';
    d.phases.find((p: Souple) => p.key === 'etude').points.find((p: Souple) => p.id === 'pt_suivi').deciderRole = 'referent';
    d.closure.deciderRole = 'sponsor';
    return d;
  };
  it('sortie d’étape, point d’étape et clôture : le libellé du rôle de projet', () => {
    const o = evaluateScenario(avecRoles(), S1);
    const pts = o.steps.flatMap((s) => s.points);
    expect(pts.find((p) => p.key === 'sortie_etude')?.decider).toEqual({ roleKey: 'sponsor', label: 'Commanditaire' });
    expect(pts.find((p) => p.key === 'pt_suivi')?.decider).toEqual({ roleKey: 'referent', label: 'Référent technique' });
    expect(pts.find((p) => p.key === 'fin_projet')?.decider).toEqual({ roleKey: 'sponsor', label: 'Commanditaire' });
    // Aucun rôle sur la sortie de la réalisation : rien n'est inventé.
    expect(pts.find((p) => p.key === 'sortie_real')?.decider).toBeNull();
  });
  it('un rôle cité mais absent de la liste des rôles : la clé est gardée, le libellé est nul (l’écran le dit sans montrer la clé)', () => {
    const d = avecRoles();
    d.projectRoles = [];
    const pts = evaluateScenario(d, S1).steps.flatMap((s) => s.points);
    expect(pts.find((p) => p.key === 'sortie_etude')?.decider).toEqual({ roleKey: 'sponsor', label: null });
  });
  it('un point présent d’un seul côté porte son décideur dans l’écart ; un document n’en a pas', () => {
    const d = avecRoles();
    d.phases.find((p: Souple) => p.key === 'etude').points.find((p: Souple) => p.id === 'pt_revue').deciderRole = 'referent';
    d.conditionalRules.push({ id: 'regle_revue', label: 'Revue si données personnelles', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_revue' } }] });
    const diff = compareScenarios(evaluateScenario(d, S1), evaluateScenario(d, S2));
    expect(diff.find((x) => x.key === 'pt_revue')?.decider).toEqual({ roleKey: 'referent', label: 'Référent technique' });
    expect(diff.find((x) => x.kind === 'document')?.decider).toBeUndefined();
  });
  it('méthode sans rôle de projet : aucun décideur, comportement d’avant pour tout le reste', () => {
    const o = evaluateScenario(atelier(), S1);
    expect(o.steps.flatMap((s) => s.points).every((p) => p.decider === null)).toBe(true);
  });
});

describe('tranche l3-2 (L3.5-c) — indicateurs calculables : la règle du portefeuille, jamais recopiée', () => {
  it('méthode sans échéance : « En retard » non applicable avec la raison du portefeuille ; l’encart composé porte la même raison (l’écran dit qu’il restera vide ou à 0, relecture R2)', () => {
    const d: Souple = atelier('user.sans_echeance_l32');
    for (const t of d.objectTypes) if (t.roles) delete t.roles.due;
    d.dashboard = { cards: [{ kind: 'builtin', key: 'retards' }, { kind: 'builtin', key: 'activite' }] };
    const ind = scenarioIndicators(d as MethodDefinition, S1);
    expect(ind.indicators.find((i) => i.key === 'overdue')).toEqual({ key: 'overdue', calculable: false, reason: 'Sans objet : la méthode ne donne pas d’échéance à ses éléments.' });
    expect(ind.composedByMethod).toBe(true);
    expect(ind.dashboard).toEqual([
      { label: 'En retard', indicator: 'overdue', calculable: false, reason: 'Sans objet : la méthode ne donne pas d’échéance à ses éléments.' },
      { label: 'Dernières modifications', indicator: null, calculable: true, reason: null },
    ]);
  });
  it('méthode sans étape : « Étape en cours » non applicable', () => {
    const ind = scenarioIndicators(simpleMethod_1_6_0, {});
    expect(ind.indicators.find((i) => i.key === 'phase')).toMatchObject({ calculable: false, reason: 'Sans objet : la méthode n’a pas d’étapes.' });
  });
  it('un projet neuf n’a aucune donnée : sans sorte « document », l’encart « Documents à examiner » n’est pas proposé', () => {
    const d: Souple = atelier('user.sans_document_l32');
    d.objectTypes = d.objectTypes.filter((t: Souple) => !t.traits.includes('document'));
    expect(scenarioIndicators(d as MethodDefinition, S1).dashboard.map((c) => c.label)).not.toContain('Documents à examiner');
    expect(scenarioIndicators(atelier(), S1).dashboard.map((c) => c.label)).toContain('Documents à examiner');
  });
  // Relecture R1 : la table d'affichage encart → indicateur (`CARD_INDICATOR`) est épinglée entrée par entrée, et chaque entrée
  // l'est aussi par un cas où son indicateur est « non applicable » (une entrée retirée ou mal associée rougit l'essai).
  const tous: Souple = [
    { kind: 'builtin', key: 'avancement' },
    { kind: 'builtin', key: 'retards' },
    { kind: 'builtin', key: 'a-venir' },
    { kind: 'builtin', key: 'blocages' },
    { kind: 'builtin', key: 'decisions' },
    { kind: 'builtin', key: 'prochain-jalon' },
    { kind: 'module', key: 'risks' },
    { kind: 'module', key: 'finance' },
    { kind: 'builtin', key: 'activite' },
  ];
  it('chaque encart qui a un pendant au portefeuille est associé au bon indicateur ; méthode qui les permet tous : tout est calculable', () => {
    const d: Souple = structuredClone(etapes_2_2_0);
    d.dashboard = { cards: tous };
    const ind = scenarioIndicators(d as MethodDefinition, {});
    expect(ind.dashboard.map((c) => [c.label, c.indicator, c.calculable])).toEqual([
      ['Avancement', 'progress', true],
      ['En retard', 'overdue', true],
      ['À venir', 'overdue', true],
      ['Blocages', 'blocked', true],
      ['Décisions attendues', 'pendingDecisions', true],
      ['Prochain jalon', 'nextMilestone', true],
      ['Risques principaux', 'risks', true],
      ['Budget', 'budget', true],
      ['Dernières modifications', null, true],
    ]);
  });
  it('méthode sans type de décision mais avec un état « bloqué » : « Blocages » calculable, « Décisions attendues » non applicable', () => {
    const d: Souple = atelier('user.sans_decision_l32');
    d.objectTypes = d.objectTypes.filter((t: Souple) => !t.traits.includes('decision'));
    d.dashboard = { cards: [{ kind: 'builtin', key: 'blocages' }, { kind: 'builtin', key: 'decisions' }] };
    expect(scenarioIndicators(d as MethodDefinition, S1).dashboard).toEqual([
      { label: 'Blocages', indicator: 'blocked', calculable: true, reason: null },
      { label: 'Décisions attendues', indicator: 'pendingDecisions', calculable: false, reason: 'Sans objet : la méthode n’a pas de type de décision.' },
    ]);
  });
  it('méthode sans étape ni type jalon : « Prochain jalon » non applicable (et l’encart le dit)', () => {
    const d: Souple = structuredClone(simpleMethod_1_6_0);
    d.key = 'user.sans_jalon_l32';
    d.objectTypes = d.objectTypes.filter((t: Souple) => !t.traits.includes('milestone'));
    d.dashboard = { cards: [{ kind: 'builtin', key: 'prochain-jalon' }, { kind: 'builtin', key: 'avancement' }] };
    const ind = scenarioIndicators(d as MethodDefinition, {});
    expect(d.phases).toEqual([]);
    expect(ind.dashboard).toEqual([
      { label: 'Prochain jalon', indicator: 'nextMilestone', calculable: false, reason: 'Sans objet : la méthode n’a pas de jalons.' },
      { label: 'Avancement', indicator: 'progress', calculable: true, reason: null },
    ]);
  });
  it('encart « Risques » composé alors que la configuration des risques est invalide : non applicable, raison du portefeuille', () => {
    const d: Souple = atelier('user.risques_invalides_l32');
    d.modules = { ...(d.modules ?? {}), risks: { types: 'invalide' } };
    // Méthode sans budget (les méthodes fournies en portent un depuis D-393) : l'encart « Budget » reste non applicable.
    delete (d.modules as Record<string, unknown>).finance;
    d.dashboard = { cards: [{ kind: 'module', key: 'risks' }, { kind: 'module', key: 'finance' }] };
    expect(scenarioIndicators(d as MethodDefinition, S1).dashboard).toEqual([
      { label: 'Risques principaux', indicator: 'risks', calculable: false, reason: 'La configuration des risques de la méthode est invalide.' },
      { label: 'Budget', indicator: 'budget', calculable: false, reason: 'La méthode du projet ne configure pas de budget.' },
    ]);
  });
  it('méthode sans élément à suivre : « Avancement » non applicable', () => {
    const d: Souple = atelier('user.sans_travail_l32');
    for (const t of d.objectTypes) delete t.workflow;
    d.dashboard = { cards: [{ kind: 'builtin', key: 'avancement' }] };
    expect(scenarioIndicators(d as MethodDefinition, S1).dashboard).toEqual([
      { label: 'Avancement', indicator: 'progress', calculable: false, reason: 'Sans objet : la méthode n’a pas d’éléments qui comptent dans l’avancement.' },
    ]);
  });
  it('la définition n’est pas touchée', () => {
    const def = atelier();
    const avant = JSON.stringify(def);
    scenarioIndicators(def, S2);
    expect(JSON.stringify(def)).toBe(avant);
  });
});
