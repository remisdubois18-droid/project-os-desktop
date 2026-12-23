/** Bandeau de reprise d'une saisie non enregistrée retrouvée après fermeture de l'application. */
import { Button, formatDateTime } from '../../components/ui';
import type { LocalCopy } from './common';

export function RecoveredBanner({ what, copy, onRestore, onDiscard }: { what: string; copy: LocalCopy; onRestore: () => void; onDiscard: () => void }) {
  return (
    <div className="banner banner-warning meetings-recovered" role="alert">
      <strong>Saisie non enregistrée retrouvée</strong> — {what}, saisie le {formatDateTime(copy.at)} puis non enregistrée (application fermée ou
      écran quitté). Elle n’est pas dans l’Espace de travail tant que vous ne l’enregistrez pas.
      <div className="meetings-point-tools">
        <Button size="sm" variant="primary" onClick={onRestore}>
          Reprendre la saisie
        </Button>
        <Button size="sm" variant="ghost" onClick={onDiscard}>
          Abandonner la saisie
        </Button>
      </div>
    </div>
  );
}
