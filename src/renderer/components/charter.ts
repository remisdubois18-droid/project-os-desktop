/** Charte de l'Espace de travail (D-690), lue par sa page, l'accueil du Studio et l'écriture des modèles. */
import { call } from '../api/client';
import { useQuery } from '../api/hooks';

export const useCharter = () => useQuery(() => call('documents.getCharter', {}), [], (n) => n.some((x) => x.entityKind === 'document_charter'));
