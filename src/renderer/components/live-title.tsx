import type { HTMLAttributes } from 'react';
import { useLiveOnceOpen } from './live-region';

/** Titre qui change au clic (mois, semaine) : annoncé à chaque changement, jamais à l'ouverture de l'écran (D-1315). */
export function LiveTitle({ as: Tag, ...rest }: { as: 'h2' | 'p' | 'span' | 'strong'; [data: `data-${string}`]: string } & HTMLAttributes<HTMLElement>) {
  return <Tag {...rest} aria-live={useLiveOnceOpen()} />;
}
