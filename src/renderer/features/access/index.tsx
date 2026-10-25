/**
 * Module d'interface « access » — responsable : Chantier K — Collaboration (UC-36).
 * Section d'espace « Membres et rôles » : compte courant sur ce poste, passage en équipe, comptes, rôles
 * personnalisables, préréglages, attributions, aperçu des permissions effectives.
 * Onglet de projet « Partage » (P1a) : en espace d'équipe seulement (`moduleData.access` = mode d'équipe).
 */
import type { FeatureModule } from '../types';
import { MembersPage } from './MembersPage';
import { SharingTab } from './SharingTab';

export const accessFeature: FeatureModule = {
  id: 'access',
  sections: [{ key: 'access', label: 'Membres et rôles', order: 70, render: () => <MembersPage /> }],
  projectTabs: [
    {
      key: 'sharing',
      label: 'Partage',
      order: 90,
      group: 'projet',
      isAvailable: (ctx) => ctx.moduleData.access === true,
      render: (ctx) => <SharingTab ctx={ctx} />,
    },
  ],
};
