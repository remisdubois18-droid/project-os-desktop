/**
 * Méthode d'essai de la tranche l3-6 (D-293 Q28) : « Hybride » 1.2.0 de la bibliothèque, copiée sous une autre clé (la méthode de la
 * bibliothèque n'est pas modifiée : copie profonde). Le suivi des tâches reçoit des passages déclarés, pour essayer le dépôt d'une carte
 * qui change son statut :
 * - « Démarrer » (À faire → En cours), « Remettre à faire » (En cours → À faire), « Bloquer » et « Débloquer » ;
 * - « Terminer » (En cours → Terminée) exige au moins un document relié (condition `linked`), avec exception justifiée permise (S09) ;
 * - « Annuler » exige un commentaire ;
 * - À faire → Terminée n'est pas prévu.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { hybride_1_2_0 } from '../../../src/core/methods/library';

export const L36_KEY = 'test.l36';
export const TERMINER_MESSAGE = 'Reliez au moins un document à la tâche avant de la terminer.';

export function methodeL36(key = L36_KEY): MethodDefinition {
  const def = structuredClone(hybride_1_2_0) as MethodDefinition;
  def.key = key;
  def.version = '1.0.0';
  def.name = 'Hybride avec passages déclarés';
  const tache = def.workflows.find((w) => w.key === 'tache')!;
  tache.transitions = [
    { from: ['a_faire'], to: 'en_cours', label: 'Démarrer' },
    { from: ['en_cours'], to: 'a_faire', label: 'Remettre à faire' },
    { from: ['en_cours'], to: 'bloquee', label: 'Bloquer' },
    { from: ['bloquee'], to: 'en_cours', label: 'Débloquer' },
    {
      from: ['en_cours'],
      to: 'terminee',
      label: 'Terminer',
      derogable: true,
      conditions: [{ op: 'linked', typeKey: 'document', via: { link: 'relates' }, require: 'min', count: 1, message: TERMINER_MESSAGE }],
    },
    { from: ['a_faire', 'en_cours', 'bloquee'], to: 'annulee', label: 'Annuler', commentRequired: true },
  ];
  return def;
}
