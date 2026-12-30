/** Dans une fiche (D-1105) : la suivre, pour la retrouver dans « Ma journée » avec ce que d'autres y changent, et copier son lien. */
import { useEffect } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { itemLink } from '../../../core/ui/launch-request';
import { besideBridge } from '../../api/beside';
import { toApiError } from '../../api/client';
import { CopyButton } from '../../components/CopyButton';
import { useToast } from '../../components/toast';
import { Button } from '../../components/ui';
import { useMyDay, writeMyDay } from '../projects/time/my-day-store';

export function ItemEveryday({ item }: { item: Item }) {
  const day = useMyDay();
  const toast = useToast();
  const followed = day.data?.follows.find((f) => f.id === item.id);
  const news = !!followed?.news;
  // La fiche est ouverte : ce que d'autres y ont fait est vu, y compris un changement qui arrive pendant la lecture.
  useEffect(() => {
    if (news && !besideBridge()) void writeMyDay('myday.seen', { itemId: item.id }).catch(() => undefined);
  }, [news, item.id]);
  const follow = (on: boolean) =>
    void writeMyDay('myday.follow', { itemId: item.id, on }).then(
      () => toast.success(on ? `Vous suivez ${item.ref} : les changements faits par d’autres se voient dans « Mon travail ».` : `Vous ne suivez plus ${item.ref}.`),
      (e: unknown) => toast.error('Rien n’a changé', [toApiError(e).message]),
    );
  return (
    <div className="item-everyday" data-testid="item-everyday">
      {day.data && !besideBridge() && (
        <Button size="sm" aria-pressed={!!followed} title={followed ? 'Ne plus suivre cette fiche' : 'Voir dans « Mon travail » ce que d’autres y changent'} onClick={() => follow(!followed)}>
          {followed ? 'Suivie' : 'Suivre'}
        </Button>
      )}
      <CopyButton text={itemLink(item.projectId, item.id)} label="Copier le lien" />
    </div>
  );
}
