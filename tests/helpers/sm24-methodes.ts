/**
 * SM-24 — méthodes d'essai des contrôles avant publication. Fichier sans essai : l'importer ne rejoue aucun essai.
 * - `base()` : une v2 juste, sans aucun problème bloquant ni « à vérifier » (le témoin de chaque contrôle).
 * - `atelierE09()` : la méthode Atelier 1.0.0 de STUDIO_PARCOURS §2 (4 étapes, 2 sorties, 6 documents, 2 réunions, 3 règles de la
 *   méthode), avec son erreur (« Procès-verbal de recette » cite un point disparu) ; `corrige: true` la répare.
 * - `testA()` : la méthode du Test A (5 étapes, 2 validations, 3 documents).
 * Les trois questions de l'Atelier sont OBLIGATOIRES (hypothèse H1 de la fiche : sinon « question non obligatoire lue par une
 * règle » ajouterait trois problèmes aux six d'E09).
 */
import type { MethodDefinition } from '../../src/core/contracts/method';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Souple = any;

const ouiNon = [
  { key: 'oui', label: 'Oui' },
  { key: 'non', label: 'Non' },
];

const note = { key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: ['document'], fields: [], workflow: 'wf' };
const reunion = { key: 'reunion', label: 'Réunion', pluralLabel: 'Réunions', refPrefix: 'R', traits: ['meeting'], fields: [], workflow: 'wf' };
const wf = {
  key: 'wf',
  label: 'Étapes',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'fait', label: 'Fait', category: 'done' },
  ],
};

function enTete(key: string, name: string): Souple {
  return { format: 'project-os/method', formatVersion: 2, key, version: '1.0.0', name, description: '', projectRoles: [], views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['note'] }] };
}

