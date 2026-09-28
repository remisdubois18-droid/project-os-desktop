/**
 * Module d'interface « access » — responsable : Chantier K — Collaboration (UC-36).
 * Section d'espace « Membres et rôles » : compte courant sur ce poste, passage en équipe, comptes, rôles
 * personnalisables, préréglages, attributions, aperçu des permissions effectives.
 */
import type { FeatureModule } from '../types';
import { MembersPage } from './MembersPage';

export const accessFeature: FeatureModule = {
  id: 'access',
  sections: [{ key: 'access', label: 'Membres et rôles', order: 70, render: () => <MembersPage /> }],
  projectTabs: [],
};
