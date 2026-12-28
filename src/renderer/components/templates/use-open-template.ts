/** Page qui crée et ouvre une sorte de modèle (D-735) : « Modèles » y conduit, et l'on y revient. */
import { useContext, useEffect, useRef, useState } from 'react';
import { NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import { afterLeaveGuards } from '../leave-guard';
import { TEMPLATES_KEY } from './template-gestures';

export function useOpenTemplate(sectionKey: string, focusCreate: () => void) {
  const [open, setOpen] = useState<string | null>(null);
  const navigation = useContext(NavigationContext);
  const route = navigation?.route;
  const focus = useRef(focusCreate);
  focus.current = focusCreate;
  // Une demande vaut une fois, à l'arrivée : montrer les façons de créer, ou ouvrir un modèle.
  useEffect(() => {
    const anchor = route ? sectionAnchorOf(route, sectionKey) : null;
    if (anchor === 'creer') afterLeaveGuards(() => {
      setOpen(null);
      requestAnimationFrame(() => focus.current());
    });
    else if (anchor?.startsWith('modele-')) afterLeaveGuards(() => setOpen(anchor.slice('modele-'.length)));
  }, [route, sectionKey]);
  return { open, setOpen, toTemplates: () => navigation?.navigate({ kind: 'section', key: TEMPLATES_KEY }) };
}
