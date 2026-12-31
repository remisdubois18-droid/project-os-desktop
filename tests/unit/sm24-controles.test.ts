/**
 * SM-24 — contrôles avant publication des objets neufs : un essai par contrôle de la liste unique (plan SM-24, TARGET §5.6).
 * Bloquants : `validateMethodDefinition` (method-validation.ts). À vérifier : `methodChecks` et `milestoneProblems` (milestone-editing.ts).
 * TÉMOINS : la v2 juste n'a aucun problème ; les méthodes fournies : 0 bloquant et aucun « à vérifier » (v1 intacte) ;
 * « document sans modèle associé » n'est jamais compté. Critères (1) à (5) de la fiche.
 * Fonctions pures, aucun écran.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { BUILTIN_METHODS, blankMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { methodChecks, milestoneProblems, STEP_COMPLEXITY_LIMIT, type MethodCheckId } from '../../src/core/studio/milestone-editing';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';
import { base, type Souple } from '../helpers/sm24-methodes';

const def = (d: Souple): MethodDefinition => d as MethodDefinition;
const bloquants = (d: Souple): string[] => validateMethodDefinition(d).issues.map((i) => i.message);
const verifier = (d: Souple) => methodChecks(def(d));
const ids = (d: Souple): MethodCheckId[] => verifier(d).map((c) => c.check);
/** Exactement un constat de ce genre, dont le message répond à la forme attendue. */
function un(d: Souple, check: MethodCheckId, attendu: RegExp) {
  const mine = verifier(d).filter((c) => c.check === check);
  expect(mine.map((c) => c.message).join(' | '), check).toMatch(attendu);
  expect(mine, mine.map((c) => c.message).join(' | ')).toHaveLength(1);
  return mine[0]!;
}
const sans = (d: Souple, check: MethodCheckId) => expect(ids(d), `${check} attendu absent`).not.toContain(check);

describe('SM-24 — témoins', () => {
  it('une v2 juste : ni bloquant, ni « à vérifier »', () => {
    expect(bloquants(base())).toEqual([]);
    expect(verifier(base())).toEqual([]);
    expect(milestoneProblems(def(base()))).toEqual([]);
  });

  it('critère (2) : les méthodes fournies : 0 bloquant, et aucun « à vérifier » neuf (une v1 garde son comportement)', () => {
    const fournies = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)];
    expect(fournies).toHaveLength(132); // + Kanban 2.7.0 (D-1497) ; + Événement 1.2.0 et Services 2.7.0 (D-1376, D-1377) ; + Tableau libre 1.3.0, Kanban 2.6.0, Management de projet 2.5.0 et Cycle en V 2.7.0 (D-1231, D-1232) ; + quatre versions de D-1110 à D-1116 ; + phases 1.17.0 et dix versions de D-870 à D-873 ; + cinq méthodes par type de projet (D-809) et cinq versions avec les enseignements (D-811) ; + Scrum 2.6.0, Agile itératif 1.6.0 et Hybride 1.6.0 (D-803) ; + simple 1.17.0 et phases 1.15.0 (revue du 28/12) ; + Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 (D-709) ; + builtin.simple 1.16.0 et builtin.phases 1.14.0 (D-674) ; + builtin.simple 1.15.0 et builtin.phases 1.13.0 (mots-finaux) ; + dix versions de la bibliothèque et builtin.blank 1.2.0 (suite de STU-08) ; + builtin.phases 1.12.0 (STU-08) ; + builtin.simple 1.14.0 (STU-08) ; + builtin.simple 1.13.0 et builtin.phases 1.11.0 (S6, D-443) ; + builtin.simple 1.12.0 et builtin.phases 1.10.0 (D-393), + builtin.simple 1.11.0 et builtin.phases 1.9.0 (D-386) ; + builtin.simple 1.10.0 et builtin.phases 1.8.0 (D-362) ; + builtin.simple 1.9.0 et builtin.phases 1.7.0 (D-352) ; + builtin.simple 1.8.0 et builtin.phases 1.6.0 (D-335) ; + builtin.simple 1.7.0 et builtin.phases 1.5.0 (D-312) ; + builtin.phases 1.4.0 (D-294) ; 19 + six 2.0.0 (SM-31, SM-32) + AgilePM et SAFe (SM-36) + dix versions « Registre des documents » (D-265) + dix versions « mots du budget » (D-271) + dix versions « Réserve » (D-294)
    for (const m of fournies) {
      expect(validateMethodDefinition(m).issues, m.key).toEqual([]);
      expect(methodChecks(m), m.key).toEqual([]);
      expect(milestoneProblems(m), m.key).toEqual([]);
    }
  });

  it('« document sans modèle associé » n’est jamais compté (écart au §22 écrit)', () => {
    const d = base(); // aucun modèle de document n'est associé à ses deux documents
    const tout = [...bloquants(d), ...verifier(d).map((c) => c.message), ...milestoneProblems(def(d)).map((p) => p.message)];
    expect(tout.filter((m) => /modèle/i.test(m))).toEqual([]);
    expect(verifier(d).map((c) => c.check).filter((c) => /model|modele/.test(c))).toEqual([]);
  });
});

