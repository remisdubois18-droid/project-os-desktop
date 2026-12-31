/** « Copier le lien » d'un élément, dans le menu d'une ligne. `null` dans la fenêtre « à côté » (D-1393), qui ne touche pas au presse-papiers. */
import { itemLink } from '../../core/ui/launch-request';
import { besideBridge } from '../api/beside';
import { call } from '../api/client';
import { useToast } from './toast';

export type CopyLink = ((projectId: string, itemId: string, ref: string) => void) | null;

export function useCopyLink(): CopyLink {
  const toast = useToast();
  if (besideBridge()) return null;
  return (projectId, itemId, ref) =>
    void call('shell.copyText', { text: itemLink(projectId, itemId) }).then(
      () => toast.success(`Lien de ${ref} copié.`),
      () => toast.error('Le lien n’a pas été copié', []),
    );
}
