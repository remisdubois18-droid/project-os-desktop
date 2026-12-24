/**
 * Fiches du projet que l'application ne sait pas lire (D-532) : une phrase en tête des rubriques, et leur liste. Rien quand il n'y en a pas : une fiche
 * qui manque sans que rien ne le dise serait pire qu'une erreur.
 */
import { useState } from 'react';
import type { ChangeNotice, UnreadableItem } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { Button, Modal } from '../../components/ui';

export const unreadableSentence = (n: number): string => `${plural(n, 'fiche', 'fiches')} de ce projet ne ${n > 1 ? 'peuvent' : 'peut'} pas être ${n > 1 ? 'lues' : 'lue'} en entier.`;
export const unreadableReason = ({ reason, shown }: Pick<UnreadableItem, 'reason' | 'shown'>): string =>
  reason === 'type'
    ? 'La méthode du projet n’a pas ce type de fiche. Elle n’est dans aucune liste.'
    : `Une valeur enregistrée est abîmée, ou ne correspond pas à la méthode du projet. ${shown ? 'La fiche est dans les listes, sans cette valeur.' : 'Elle n’est dans aucune liste.'}`;

export function UnreadableItemsNotice({ items, onOpen }: { items: readonly UnreadableItem[]; onOpen: () => void }) {
  if (items.length === 0) return null;
  return (
    <div className="banner banner-warning" data-testid="unreadable-items">
      <span role="status">{unreadableSentence(items.length)}</span> <Button onClick={onOpen}>{items.length > 1 ? 'Voir lesquelles' : 'Voir laquelle'}</Button>
    </div>
  );
}

export function UnreadableItemsList({ items }: { items: readonly UnreadableItem[] }) {
  return (
    <>
      <p>Rien n’a été effacé : ce qui est enregistré reste dans l’Espace de travail. Le contenu d’une fiche de cette liste ne peut plus être modifié.</p>
      <div className="table-wrap">
        <table className="table" aria-label="Fiches qui ne peuvent pas être lues" data-testid="unreadable-items-list">
          <thead>
            <tr>
              <th scope="col">Référence</th>
              <th scope="col">Titre</th>
              <th scope="col">Pourquoi</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td>{i.ref}</td>
                <td>{i.title}</td>
                <td>{unreadableReason(i)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        <strong>Que faire ?</strong> Faites d’abord une sauvegarde, dans <strong>Paramètres</strong>, rubrique <strong>Sauvegarde et restauration</strong>. Restaurez ensuite une sauvegarde plus
        ancienne dans un autre Espace de travail, pour y retrouver la fiche. Dans ce projet-ci, elle ne peut pas être réparée ni supprimée.
      </p>
      <p>Tant qu’une fiche ne se lit pas, l’export des vues, des registres et du budget est refusé, et la création d’un point d’avancement aussi, pour ne rien oublier sans le dire. La sauvegarde reste possible.</p>
    </>
  );
}

export function UnreadableItems({ projectId, concerns }: { projectId: string; concerns: (n: ChangeNotice[]) => boolean }) {
  const items = useQuery(() => call('items.unreadable', { projectId }), [projectId], concerns).data ?? [];
  const [open, setOpen] = useState(false);
  // Une fiche redevenue illisible plus tard ne rouvre pas la fenêtre.
  if (open && items.length === 0) setOpen(false);
  return (
    <>
      <UnreadableItemsNotice items={items} onOpen={() => setOpen(true)} />
      {open && (
        <Modal title="Fiches qui ne peuvent pas être lues" wide onClose={() => setOpen(false)} footer={<Button onClick={() => setOpen(false)}>Fermer</Button>}>
          <UnreadableItemsList items={items} />
        </Modal>
      )}
    </>
  );
}
