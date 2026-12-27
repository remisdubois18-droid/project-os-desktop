/** Modèles de messages de l'Espace de travail (D-624), lus par la page des modèles, l'accueil du Studio et l'onglet « Communications ». */
import { call } from '../api/client';
import { useQuery } from '../api/hooks';

/** Dans une équipe, un modèle de message resté chez son auteur le dit, et se propose aux autres (D-660). */
export const useInTeam = (): boolean => useQuery(() => call('team.overview'), [], (n) => n.some((x) => x.entityKind === 'team' || x.entityKind === 'workspace')).data?.kind === 'active';

export const useMessageTemplates = (includeArchived = false) =>
  useQuery(() => call('communications.listTemplates', includeArchived ? { includeArchived } : {}), [includeArchived], (n) => n.some((x) => x.entityKind === 'message_template'));
