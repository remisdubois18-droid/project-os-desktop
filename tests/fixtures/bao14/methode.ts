/**
 * Méthode d'essai du chantier BAO-14 : « Cycle en V » 2.0.0 de la bibliothèque (exigences, cas de test, anomalies), copiée
 * sous une autre clé, à laquelle s'ajoutent à la main une campagne, une exécution et une réserve (forme du pack SCR-P) et un
 * bloc `modules.quality` valide. La méthode de la bibliothèque n'est pas modifiée (copie profonde).
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { cycleV_2_0_0 } from '../../../src/core/methods/library';

export const BLOC_RECETTE = {
  requirements: { typeKey: 'exigence' },
  tests: { typeKey: 'cas_test', requirementField: 'exigence', passedStates: ['reussi'], failedStates: ['en_echec'] },
  campaigns: { typeKey: 'campagne' },
  executions: { typeKey: 'execution', testField: 'cas_test', campaignField: 'campagne', passedStates: ['reussie'], failedStates: ['en_echec'] },
  anomalies: { typeKey: 'anomalie', linkField: 'cas_test', severityField: 'gravite' },
  reserves: { typeKey: 'reserve', campaignField: 'campagne' },
};

/** Cycle en V sans bloc qualité, sous la clé donnée. */
export function cycleVCopie(key = 'test.recette'): MethodDefinition {
  const def = structuredClone(cycleV_2_0_0) as MethodDefinition;
  def.key = key;
  def.version = '1.0.0';
  def.name = 'Méthode de test recette';
  return def;
}

/** Cycle en V + campagne, exécution, réserve, avec (par défaut) le bloc `modules.quality` valide ; `null` : sans bloc. */
export function methodeRecette(key = 'test.recette', bloc: unknown = BLOC_RECETTE): MethodDefinition {
  const def = cycleVCopie(key);
  def.workflows.push(
    {
      key: 'campagne',
      label: 'Campagne',
      initial: 'preparee',
      states: [
        { key: 'preparee', label: 'Préparée', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'terminee', label: 'Terminée', category: 'done' },
      ],
    },
    {
      key: 'execution',
      label: 'Exécution',
      initial: 'a_executer',
      states: [
        { key: 'a_executer', label: 'À exécuter', category: 'todo' },
        { key: 'en_echec', label: 'En échec', category: 'active' },
        { key: 'reussie', label: 'Réussie', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
    },
    {
      key: 'reserve',
      label: 'États d’une réserve',
      initial: 'ouverte',
      states: [
        { key: 'ouverte', label: 'Ouverte', category: 'active' },
        { key: 'bloquante', label: 'Bloquante', category: 'active', blocked: true },
        { key: 'levee', label: 'Levée', category: 'done' },
      ],
    },
  );
  def.objectTypes.push(
    {
      key: 'campagne',
      label: 'Campagne',
      pluralLabel: 'Campagnes',
      refPrefix: 'CP',
      traits: [],
      workflow: 'campagne',
      fields: [
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'fin', label: 'Fin', type: 'date' },
      ],
      roles: { start: 'debut', due: 'fin' },
    },
    {
      key: 'execution',
      label: 'Exécution',
      pluralLabel: 'Exécutions',
      refPrefix: 'EXE',
      traits: [],
      workflow: 'execution',
      fields: [
        { key: 'cas_test', label: 'Cas de test', type: 'reference', refType: 'cas_test' },
        { key: 'campagne', label: 'Campagne', type: 'reference', refType: 'campagne' },
        { key: 'note', label: 'Note', type: 'text' },
      ],
    },
    {
      key: 'reserve',
      label: 'Réserve',
      pluralLabel: 'Réserves',
      refPrefix: 'RS',
      traits: [],
      workflow: 'reserve',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'campagne', label: 'Campagne', type: 'reference', refType: 'campagne' },
      ],
    },
  );
  if (bloc !== null) def.modules = { ...(def.modules ?? {}), quality: structuredClone(bloc) };
  return def;
}

/**
 * Étape 4 (procès-verbal) : la méthode de recette dont le type « Document » reçoit les champs que la personne remplit dans
 * le formulaire de génération (décision, date de la décision, signataires de type « personne », réserves en texte).
 */
export function methodePV(key = 'test.recette'): MethodDefinition {
  const def = methodeRecette(key);
  def.objectTypes
    .find((t) => t.key === 'document')!
    .fields.push(
      { key: 'decision', label: 'Décision', type: 'text' },
      { key: 'date_decision', label: 'Date de la décision', type: 'date' },
      { key: 'signataires', label: 'Signataires', type: 'person' },
      { key: 'reserves_texte', label: 'Réserves', type: 'longtext' },
    );
  return def;
}

/**
 * Correspondances du procès-verbal générique (`generique.pv_recette` v2) : vérifications = exécutions ; `reserves_campagne`
 * (liste ajoutée par la version 2, BAO-14 M5) = réserves.
 */
export const PV_BINDINGS = [
  { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
  { slot: 'objet', kind: 'scalar', source: 'doc.title', label: 'Document — Titre' },
  { slot: 'version_recettee', kind: 'scalar', source: 'doc.ref', label: 'Document — Référence' },
  { slot: 'periode', kind: 'scalar', source: 'generation.date', label: 'Date de génération' },
  { slot: 'participants', kind: 'scalar', source: 'generation.author', label: 'Auteur de la génération' },
  { slot: 'reserves', kind: 'scalar', source: 'doc.fields.reserves_texte', label: 'Document — Réserves' },
  { slot: 'decision', kind: 'scalar', source: 'doc.fields.decision', label: 'Document — Décision' },
  { slot: 'date_decision', kind: 'scalar', source: 'doc.fields.date_decision', label: 'Document — Date de la décision' },
  { slot: 'signataires', kind: 'scalar', source: 'doc.fields.signataires', label: 'Document — Signataires' },
  {
    slot: 'verifications',
    kind: 'list',
    typeKey: 'execution',
    label: 'Exécutions',
    filter: 'all',
    columns: [
      { column: 'ref', source: 'ref', label: 'Réf.' },
      { column: 'titre', source: 'title', label: 'Titre' },
      { column: 'statut', source: 'state', label: 'Statut' },
    ],
  },
  {
    slot: 'anomalies_campagne',
    kind: 'list',
    typeKey: 'anomalie',
    label: 'Anomalies',
    filter: 'all',
    columns: [
      { column: 'ref', source: 'ref', label: 'Réf.' },
      { column: 'titre', source: 'title', label: 'Titre' },
      { column: 'statut', source: 'state', label: 'Statut' },
    ],
  },
  {
    slot: 'reserves_campagne',
    kind: 'list',
    typeKey: 'reserve',
    label: 'Réserves',
    filter: 'all',
    columns: [
      { column: 'ref', source: 'ref', label: 'Réf.' },
      { column: 'titre', source: 'title', label: 'Titre' },
      { column: 'statut', source: 'state', label: 'Statut' },
    ],
  },
] as const;
