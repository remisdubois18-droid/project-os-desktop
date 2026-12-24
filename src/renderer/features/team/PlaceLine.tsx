/** L'endroit où l'équipe échange, tel qu'on le donne à quelqu'un. L'adresse d'un serveur est longue : elle se copie. Elle est gardée sans son code. */
import type { TeamExchangeView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

export function PlaceLine({ place }: { place: NonNullable<TeamExchangeView['place']> }) {
  const runner = useRunner({ once: true });
  if (place.kind === 'folder') return <span className="team-path">{place.folderPath}</span>;
  return (
    <>
      <span className="team-path">{place.address}</span>{' '}
      <Button size="sm" onClick={() => void runner.run(() => call('shell.copyText', { text: place.address }), 'Adresse copiée')}>
        Copier l’adresse
      </Button>
      <ErrorBanner error={runner.error} />
    </>
  );
}