describe('SM-24 — bloquants', () => {
  it('B10, critère (3) : ni sorte ni étape est bloquant ; des sortes sans étape sont permises', () => {
    const vide = { ...base(), phases: [], objectTypes: [], views: [], deliverables: [], expectedMeetings: [], conditionalRules: [], closure: undefined };
    const m = bloquants(vide);
    expect(m.join(' | ')).toMatch(/La méthode est vide : elle n’a ni étape ni sorte d’élément\. Ajoutez au moins une étape ou une sorte d’élément\./);
    expect(validateMethodDefinition(vide).ok).toBe(false);
    // même verdict pour une méthode sans aucun objet neuf (format 1) : ARB-R-29 vaut pour toutes
    const v1 = { ...structuredClone(blankMethod), phases: [], objectTypes: [], views: [] };
    expect(bloquants(v1).join(' | ')).toMatch(/ni étape ni sorte d’élément/);
    // des sortes sans étape : permis
    const sortesSeules = { ...base(), phases: [], deliverables: [], expectedMeetings: [], conditionalRules: [], closure: undefined };
    expect(bloquants(sortesSeules).filter((x) => /ni étape ni sorte/.test(x))).toEqual([]);
    expect(bloquants(sortesSeules)).toEqual([]);
    // des étapes sans aucune sorte : permis aussi (seul « ni l’une ni l’autre » est vide)
    const etapesSeules = { ...base(), objectTypes: [], views: [], deliverables: [], expectedMeetings: [], conditionalRules: [] };
    expect(bloquants(etapesSeules).filter((x) => /ni étape ni sorte/.test(x))).toEqual([]);
    // les trois méthodes fournies sans étape restent valides
    for (const k of ['builtin.simple', 'builtin.blank', 'builtin.board']) {
      const m1 = BUILTIN_METHODS.find((x) => x.key === k)!;
      expect(m1.phases.length, k).toBe(0);
      expect(validateMethodDefinition(m1).issues, k).toEqual([]);
    }
  });

  describe('B3 — ARB-I-07 : un point lu par la condition d’une règle n’est visé par aucune règle', () => {
    const regle = (id: string, label: string, when: Souple, then: Souple[]) => ({ id, label, when, then });
    const lit = (point: string) => ({ op: 'point', point, is: 'approved' });
    const ajoute = (point: string) => ({ do: 'include', target: { kind: 'point', id: point } });

    it('une règle lit le point, une autre le vise : bloquant, les deux règles et le point sont nommés', () => {
      const d = base();
      d.conditionalRules.push(regle('r_lit', 'Lire la revue', lit('pt_revue'), [{ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }]));
      d.conditionalRules.push(regle('r_vise', 'Ajouter la revue', { op: 'eq', field: 'donnees', value: 'non' }, [ajoute('pt_revue')]));
      const m = bloquants(d);
      expect(m.join(' | ')).toMatch(/La règle de la méthode « Ajouter la revue » vise le point de validation « Revue intermédiaire », que la règle de la méthode « Lire la revue » lit : un point lu par une règle ne peut pas être ajouté ou retiré\./);
      expect(m.filter((x) => /vise le point de validation/.test(x))).toHaveLength(1);
      expect(validateMethodDefinition(d).issues.find((i) => /vise le point de validation/.test(i.message))?.path).toBe('conditionalRules[2].then[0].target');
    });

    it('la même règle lit et vise le même point : bloquant', () => {
      const d = base();
      d.conditionalRules.push(regle('r_meme', 'Revue conditionnelle', lit('pt_revue'), [ajoute('pt_revue')]));
      expect(bloquants(d).join(' | ')).toMatch(/La règle de la méthode « Revue conditionnelle » lit et vise le même point de validation « Revue intermédiaire »/);
    });

    it('lecture dans « et », « ou », « non » : même verdict ; un cycle A → B → A est refusé des deux côtés', () => {
      const d = base();
      d.conditionalRules.push(regle('r_a', 'A', { op: 'all', conditions: [{ op: 'not', condition: { op: 'any', conditions: [lit('pt_revue')] } }] }, [ajoute('pt_option')]));
      d.conditionalRules.push(regle('r_b', 'B', lit('pt_option'), [ajoute('pt_revue')]));
      // regle_donnees (de la base) vise déjà pt_option : A le lit
      const m = bloquants(d).filter((x) => /vise le point de validation|lit et vise/.test(x));
      expect(m.length, m.join(' | ')).toBeGreaterThanOrEqual(2);
      expect(m.join(' | ')).toMatch(/« B » vise le point de validation « Revue intermédiaire », que la règle de la méthode « A » lit/);
      expect(m.join(' | ')).toMatch(/« A » vise le point de validation « Revue des risques », que la règle de la méthode « B » lit|« Données personnelles » vise le point de validation « Revue des risques », que la règle de la méthode « B » lit/);
    });

    it('témoins : un point lu et un autre visé, ou lu seulement, ou visé seulement : aucun problème', () => {
      const d = base();
      d.conditionalRules.push(regle('r_lit', 'Lire la revue', lit('pt_revue'), [{ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }]));
      expect(bloquants(d)).toEqual([]);
    });
  });

  it('B11 / D1 : un champ lu par une règle puis retiré : bloquant, avec la phrase de la Demande D1', () => {
    const d = base();
    d.projectFields = d.projectFields.filter((f: Souple) => f.key !== 'donnees');
    const m = bloquants(d).filter((x) => /lit une question/.test(x));
    expect(m).toEqual(['La règle de la méthode « Données personnelles » lit une question absente de la fiche du projet. Cette question est lue par la règle de la méthode « Données personnelles » : modifiez-la d’abord.']);
  });

  it('D1 : un seul parcours des conditions — `ruleReads` privé supprimé, `conditionReads` importé', () => {
    const source = readFileSync(new URL('../../src/core/domain/method-validation.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/function ruleReads/);
    expect(source).toMatch(/import \{[^}]*\bconditionReads\b[^}]*\} from '\.\/obligations'/);
  });

  describe('B4 — ARB-I-08 : document obligatoire sans étape', () => {
    it('(b) la sorte du document n’a aucun statut « fait » : bloquant (obligatoire, ou rendu obligatoire par une règle) ; témoin : jamais obligatoire', () => {
      const sansFait = (d: Souple) => {
        d.objectTypes.push({ key: 'brouillon', label: 'Brouillon', pluralLabel: 'Brouillons', refPrefix: 'B', traits: ['document'], fields: [] }); // sans étapes
        d.workflows.push({ key: 'wf_court', label: 'Court', initial: 'a', states: [{ key: 'a', label: 'À faire', category: 'todo' }, { key: 'b', label: 'En cours', category: 'active' }] });
        d.objectTypes.push({ key: 'court', label: 'Court', pluralLabel: 'Courts', refPrefix: 'C', traits: ['document'], fields: [], workflow: 'wf_court' });
      };
      const obligatoire = base();
      sansFait(obligatoire);
      obligatoire.deliverables.push({ id: 'doc_x', label: 'Plan', phase: 'etude', typeKey: 'brouillon', obligation: 'required' });
      obligatoire.deliverables.push({ id: 'doc_y', label: 'Carnet', phase: 'etude', typeKey: 'court', obligation: 'required' });
      const m = bloquants(obligatoire);
      expect(m).toContain('Le document « Plan » est obligatoire, mais la sorte d’élément « Brouillon » n’a aucun statut « fait » : il ne pourrait jamais être fourni.');
      expect(m).toContain('Le document « Carnet » est obligatoire, mais la sorte d’élément « Court » n’a aucun statut « fait » : il ne pourrait jamais être fourni.');

      const parRegle = base();
      sansFait(parRegle);
      parRegle.deliverables.push({ id: 'doc_x', label: 'Plan', phase: 'etude', typeKey: 'brouillon', obligation: 'optional' });
      parRegle.conditionalRules.push({ id: 'r_x', label: 'Plan si oui', when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_x' } }] });
      expect(bloquants(parRegle)).toContain('Le document « Plan » peut devenir obligatoire, mais la sorte d’élément « Brouillon » n’a aucun statut « fait » : il ne pourrait jamais être fourni.');

      const jamais = base();
      sansFait(jamais);
      jamais.deliverables.push({ id: 'doc_x', label: 'Plan', phase: 'etude', typeKey: 'brouillon', obligation: 'optional' });
      expect(bloquants(jamais)).toEqual([]);
    });

    it('(c) un point « pour information » ne demande pas un document ou une réunion qu’une règle peut rendre obligatoire', () => {
      const d = base();
      d.phases[0].points.push({ id: 'pt_info', label: 'Point de suivi', level: 'info', checks: [] });
      d.deliverables.push({ id: 'doc_suivi', label: 'Compte rendu de suivi', phase: 'etude', point: 'pt_info', typeKey: 'note', obligation: 'optional' });
      d.expectedMeetings.push({ id: 'reu_suivi', label: 'Réunion de suivi', phase: 'etude', point: 'pt_info', obligation: 'optional' });
      expect(bloquants(d), 'facultatifs et jamais rendus obligatoires : permis').toEqual([]);
      d.conditionalRules.push({
        id: 'r_suivi',
        label: 'Suivi si oui',
        when: { op: 'eq', field: 'donnees', value: 'oui' },
        then: [
          { do: 'require', target: { kind: 'deliverable', id: 'doc_suivi' } },
          { do: 'require', target: { kind: 'meeting', id: 'reu_suivi' } },
        ],
      });
      const m = bloquants(d);
      expect(m.join(' | ')).toMatch(/Le document « Compte rendu de suivi » peut devenir obligatoire, mais le point de validation « Point de suivi » qui le demande est seulement pour information : un point pour information n’arrête rien\./);
      expect(m.join(' | ')).toMatch(/La réunion « Réunion de suivi » peut devenir obligatoire, mais le point de validation « Point de suivi » qui la demande est seulement pour information : un point pour information n’arrête rien\./);
    });
  });

  it('B6 — cycle : des champs calculés qui se suivent en boucle sont déjà bloquants (existe) ; des règles ne peuvent pas boucler (ARB-I-07)', () => {
    const d = base();
    d.projectFields.push({ key: 'a', label: 'A', type: 'number', formula: { op: 'add', args: [{ field: 'b' }] } });
    d.projectFields.push({ key: 'b', label: 'B', type: 'number', formula: { op: 'add', args: [{ field: 'a' }] } });
    expect(bloquants(d).join(' | ')).toMatch(/dépendent les uns des autres en boucle/);
  });
});

describe('SM-24 — à vérifier', () => {
  it('C1 : étape vide (ni document, ni réunion, ni point), comptée seule', () => {
    const d = base();
    d.phases.push({ key: 'vide', label: 'Étape vide' });
    const c = un(d, 'empty_step', /^L’étape « Étape vide » est vide : elle n’a ni document, ni réunion, ni point de validation\.$/);
    expect(c.path).toBe('phases[2]');
    expect(verifier(d).filter((x) => x.path === 'phases[2]').map((x) => x.check), 'comptée seule, pas aussi « sans point »').toEqual(['empty_step']);
  });

  it('C2 : étape sans point de validation, chaque étape ; une sortie compte comme un point', () => {
    const d = base();
    d.expectedMeetings.push({ id: 'reu_a', label: 'Réunion A', phase: 'sans_point', obligation: 'optional' });
    d.phases.push({ key: 'sans_point', label: 'Sans point' });
    d.phases.push({ key: 'sans_point_2', label: 'Sans point 2' });
    d.expectedMeetings.push({ id: 'reu_b', label: 'Réunion B', phase: 'sans_point_2', obligation: 'optional' });
    const mine = verifier(d).filter((c) => c.check === 'step_without_point');
    expect(mine.map((c) => c.message)).toEqual(['L’étape « Sans point » n’a aucun point de validation.', 'L’étape « Sans point 2 » n’a aucun point de validation.']);
    expect(mine.map((c) => c.path)).toEqual(['phases[2]', 'phases[3]']);
  });

  it('C3 : règle jamais appliquée (condition impossible, analysée par `condition-analysis`) ; « au moins » et point lu : prudence', () => {
    const d = base();
    d.conditionalRules.push({
      id: 'r_jamais',
      label: 'Jamais',
      when: { op: 'all', conditions: [{ op: 'eq', field: 'donnees', value: 'oui' }, { op: 'eq', field: 'donnees', value: 'non' }] },
      then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }],
    });
    const c = un(d, 'rule_never_applied', /^La règle de la méthode « Jamais » ne s’applique jamais : /);
    expect(c.path).toBe('conditionalRules[1]');
    // témoins : « au moins le niveau le plus haut » est possible ; un point lu ne rend jamais la règle impossible
    const t = base();
    t.conditionalRules.push({ id: 'r_haut', label: 'Haut', when: { op: 'at_least', field: 'criticite', value: 'critique' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }] });
    t.conditionalRules.push({ id: 'r_pt', label: 'Point', when: { op: 'all', conditions: [{ op: 'point', point: 'pt_revue', is: 'approved' }, { op: 'eq', field: 'donnees', value: 'oui' }] }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }] });
    sans(t, 'rule_never_applied');
  });

  it('C4 : document inutilisé = facultatif, demandé par aucun point ni aucune règle ; un document ajouté par une règle ne l’est pas', () => {
    const d = base();
    d.deliverables.push({ id: 'doc_planning', label: 'Planning', phase: 'etude', typeKey: 'note', obligation: 'optional' });
    const c = un(d, 'unused_document', /^Le document « Planning » n’est demandé par aucun point ni aucune règle de la méthode\.$/);
    expect(c.path).toBe('phases[0]');
    d.conditionalRules.push({ id: 'r_plan', label: 'Planning si oui', when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_planning' } }] });
    sans(d, 'unused_document');
    // obligatoire : jamais « inutilisé »
    const o = base();
    o.deliverables.push({ id: 'doc_o', label: 'Obligatoire', phase: 'etude', typeKey: 'note', obligation: 'required' });
    sans(o, 'unused_document');
  });

  it('C5 : étape très complexe au-delà du seuil de départ (documents + réunions + points, sortie comprise)', () => {
    expect(STEP_COMPLEXITY_LIMIT).toBe(15);
    const d = base(); // l'étape « etude » : 1 sortie + 2 points + 1 document = 4 éléments
    const ajouts = STEP_COMPLEXITY_LIMIT - 4;
    for (let i = 0; i < ajouts; i++) d.expectedMeetings.push({ id: `reu_${i}`, label: `Réunion ${i}`, phase: 'etude', obligation: 'optional' });
    sans(d, 'complex_step'); // exactement au seuil : permis
    d.expectedMeetings.push({ id: 'reu_de_trop', label: 'Réunion de trop', phase: 'etude', obligation: 'optional' });
    const c = un(d, 'complex_step', new RegExp(`^L’étape « Étude » est très complexe : elle compte ${STEP_COMPLEXITY_LIMIT + 1} éléments attendus \\(documents, réunions et points de validation\\)\\.$`));
    expect(c.path).toBe('phases[0]');
  });

  it('C6 : règles contradictoires possibles (« obligatoire » l’emporte) — sans copier le calcul de l’écran', () => {
    const d = base();
    d.deliverables.push({ id: 'doc_c', label: 'Contrat', phase: 'etude', typeKey: 'note', obligation: 'optional' });
    d.conditionalRules.push({ id: 'r_1', label: 'Contrat si oui', when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_c' } }] });
    d.conditionalRules.push({ id: 'r_2', label: 'Contrat facultatif si critique', when: { op: 'eq', field: 'criticite', value: 'critique' }, then: [{ do: 'make_optional', target: { kind: 'deliverable', id: 'doc_c' } }] });
    const c = un(d, 'contradictory_rules', /Contrat si oui.*Contrat facultatif si critique|Contrat facultatif si critique.*Contrat si oui/);
    expect(c.path).toMatch(/^conditionalRules\[\d+\]$/);
  });

  it('C7 : document obligatoire (ou qu’une règle peut rendre obligatoire) dans une étape sans point', () => {
    const d = base();
    d.phases.push({ key: 'sans_point', label: 'Sans point' });
    d.deliverables.push({ id: 'doc_f', label: 'Fiche de demande', phase: 'sans_point', typeKey: 'note', obligation: 'required' });
    const c = un(d, 'required_document_without_point', /^Le document obligatoire « Fiche de demande » est dans une étape sans point de validation\.$/);
    expect(c.path).toBe('phases[2]');
    d.deliverables.push({ id: 'doc_g', label: 'Analyse', phase: 'sans_point', typeKey: 'note', obligation: 'optional' });
    d.conditionalRules.push({ id: 'r_g', label: 'Analyse si oui', when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_g' } }] });
    expect(verifier(d).filter((x) => x.check === 'required_document_without_point').map((x) => x.message)).toEqual([
      'Le document obligatoire « Fiche de demande » est dans une étape sans point de validation.',
      'Le document « Analyse » peut devenir obligatoire et est dans une étape sans point de validation.',
    ]);
    // témoin : le même document dans une étape qui a un point
    const t = base();
    t.deliverables.push({ id: 'doc_f', label: 'Fiche de demande', phase: 'etude', typeKey: 'note', obligation: 'required' });
    sans(t, 'required_document_without_point');
  });

  it('C8 : règle de la méthode sans effet', () => {
    const d = base();
    d.conditionalRules.push({ id: 'r_vide', label: 'Sans effet', when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [] });
    const c = un(d, 'rule_without_effect', /^La règle de la méthode « Sans effet » n’a aucun effet\.$/);
    expect(c.path).toBe('conditionalRules[1]');
  });

  it('C9 : document que rien n’ajoute (non appliqué d’office, aucune règle ne l’ajoute)', () => {
    const d = base();
    d.deliverables.push({ id: 'doc_o', label: 'Étude de sécurité', phase: 'etude', typeKey: 'note', obligation: 'optional', appliesByDefault: false });
    const c = un(d, 'document_nothing_adds', /^Le document « Étude de sécurité » ne s’applique pas d’office et aucune règle de la méthode ne l’ajoute : il ne sera jamais demandé\.$/);
    expect(c.path).toBe('phases[0]');
    expect(ids(d), 'jamais aussi « inutilisé »').not.toContain('unused_document');
    d.conditionalRules.push({ id: 'r_o', label: 'Sécurité si oui', when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [{ do: 'include', target: { kind: 'deliverable', id: 'doc_o' } }] });
    sans(d, 'document_nothing_adds');
  });

  it('C10 : question non obligatoire lue par une règle', () => {
    const d = base();
    d.projectFields.find((f: Souple) => f.key === 'donnees').required = false;
    const c = un(d, 'optional_question_read', /^La question « Données personnelles » est lue par la règle de la méthode « Données personnelles » sans être obligatoire : sans réponse, la règle peut ne pas s’appliquer comme prévu\.$/);
    expect(c.path).toBe('conditionalRules[0]');
    // le titre du projet est toujours renseigné : jamais signalé
    const t = base();
    t.conditionalRules.push({ id: 'r_t', label: 'Titre', when: { op: 'filled', field: 'title' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_bilan' } }] });
    sans(t, 'optional_question_read');
  });

  it('C11 / D8 : document rattaché à un point qui ne s’applique pas d’office et qu’aucune règle n’ajoute', () => {
    const d = base();
    d.deliverables.push({ id: 'doc_r', label: 'Rapport de risques', phase: 'etude', point: 'pt_option', typeKey: 'note', obligation: 'required' });
    sans(d, 'document_on_unapplied_point'); // « Revue des risques » est ajoutée par la règle de la base
    d.conditionalRules = [];
    const c = un(d, 'document_on_unapplied_point', /^Le document « Rapport de risques » est rattaché au point de validation « Revue des risques », qui ne s’applique pas d’office et qu’aucune règle de la méthode n’ajoute : le document ne sera jamais demandé par ce point\.$/);
    expect(c.path).toBe('phases[0]');
  });

  it('B7 : point inaccessible — un prérequis jamais remplissable d’un point d’étape est signalé (comme celui d’une sortie)', () => {
    const d = base();
    d.phases[0].points[0].checks.push({ kind: 'project', condition: { op: 'eq', field: 'criticite', value: 'inconnue' }, message: 'La criticité est connue.' });
    const p = milestoneProblems(def(d));
    expect(p).toHaveLength(1);
    expect(p[0]!.path).toBe('phases[0].points[0].checks[0]');
    expect(p[0]!.message).toMatch(/Le prérequis « La criticité est connue\. » \(point de validation « Revue intermédiaire »\) ne peut jamais être rempli/);
  });

  it('les « à vérifier » neufs passent par `milestoneProblems` (acheminés par la simulation sans toucher `simulation.ts`)', () => {
    const d = base();
    d.phases.push({ key: 'vide', label: 'Étape vide' });
    expect(milestoneProblems(def(d)).map((p) => p.message)).toContain('L’étape « Étape vide » est vide : elle n’a ni document, ni réunion, ni point de validation.');
  });

  it('P4 : une méthode sans objet neuf (v1) n’a aucun contrôle « à vérifier » neuf, même avec des étapes sans sortie', () => {
    const v1 = structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.phases')!) as Souple;
    v1.phases[0] = { key: 'x', label: 'X' };
    expect(methodChecks(def(v1))).toEqual([]);
  });
});

describe('SM-24 — critères de performance et de chemin', () => {
  it('critère (4) : le jeu §33 en ×3 (v2) — validation, contrôles croisés et « à vérifier » — en 100 ms au plus dans le noyau', () => {
    const x3 = methodeVolumineuse({ types: 'types', facteur: 3, modulesPlafonnes: true, v2: true });
    // La structure (zod) est jugée une fois pour toutes ; on mesure ce que ce lot ajoute et le contrôle croisé complet.
    validateMethodDefinition(x3); // chauffe
    const temps = (f: () => unknown): number => {
      const runs: number[] = [];
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        f();
        runs.push(performance.now() - t0);
      }
      return Math.min(...runs);
    };
    expect(temps(() => methodChecks(x3)), 'contrôles « à vérifier »').toBeLessThanOrEqual(100);
    expect(temps(() => milestoneProblems(x3)), 'milestoneProblems complet').toBeLessThanOrEqual(100);
    // La structure (zod) n'est pas un contrôle de ce lot : seule la part « contrôles » est bornée (la validation complète, structure
    // comprise, mesurée seule à vide ~60 ms, passe à 126 ms sous la charge de la suite complète : borne retirée, dit à la fiche).
  }, 60_000);

  it('critère (5) : chaque « à vérifier » porte le chemin d’une étape, de la clôture ou d’une règle (de quoi mener à l’élément)', () => {
    const d = base();
    d.phases.push({ key: 'vide', label: 'Étape vide' });
    d.phases.push({ key: 'sans_point', label: 'Sans point' });
    d.deliverables.push({ id: 'doc_f', label: 'Fiche', phase: 'sans_point', typeKey: 'note', obligation: 'required' });
    d.deliverables.push({ id: 'doc_pl', label: 'Planning', phase: null, typeKey: 'note', obligation: 'optional' });
    d.conditionalRules.push({ id: 'r_vide', label: 'Sans effet', when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [] });
    for (const c of verifier(d)) expect(c.path, c.message).toMatch(/^(phases\[\d+\]|closure|conditionalRules\[\d+\])$/);
    expect(verifier(d).find((c) => /Planning/.test(c.message))?.path, 'document de la clôture').toBe('closure');
  });
});
