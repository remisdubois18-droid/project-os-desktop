/** Exemple modifiable de la rubrique « Argent à recevoir » (D-795) : types neutres, aucun taux ni délai imposé, aucun élément remplacé. */
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { addExampleType } from '../studio/example-type';
import { DEFAULT_PROOF_NOTICE_DAYS, INCOME_MODULE_ID, type IncomeConfig } from './config';

const FUNDING_FLOW: WorkflowDef = {
  key: 'cycle_financement',
  label: 'Suivi d’un financement',
  initial: 'a_demander',
  states: [
    { key: 'a_demander', label: 'À demander', category: 'todo' },
    { key: 'demande', label: 'Demandé', category: 'todo', description: 'La réponse du financeur ou du client est attendue.' },
    { key: 'accorde', label: 'Accordé', category: 'active', description: 'L’accord est écrit : le montant compte.' },
    { key: 'solde', label: 'Soldé', category: 'done', description: 'Plus rien n’est attendu.' },
    { key: 'refuse', label: 'Refusé', category: 'cancelled' },
  ],
};
const PAYMENT_FLOW: WorkflowDef = {
  key: 'cycle_somme',
  label: 'Suivi d’une somme à recevoir',
  initial: 'prevue',
  states: [
    { key: 'prevue', label: 'Prévue', category: 'todo' },
    { key: 'demandee', label: 'Demandée ou facturée', category: 'active' },
    { key: 'recue', label: 'Reçue', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

const fundingType = (): ObjectTypeDef => ({
  key: 'financement',
  label: 'Financement',
  pluralLabel: 'Financements',
  refPrefix: 'FI',
  titleLabel: 'Nom',
  description: 'Argent que le projet doit recevoir : une subvention, une participation ou un contrat avec un client.',
  traits: [],
  fields: [
    {
      key: 'nature',
      label: 'Nature',
      type: 'enum',
      options: [
        { key: 'subvention', label: 'Subvention' },
        { key: 'participation', label: 'Participation' },
        { key: 'client', label: 'Contrat avec un client' },
        { key: 'autre', label: 'Autre' },
      ],
    },
    { key: 'payeur', label: 'Payeur', type: 'text', description: 'Financeur ou client.' },
    { key: 'convention', label: 'Convention ou contrat', type: 'text', description: 'Numéro ou référence de l’accord.' },
    { key: 'montant', label: 'Montant', type: 'number', min: 0, description: 'Montant accordé, ou demandé tant que la réponse est attendue.' },
    { key: 'prix_journee', label: 'Prix d’une journée', type: 'number', min: 0, description: 'Pour un travail facturé au temps passé.' },
    { key: 'documents', label: 'Accord signé', type: 'file' },
    { key: 'responsable', label: 'Responsable', type: 'person' },
    { key: 'remarques', label: 'Remarques', type: 'longtext' },
  ],
  roles: { assignee: 'responsable', description: 'remarques' },
});

const paymentType = (funding: string): ObjectTypeDef => ({
  key: 'somme_a_recevoir',
  label: 'Somme à recevoir',
  pluralLabel: 'Sommes à recevoir',
  refPrefix: 'SR',
  titleLabel: 'Objet',
  description: 'Un versement d’un financeur ou une facture envoyée à un client.',
  traits: [],
  fields: [
    { key: 'financement', label: 'Financement', type: 'reference', refType: funding },
    { key: 'montant', label: 'Montant', type: 'number', description: 'Vide : jours facturés × prix de la journée.' },
    { key: 'jours', label: 'Jours facturés', type: 'number', min: 0 },
    { key: 'numero', label: 'Numéro de facture ou de demande', type: 'text' },
    { key: 'demandee_le', label: 'Demandée le', type: 'date' },
    { key: 'attendue_le', label: 'Attendue le', type: 'date' },
    { key: 'deja_recu', label: 'Déjà reçu', type: 'number', description: 'Total reçu pour cette somme, en une ou plusieurs fois.' },
    { key: 'recue_le', label: 'Reçue le', type: 'date', description: 'Jour du dernier versement.' },
    { key: 'justificatif_avant', label: 'Justificatif à remettre avant le', type: 'date' },
    { key: 'justificatif_remis', label: 'Justificatif remis le', type: 'date' },
    { key: 'pieces', label: 'Facture et justificatifs', type: 'file' },
    { key: 'responsable', label: 'Responsable', type: 'person' },
    { key: 'remarques', label: 'Remarques', type: 'longtext' },
  ],
  // Pas de rôle « échéance » : une somme attendue n'est pas une tâche en retard, `incomeDeadlines` la rappelle selon ce qui est vraiment reçu.
  roles: { date: 'attendue_le', assignee: 'responsable', description: 'remarques' },
});

/** Ajoute l'exemple à une copie de la définition ; un bloc existant est gardé tel quel. */
export function withRecommendedIncome(def: MethodDefinition): MethodDefinition {
  if (def.modules?.[INCOME_MODULE_ID] !== undefined) return def;
  const out: MethodDefinition = structuredClone(def);
  const funding = addExampleType(out, fundingType(), FUNDING_FLOW);
  const payment = addExampleType(out, paymentType(funding), PAYMENT_FLOW);
  const block: IncomeConfig = {
    funding: { typeKey: funding, amountField: 'montant', payerField: 'payeur', dayPriceField: 'prix_journee' },
    payments: {
      typeKey: payment,
      fundingField: 'financement',
      amountField: 'montant',
      receivedField: 'deja_recu',
      receivedOnField: 'recue_le',
      expectedField: 'attendue_le',
      askedField: 'demandee_le',
      numberField: 'numero',
      daysField: 'jours',
      proofDueField: 'justificatif_avant',
      proofSentField: 'justificatif_remis',
    },
    noticeDays: DEFAULT_PROOF_NOTICE_DAYS,
  };
  out.modules = { ...(out.modules ?? {}), [INCOME_MODULE_ID]: block };
  return out;
}
