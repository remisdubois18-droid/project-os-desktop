/**
 * SM-22 — la méthode « Atelier » des données d'exemple (STUDIO_PARCOURS §2) : trois questions, quatre étapes, six documents, deux
 * réunions facultatives, trois règles de la méthode. Fichier sans essai : l'importer ne rejoue aucun essai.
 */
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const oui = [{ key: 'oui', label: 'Oui' }, { key: 'non', label: 'Non' }];

export function atelier(key = 'user.atelier_sm22'): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.name = 'Méthode Atelier';
  d.formatVersion = 2;
  d.projectFields.push(
    { key: 'criticite', label: 'Criticité du projet', type: 'enum', options: [{ key: 'standard', label: 'Standard' }, { key: 'elevee', label: 'Élevée' }, { key: 'critique', label: 'Critique' }] },
    { key: 'donnees_perso', label: 'Le projet contient des données personnelles', type: 'enum', options: oui },
    { key: 'fournisseur', label: 'Fournisseur externe', type: 'enum', options: oui },
  );
  d.phases = [
    { key: 'demande', label: 'Demande' },
    {
      key: 'etude',
      label: 'Étude',
      exit: { id: 'sortie_etude', label: 'Validation de l’étude', derogable: true, checks: [] },
      // Deux points d'étape que seules les règles de la méthode touchent : « Revue intermédiaire » n'existe que si une règle l'ajoute ; « Point de suivi » est pour information.
      points: [
        { id: 'pt_revue', label: 'Revue intermédiaire', level: 'required', appliesByDefault: false, derogable: true, checks: [] },
        { id: 'pt_suivi', label: 'Point de suivi', level: 'info', checks: [] },
      ],
    },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Recette prononcée', derogable: true, checks: [] } },
    { key: 'bilan', label: 'Bilan' },
  ];
  d.closure = { id: 'fin_projet', derogable: true, checks: [] };
  d.deliverables = [
    { id: 'doc_demande', label: 'Fiche de demande', phase: 'demande', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_etude', label: 'Dossier d’étude', phase: 'etude', point: 'sortie_etude', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_planning', label: 'Planning', phase: 'etude', typeKey: 'livrable', obligation: 'optional' },
    { id: 'doc_dp', label: 'Analyse des données personnelles', phase: 'etude', typeKey: 'livrable', obligation: 'optional' },
    { id: 'doc_risques', label: 'Fiche de risques', phase: 'etude', typeKey: 'livrable', obligation: 'optional' },
    { id: 'doc_pv', label: 'Procès-verbal de recette', phase: 'realisation', point: 'sortie_real', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_bilan', label: 'Bilan du projet', phase: 'bilan', typeKey: 'livrable', obligation: 'required' },
  ];
  d.expectedMeetings = [
    { id: 'reu_lancement', label: 'Réunion de lancement', phase: 'demande', obligation: 'optional' },
    { id: 'reu_bilan', label: 'Réunion de bilan', phase: 'bilan', obligation: 'optional' },
  ];
  d.conditionalRules = atelierRules();
  return d as MethodDefinition;
}

/** Les trois règles de l'Atelier. */
export function atelierRules(): Souple[] {
  return [
    { id: 'regle_dp', label: 'Données personnelles', when: { op: 'eq', field: 'donnees_perso', value: 'oui' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_dp' } }] },
    { id: 'regle_crit', label: 'Criticité élevée', when: { op: 'at_least', field: 'criticite', value: 'elevee' }, then: [{ do: 'require', target: { kind: 'meeting', id: 'reu_bilan' } }] },
    { id: 'regle_fourn', label: 'Lancement si fournisseur', when: { op: 'eq', field: 'fournisseur', value: 'oui' }, then: [{ do: 'require', target: { kind: 'meeting', id: 'reu_lancement' } }] },
  ];
}

/**
 * Tranche X-F2 du mandat D-288 (EXT-F-4b, parcours à trois profils) : l'Atelier avec un type « Jalon » (trait jalon, date et responsable),
 * pour que le chef de projet voie dès « Mon travail » quel jalon risque de glisser. `atelier()` reste inchangée pour ses autres essais.
 */
export function atelierAvecJalons(key = 'user.atelier_f2'): MethodDefinition {
  const d: Souple = atelier(key);
  d.objectTypes.push({
    key: 'jalon',
    label: 'Jalon',
    pluralLabel: 'Jalons',
    refPrefix: 'J',
    traits: ['milestone'],
    workflow: 'action',
    fields: [
      { key: 'date_jalon', label: 'Date du jalon', type: 'date' },
      { key: 'porteur', label: 'Porteur du jalon', type: 'person' },
    ],
    roles: { date: 'date_jalon', assignee: 'porteur' },
  });
  return d as MethodDefinition;
}
