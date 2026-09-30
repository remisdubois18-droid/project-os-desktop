/**
 * Module d'interface « team-setup » — responsable : Chantier P — Mise en place de l'équipe (vague 7, UC-42, lot C7,
 * points (a) à (c) : promotion d'un espace individuel en espace d'équipe, rejoindre, jetons des comptes).
 * Interface seulement : n'appelle que des méthodes publiques existantes (`access.*`, `backup.*`, `sync.*`,
 * `hosting.*`) ; aucune logique métier ni de protocole. Rien n'est déclaré tant que la fonctionnalité n'est pas
 * réellement disponible.
 */
import type { FeatureModule } from '../types';

export const teamSetupFeature: FeatureModule = {
  id: 'team-setup',
  sections: [],
  projectTabs: [],
};
