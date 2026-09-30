/**
 * Module d'interface « team-setup » — responsable : Chantier P — Mise en place de l'équipe (vague 7, UC-42, lot C7,
 * points (a) à (c) : promotion d'un espace individuel en espace d'équipe, rejoindre, jetons des comptes).
 * Interface seulement : n'appelle que des méthodes publiques existantes (`access.*`, `backup.*`, `sync.*`,
 * `hosting.*`) ; aucune logique métier ni de protocole. Section d'espace « Mise en place de l'équipe » : assistants
 * « Faire de cet espace un espace d'équipe » et « Rejoindre une équipe ».
 */
import type { FeatureModule } from '../types';
import { JoinWizard } from './JoinWizard';
import { TeamSetupPage } from './TeamSetupPage';
import './team-setup.css';

export const teamSetupFeature: FeatureModule = {
  id: 'team-setup',
  sections: [{ key: 'team-setup', label: 'Mise en place de l’équipe', order: 69, render: () => <TeamSetupPage /> }],
  projectTabs: [],
  // Accueil sans espace ouvert : une nouvelle personne rejoint une équipe sans créer d'espace (MC11-P-2).
  welcomeActions: [{ key: 'team-join', order: 10, render: () => <JoinWizard where="welcome" /> }],
};
