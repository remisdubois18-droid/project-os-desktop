/**
 * SM-23 — écran « Essayer ma méthode » par scénarios (E10) : rendu statique de `ScenarioCompare` et fonctions pures de `trial-view.ts`.
 * Critères (1) (durée du recalcul et du rendu) et (2) (maquette : textes des écarts). Ni clavier ni gestes (e2e `sm23-essai-scenarios`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newScenario, setScenarioAnswer, type TrialScenario } from '../../src/core/studio/trial';
import { atelier } from '../helpers/sm22-atelier';
import { interventionReseau_1_0_0 } from '../fixtures/methods/intervention-reseau';
import scenarioSource from '../../src/renderer/features/studio/ScenarioCompare.tsx?raw';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const view = await import('../../src/renderer/features/studio/trial-view');
const { ScenarioCompare } = await import('../../src/renderer/features/studio/ScenarioCompare');

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&');
const plain = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const noop = () => undefined;
const actions = { answer: noop, title: noop, add: noop, remove: noop };

function maquette(def: MethodDefinition): TrialScenario[] {
  let s1 = newScenario(def, 's1', 'Scénario 1');
  let s2 = newScenario(def, 's2', 'Scénario 2', s1);
  for (const [k, v] of Object.entries({ criticite: 'standard', donnees_perso: 'oui', fournisseur: 'non' })) s1 = setScenarioAnswer(s1, k, v);
  for (const [k, v] of Object.entries({ criticite: 'critique', donnees_perso: 'non', fournisseur: 'oui' })) s2 = setScenarioAnswer(s2, k, v);
  return [s1, s2];
}
const render = (def: MethodDefinition, scenarios: TrialScenario[]) => renderToStaticMarkup(createElement(ScenarioCompare, { def, scenarios, actions }));

describe('l’écran de la maquette (E10)', () => {
  const def = atelier();
  const html = render(def, maquette(def));
  const text = plain(html);

  it('deux colonnes, chacune une région nommée, côte à côte', () => {
    expect(html).toContain('aria-label="Scénario 1"');
    expect(html).toContain('aria-label="Scénario 2"');
    expect(html.match(/<section[^>]*data-scenario=/g)).toHaveLength(2);
  });
  it('chaque colonne a un titre de projet saisissable, vide au départ', () => {
    expect(html.match(/id="s\d-titre"/g)).toHaveLength(2);
    expect(text).toContain('Titre du projet (facultatif)');
  });
  it('un attendu non contrôlé est dit en toutes lettres', () => {
    expect(view.whereWords({ kind: 'uncontrolled', label: 'Revue intermédiaire' })).toBe('non contrôlé : le point « Revue intermédiaire » ne s’applique pas ou n’est que pour information');
  });
  it('« Aucun projet n’est créé. » et les gestes de la maquette', () => {
    expect(text).toContain('Aucun projet n’est créé.');
    expect(text).toContain('Ajouter un scénario');
  });
  it('chaque question de la fiche du projet est un choix, avec la réponse du scénario', () => {
    expect(html).toContain('Criticité du projet');
    expect(html).toContain('Fournisseur externe');
    expect(html).toMatch(/<option value="critique" selected/);
  });
  it('dans chaque colonne : étapes, points, documents, réunions, obligations, blocages', () => {
    for (const w of ['Demande', 'Étude', 'Réalisation', 'Bilan', 'Points de validation', 'Documents', 'Réunions', 'Pour passer cette étape', 'Valider « Validation de l’étude »', 'Fournir le document « Dossier d’étude »']) expect(text).toContain(w);
  });
  it('« obligatoire » est écrit, jamais la couleur seule', () => {
    expect(text).toContain('Analyse des données personnelles obligatoire');
    expect(text).toContain('Planning facultatif');
  });
  it('les écarts, en phrases', () => {
    expect(text).toContain('Document « Analyse des données personnelles » : obligatoire seulement dans Scénario 1 (facultatif dans Scénario 2).');
    expect(text).toContain('Réunion « Réunion de lancement » : obligatoire seulement dans Scénario 2 (facultatif dans Scénario 1).');
    expect(text).toContain('Réunion « Réunion de bilan » : obligatoire seulement dans Scénario 2 (facultatif dans Scénario 1).');
    expect(text).toContain('Règle de la méthode : « Lancement si fournisseur ».');
  });
  it('un seul scénario : pas de comparaison ; deux scénarios identiques : « aucune différence »', () => {
    const one = plain(render(def, [maquette(def)[0]!]));
    expect(one).not.toContain('Différences entre');
    const s = maquette(def)[0]!;
    expect(plain(render(def, [s, { ...s, id: 's2', label: 'Scénario 2' }]))).toContain('Aucune différence entre les deux scénarios.');
  });
  it('aucune clé technique, aucun « (s) », aucun « règle » seul', () => {
    for (const k of ['criticite', 'donnees_perso', 'doc_dp', 'reu_bilan', 'regle_dp', 'sortie_etude']) expect(text).not.toContain(k);
    expect(text).not.toMatch(/\(s\)/);
    expect(text.replace(/règles? de la méthode/gi, '')).not.toMatch(/\brègles?\b/i);
  });
  it('méthode sans étape : une phrase claire, pas de colonne vide', () => {
    const simple = { ...def, phases: [], deliverables: [], expectedMeetings: [], conditionalRules: [] } as MethodDefinition;
    expect(plain(render(simple, [newScenario(simple, 's1', 'Scénario 1')]))).toContain(view.SCENARIO_NO_STEPS);
  });
});

describe('critère (1) — réponse changée : recalcul et rendu ≤ 300 ms', () => {
  it('changer une réponse puis rendre l’écran entier', () => {
    const def = atelier();
    const [s1, s2] = maquette(def);
    render(def, [s1!, s2!]); // première fois : modules chargés
    const t0 = performance.now();
    const html = render(def, [setScenarioAnswer(s1!, 'criticite', 'elevee'), s2!]);
    const ms = performance.now() - t0;
    expect(html).toContain('Scénario 1');
    expect(ms).toBeLessThan(300);
  });
});

describe('le fichier de l’écran', () => {
  it('n’appelle aucune méthode d’API et ne stocke rien', () => {
    expect(scenarioSource).not.toMatch(/api\/client|window\.projectOs|localStorage|sessionStorage|\.invoke\(/);
  });
});

describe('trial-view : fonctions pures', () => {
  const def = atelier();
  it('le mot de présence', () => {
    expect(view.presenceWord('required')).toBe('obligatoire');
    expect(view.presenceWord('optional')).toBe('facultatif');
    expect(view.presenceWord('absent')).toBe('absent');
  });
  it('limites dites : phases propres à un vrai projet, modules, droits', () => {
    expect(view.SCENARIO_NOT_SHOWN.join(' ')).toMatch(/décisions|dates/);
    expect(view.SCENARIO_NOT_SHOWN.join(' ')).toMatch(/droits/);
  });
  it('la phrase d’écart d’un point présent d’un seul côté', () => {
    const s = view.diffSentences([{ kind: 'point', key: 'pt', label: 'Revue intermédiaire', stepLabel: 'Étude', a: 'required', b: 'absent', because: [] }], 'Scénario 1', 'Scénario 2');
    expect(s).toEqual(['Point « Revue intermédiaire » : obligatoire seulement dans Scénario 1 (absent dans Scénario 2).']);
    const t = view.diffSentences([{ kind: 'document', key: 'd', label: 'Plan', stepLabel: 'Étude', a: 'absent', b: 'optional', because: ['R'] }], 'A', 'B');
    expect(t).toEqual(['Document « Plan » : présent seulement dans B. Règle de la méthode : « R ».']);
  });
});

describe('tranche l3-2 — rôle qui décide et indicateurs de ce projet, à l’écran (L3.5-b, L3.5-c)', () => {
  const def = interventionReseau_1_0_0();
  let petit = newScenario(def, 's1', 'Scénario 1');
  let critique = newScenario(def, 's2', 'Scénario 2', petit);
  petit = setScenarioAnswer(petit, 'criticite', 'petit');
  critique = setScenarioAnswer(critique, 'criticite', 'critique');
  const html = render(def, [petit, critique]);
  const text = plain(html);

  it('sous chaque point, le rôle qui décide ; sans rôle, « non précisé par la méthode »', () => {
    expect(text).toContain('Préparation validée obligatoire Rôle qui décide : Responsable technique');
    expect(text).toContain('Réception de l’intervention obligatoire Rôle qui décide : Commanditaire');
    expect(text).toContain('Clôture du projet obligatoire Rôle qui décide : non précisé par la méthode');
    expect(text).toContain('Revue des risques obligatoire — ajouté par une règle de la méthode Rôle qui décide : Commanditaire');
  });
  it('l’écart d’un point dit son décideur, en phrase', () => {
    expect(text).toContain('Point « Revue des risques » : obligatoire seulement dans Scénario 2 (absent dans Scénario 1). Rôle qui décide : Commanditaire.');
    expect(text).toContain('Document « Plan de retour arrière » : obligatoire seulement dans Scénario 2 (facultatif dans Scénario 1). Règle de la méthode : « Projet critique ».');
  });
  it('une section « Indicateurs de ce projet » : calculable, ou non applicable avec la raison', () => {
    expect(html).toContain('aria-label="Indicateurs de ce projet"');
    expect(text).toContain(view.SCENARIO_INDICATORS_NOTE);
    expect(text).toContain('Avancement : calculable');
    expect(text).toContain('Étape en cours : calculable');
    expect(text).toContain('Risques : non applicable — Sans objet : la méthode n’a pas de registre des risques.');
    expect(text).toContain('Budget : non applicable — La méthode du projet ne configure pas de budget.');
    expect(text).toContain('Encarts du tableau de bord d’un projet neuf (composition par défaut)');
    expect(text).toContain('En retard : calculable');
    // Une seule section, pas une par colonne : les indicateurs ne dépendent pas des réponses.
    expect(html.match(/aria-label="Indicateurs de ce projet"/g)).toHaveLength(1);
  });
  it('mots du décideur : rôle connu, rôle absent de la méthode, aucun rôle', () => {
    expect(view.deciderWords({ roleKey: 'x', label: 'Commanditaire' })).toBe('Rôle qui décide : Commanditaire');
    expect(view.deciderWords({ roleKey: 'role_disparu', label: null })).toBe('Rôle qui décide : un rôle qui n’existe plus dans la méthode');
    expect(view.deciderWords(null)).toBe('Rôle qui décide : non précisé par la méthode');
  });
  it('aucune clé technique (rôles, documents, points)', () => {
    for (const k of ['responsable_technique', 'commanditaire', 'pt_revue_risques', 'doc_retour', 'regle_critique', 'criticite']) expect(text).not.toContain(k);
    expect(text.replace(/règles? de la méthode/gi, '')).not.toMatch(/\brègles?\b/i);
  });
});

describe('tranche l3-2, relecture R2 — « non applicable » vaut pour le portefeuille ; sur le tableau de bord, l’encart reste vide ou à 0', () => {
  // Le tableau de bord du projet (`CockpitView.tsx`) affiche toujours « En retard », « Blocages », « Décisions attendues » avec leur
  // compteur : l'essai ne doit pas dire que l'encart sera « non applicable », ni que le tableau de bord ne compte jamais zéro.
  const d: Souple = atelier('user.sans_echeance_r2');
  for (const t of d.objectTypes) if (t.roles) delete t.roles.due;
  d.dashboard = { cards: [{ kind: 'builtin', key: 'retards' }, { kind: 'builtin', key: 'activite' }] };
  const text = plain(render(d as MethodDefinition, maquette(d as MethodDefinition)));

  it('la note dit que le portefeuille exclut le projet des totaux et que le tableau de bord montre l’encart vide ou à 0', () => {
    expect(view.SCENARIO_INDICATORS_NOTE).toContain('« Non applicable » vaut pour le portefeuille : le projet est exclu des totaux de cet indicateur, jamais compté comme zéro.');
    expect(view.SCENARIO_INDICATORS_NOTE).toContain('Sur le tableau de bord du projet, l’encart correspondant reste affiché, vide ou à 0');
    expect(view.SCENARIO_INDICATORS_NOTE).not.toMatch(/le tableau de bord et le portefeuille sauront/);
  });
  it('un encart dont l’indicateur est non applicable : « l’encart restera vide ou à 0 », puis la raison du portefeuille', () => {
    const v = view.scenarioIndicatorsView(d as MethodDefinition, maquette(d as MethodDefinition))!;
    expect(v.dashboard).toEqual([
      'En retard : l’encart restera vide ou à 0 ; au portefeuille, non applicable — Sans objet : la méthode ne donne pas d’échéance à ses éléments.',
      'Dernières modifications : calculable',
    ]);
    // La liste des indicateurs du portefeuille, elle, garde « non applicable » et la raison.
    expect(v.indicators).toContain('En retard : non applicable — Sans objet : la méthode ne donne pas d’échéance à ses éléments.');
    expect(text).toContain('En retard : l’encart restera vide ou à 0 ; au portefeuille, non applicable — Sans objet');
  });
});
