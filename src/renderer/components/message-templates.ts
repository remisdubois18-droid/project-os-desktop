/** Modèles de messages de l'Espace de travail (D-624), lus par la page des modèles, l'accueil du Studio et l'onglet « Communications ». */
import { call } from '../api/client';
import { useQuery } from '../api/hooks';

export const useMessageTemplates = (includeArchived = false) =>
  useQuery(() => call('communications.listTemplates', includeArchived ? { includeArchived } : {}), [includeArchived], (n) => n.some((x) => x.entityKind === 'message_template'));
