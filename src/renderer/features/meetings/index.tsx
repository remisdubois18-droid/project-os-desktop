/**
 * Module d'interface « meetings » — responsable : Chantier C — Réunions et décisions (UC-29 à UC-35).
 * Onglet de projet « Réunions », disponible si la méthode du projet a un type d'objet de trait `meeting`.
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const MeetingsTab = lazyScreen(() => import('./MeetingsTab'), 'MeetingsTab');
import './meetings.css';
import { lazyScreen } from '../../components/lazy-screen';

export const meetingsFeature: FeatureModule = {
  id: 'meetings',
  sections: [],
  projectTabs: [
    {
      key: 'meetings',
      label: 'Réunions',
      order: 10,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'meeting').length > 0,
      // S2 (audit de simplicité) : la page porte son propre bouton de création ; pas de second bouton bleu dans l'en-tête du projet.
      render: (ctx) => <MeetingsTab ctx={ctx} />,
    },
  ],
};