/** Une v2 juste : deux étapes avec leur sortie, un point d'étape, un document demandé par ce point, une règle bien formée. */
export function base(): Souple {
  return {
    ...enTete('user.sm24_base', 'Méthode SM-24'),
    projectFields: [
      { key: 'criticite', label: 'Criticité du projet', type: 'enum', required: true, options: [{ key: 'standard', label: 'Standard' }, { key: 'elevee', label: 'Élevée' }, { key: 'critique', label: 'Critique' }] },
      { key: 'donnees', label: 'Données personnelles', type: 'enum', required: true, options: ouiNon },
    ],
    objectTypes: [note, reunion],
    workflows: [wf],
    phases: [
      {
        key: 'etude',
        label: 'Étude',
        exit: { id: 'sortie_etude', label: 'Validation de l’étude', checks: [] },
        points: [
          { id: 'pt_revue', label: 'Revue intermédiaire', level: 'required', checks: [] },
          { id: 'pt_option', label: 'Revue des risques', level: 'required', appliesByDefault: false, checks: [] },
        ],
      },
      { key: 'bilan', label: 'Bilan', exit: { id: 'sortie_bilan', label: 'Bilan validé', checks: [] } },
    ],
    closure: { id: 'cloture', label: 'Clôture du projet', checks: [] },
    deliverables: [
      { id: 'doc_etude', label: 'Dossier d’étude', phase: 'etude', point: 'pt_revue', typeKey: 'note', obligation: 'required' },
      { id: 'doc_bilan', label: 'Bilan du projet', phase: 'bilan', point: 'sortie_bilan', typeKey: 'note', obligation: 'required' },
    ],
    expectedMeetings: [],
    conditionalRules: [
      { id: 'regle_donnees', label: 'Données personnelles', when: { op: 'eq', field: 'donnees', value: 'oui' }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_option' } }] },
    ],
  };
}

/** Atelier 1.0.0 (PARCOURS §2). */
export function atelierE09(corrige = false): Souple {
  return {
    ...enTete('user.atelier_e09', 'Méthode Atelier'),
    projectFields: [
      { key: 'criticite', label: 'Criticité du projet', type: 'enum', required: true, options: [{ key: 'standard', label: 'Standard' }, { key: 'elevee', label: 'Élevée' }, { key: 'critique', label: 'Critique' }] },
      { key: 'donnees_perso', label: 'Le projet contient des données personnelles', type: 'enum', required: true, options: ouiNon },
      { key: 'fournisseur', label: 'Fournisseur externe', type: 'enum', required: true, options: ouiNon },
    ],
    objectTypes: [note, reunion],
    workflows: [wf],
    phases: [
      { key: 'demande', label: 'Demande' },
      { key: 'etude', label: 'Étude', exit: { id: 'sortie_etude', label: 'Validation de l’étude', derogable: true, checks: [] } },
      { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Recette prononcée', derogable: true, checks: [] } },
      { key: 'bilan', label: 'Bilan' },
    ],
    closure: { id: 'fin_projet', checks: [] },
    deliverables: [
      { id: 'doc_demande', label: 'Fiche de demande', phase: 'demande', typeKey: 'note', obligation: 'required' },
      { id: 'doc_etude', label: 'Dossier d’étude', phase: 'etude', point: 'sortie_etude', typeKey: 'note', obligation: 'required' },
      { id: 'doc_planning', label: 'Planning', phase: 'etude', typeKey: 'note', obligation: 'optional' },
      { id: 'doc_dp', label: 'Analyse des données personnelles', phase: 'etude', typeKey: 'note', obligation: 'optional' },
      // L'erreur du §39 (étape 8) : « Recette prononcée » a été retiré puis recréé ; le document cite encore l'ancien identifiant.
      { id: 'doc_pv', label: 'Procès-verbal de recette', phase: 'realisation', point: corrige ? 'sortie_real' : 'sortie_real_ancien', typeKey: 'note', obligation: 'required' },
      { id: 'doc_bilan', label: 'Bilan du projet', phase: 'bilan', typeKey: 'note', obligation: 'required' },
    ],
    expectedMeetings: [
      { id: 'reu_lancement', label: 'Réunion de lancement', phase: 'demande', obligation: 'optional' },
      { id: 'reu_bilan', label: 'Réunion de bilan', phase: 'bilan', obligation: 'optional' },
    ],
    conditionalRules: [
      { id: 'regle_dp', label: 'Données personnelles', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_dp' } }] },
      { id: 'regle_crit', label: 'Criticité élevée', when: { op: 'at_least', field: 'criticite', value: 'elevee' }, then: [{ do: 'require', target: { kind: 'meeting', id: 'reu_bilan' } }] },
      { id: 'regle_fourn', label: 'Lancement si fournisseur', when: { op: 'eq', field: 'fournisseur', value: 'oui' }, then: [{ do: 'require', target: { kind: 'meeting', id: 'reu_lancement' } }] },
    ],
  };
}

/** Test A : 5 étapes, 2 validations, 3 documents (deux étapes vides, une étape sans point qui porte un document obligatoire). */
export function testA(): Souple {
  return {
    ...enTete('user.test_a', 'Méthode du Test A'),
    projectFields: [],
    objectTypes: [note],
    workflows: [wf],
    phases: [
      { key: 'idee', label: 'Idée' },
      { key: 'cadrage', label: 'Cadrage' },
      { key: 'redaction', label: 'Rédaction' },
      { key: 'relecture', label: 'Relecture', points: [{ id: 'pt_relecture', label: 'Relecture validée', level: 'required', checks: [] }] },
      { key: 'diffusion', label: 'Diffusion', points: [{ id: 'pt_diffusion', label: 'Diffusion validée', level: 'required', checks: [] }] },
    ],
    closure: { id: 'cloture', label: 'Clôture du projet', checks: [] },
    deliverables: [
      { id: 'doc_texte', label: 'Texte', phase: 'redaction', typeKey: 'note', obligation: 'required' },
      { id: 'doc_avis', label: 'Avis de relecture', phase: 'relecture', point: 'pt_relecture', typeKey: 'note', obligation: 'required' },
      { id: 'doc_envoi', label: 'Envoi', phase: 'diffusion', point: 'pt_diffusion', typeKey: 'note', obligation: 'required' },
    ],
  };
}

export const asMethod = (d: Souple): MethodDefinition => d as MethodDefinition;
