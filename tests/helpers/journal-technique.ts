/**
 * Aides d'essai partagées (SM-13, Demande S4 accordée par ORCH) : l'essai d'injection du journal technique (critère (J) du plan, §3.2)
 * et une petite définition de méthode au format 2, commune aux essais d'API.
 * Fichier sans essai : l'importer ne rejoue aucun essai.
 */
import { expect } from 'vitest';
// Version figée de la méthode par phases (1.3.0) : la courante (1.4.0, ch-rd-m, D-294) changerait les définitions et les empreintes
// épinglées par les essais qui emploient cette aide (passage de la coordination, CH-342).
import { phasesMethod_1_3_0 as phasesMethod } from '../../src/core/methods/builtin';
import type { MethodDefinition } from '../../src/core/contracts/method';

/** Valeurs qui ne doivent JAMAIS atteindre le journal : valeurs de champs, titres, noms de personnes, chemins. */
export const INJECTION = {
  valeur: 'Budget prévisionnel confidentiel 125 000 €',
  titre: 'Refonte du portail des élus',
  personne: 'Jean-Marc Dupont-Lefèvre',
  cheminPosix: '/home/jean/Documents/Espace/secret.docx',
  cheminWindows: 'C:\\Users\\jean\\Documents\\Espace\\secret.docx',
  message: "ENOENT: no such file or directory, open '/home/jean/Documents/Espace/secret.docx'",
};

export function expectNoSensitive(text: string): void {
  for (const v of Object.values(INJECTION)) expect(text).not.toContain(v);
  for (const piece of ['Dupont', 'Lefèvre', 'Budget', 'portail', 'secret.docx', 'Users', '/home/']) expect(text).not.toContain(piece);
}

/** Définition d'essai : forme libre (membres neufs posés et lus sans contrainte de type) ; le contrat la juge à l'exécution. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DefinitionSouple = any;

/** v2 d'essai : la méthode fournie « phases », sous une clé de l'espace, avec chaque membre neuf du format 2. */
export function definitionV2Essai(key = 'user.sm13'): DefinitionSouple {
  const d: DefinitionSouple = { ...structuredClone(phasesMethod), key, version: '1.0.0', name: 'Méthode SM-13' } as MethodDefinition;
  d.formatVersion = 2;
  d.projectFields.push({ key: 'criticite', label: 'Criticité', type: 'enum', options: [{ key: 'standard', label: 'Standard' }, { key: 'elevee', label: 'Élevée' }] });
  d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  d.projectCriticality = { field: 'criticite' };
  d.durationUnit = 'work';
  d.deliverableCategories = [{ id: 'cat_etudes', label: 'Études' }];
  d.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', point: 'pt_revue', category: 'cat_etudes', typeKey: 'document', obligation: 'required' }];
  d.expectedMeetings = [{ id: 'reu_lancement', label: 'Réunion de lancement', phase: 'cadrage', roles: ['sponsor'], obligation: 'optional' }];
  d.conditionalRules = [{ id: 'regle_critique', label: 'Analyse si critique', when: { op: 'at_least', field: 'criticite', value: 'elevee' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_note' } }] }];
  d.phases[0].color = 'blue';
  d.phases[0].suggestedDurationDays = 20;
  d.phases[0].points = [
    { id: 'pt_revue', label: 'Revue de cadrage', level: 'required', checks: [], deciderRole: 'sponsor' },
    { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] },
  ];
  d.phases[0].exit = { ...d.phases[0].exit, id: 'pt_sortie_cadrage' };
  return d;
}
