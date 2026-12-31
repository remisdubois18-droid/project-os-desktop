import { useState } from 'react';
import { besideBridge } from '../api/beside';
import { call } from '../api/client';
import { Button } from './ui';

/**
 * Copie d'un texte par le processus principal (l'écran n'a pas accès au presse-papiers), dite à l'écran et à la lecture vocale. La fenêtre « à côté »
 * (D-1393) n'y a pas droit : le bouton n'y est pas.
 */
export function CopyButton({ text, label, name }: { text: string; label: string; name?: string }) {
  const [said, setSaid] = useState('');
  if (besideBridge()) return null;
  return (
    <>
      <Button
        size="sm"
        {...(name ? { 'aria-label': name } : {})}
        onClick={() =>
          void call('shell.copyText', { text }).then(
            () => setSaid('Copié.'),
            () => setSaid('La copie n’a pas fonctionné : sélectionnez le texte à la main.'),
          )
        }
      >
        {label}
      </Button>
      <span className="small muted" role="status">
        {said}
      </span>
    </>
  );
}
