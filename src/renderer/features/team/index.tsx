/** Module d'interface « team » (D-536) : rubrique « Équipe », bandeau, et partage d'un projet dans sa Fiche. */
import type { FeatureModule } from '../types';
import { lazyScreen } from '../../components/lazy-screen';
import { ProjectTeamCard } from './ProjectTeamCard';
import { ItemReview } from './review/ItemReview';
import { TeamBanner } from './TeamBanner';
import { TEAM_SECTION_KEY, TEAM_SECTION_LABEL } from './team-texts';
import './team.css';

const TeamPage = lazyScreen(() => import('./TeamPage'), 'TeamPage');

export const teamFeature: FeatureModule = {
  id: 'team',
  sections: [{ key: TEAM_SECTION_KEY, label: TEAM_SECTION_LABEL, order: 5.7, render: () => <TeamPage /> }],
  moduleBanners: [{ key: 'team', order: 5, render: () => <TeamBanner /> }],
  itemFieldMarks: [{ key: 'team-review', order: 5, placement: 'status', render: (ctx) => <ItemReview ctx={ctx} /> }],
  projectSheetPanels: [{ key: 'team', order: 5, render: (ctx) => <ProjectTeamCard project={ctx.project.project} /> }],
};
