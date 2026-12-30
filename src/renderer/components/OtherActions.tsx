/**
 * « Autres gestes » (audit de simplicité du 17/12/2026, règle « une page = une action », lots S3 et S5) : les gestes rares
 * d'une page sont repliés derrière un seul bouton, sous le geste principal, qui reste seul en tête. Le contenu replié reste
 * dans la page (`hidden`) ; il s'ouvre de lui-même quand la page y est conduite (`openWhen`, par exemple l'arrivée par un
 * rappel sur la sauvegarde programmée).
 */
import { useId, useState, type ReactNode } from 'react';
import { Sign } from './icons';

export function OtherActions({
  label = 'Autres gestes',
  what,
  openWhen = false,
  children,
  testId,
}: {
  /** Texte du bouton qui déplie. */
  label?: string;
  /** Ce que la partie repliée contient, écrit à côté du bouton (D-1294) : « vérifier, restaurer, exporter ». */
  what?: string;
  /** Vrai : la partie repliée s'ouvre (et le reste tant que la personne ne la replie pas). */
  openWhen?: boolean;
  children: ReactNode;
  testId?: string;
}) {
  const [open, setOpen] = useState(openWhen);
  // Ouverture demandée en cours de route : appliquée pendant le rendu (et non dans un effet), pour que la partie soit déjà
  // visible quand l'écran place le focus sur un repère qu'elle contient.
  const [askedBefore, setAskedBefore] = useState(openWhen);
  if (openWhen !== askedBefore) {
    setAskedBefore(openWhen);
    if (openWhen) setOpen(true);
  }
  const id = useId();
  return (
    <section className="other-actions" {...(testId ? { 'data-testid': testId } : {})}>
      <button type="button" className="disclosure other-actions-toggle" aria-expanded={open} aria-controls={id} aria-describedby={what ? `${id}-what` : undefined} onClick={() => setOpen((v) => !v)}>
        <Sign kind={open ? 'open' : 'closed'} /> {label}
      </button>
      {what && (
        <span className="muted small other-actions-what" id={`${id}-what`}>
          {what}
        </span>
      )}
      <div id={id} className="other-actions-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
