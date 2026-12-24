/** L'endroit où l'équipe échange, tel qu'on le donne à quelqu'un. L'adresse d'un serveur est longue : elle se copie. Elle est gardée sans son code. */
import type { TeamExchangeView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

export function PlaceLine({ place }: { place: NonNullable<TeamExchangeView['place']> }) {
  const runner = useRunner({ once: true });
  if (place.kind === 'folder')
    return (
      <div className="team-address">
        <span className="team-path">{place.folderPath}</span>
      </div>
    );
  // L'empreinte du serveur se lit après son adresse, en plus petit : la coupure de ligne se fait d'abord entre les deux.
  const cut = place.address.indexOf('#');
  const server = cut === -1 ? place.address : place.address.slice(0, cut);
  return (
    <>
      <div className="team-address">
        <span className="team-path">
          {server}
          {cut !== -1 && (
            <>
              <wbr />
              <span className="team-address-mark">{place.address.slice(cut)}</span>
            </>
          )}
        </span>
        <Button size="sm" onClick={() => void runner.run(() => call('shell.copyText', { text: place.address }), 'Adresse copiée')}>
          Copier l’adresse
        </Button>
      </div>
      <ErrorBanner error={runner.error} />
    </>
  );
}
