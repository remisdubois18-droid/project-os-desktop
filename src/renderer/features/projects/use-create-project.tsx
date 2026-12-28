/**
 * Créer un projet depuis une page vide (audit du 27/12/2026, D-644) : le geste est dans la page qui dit qu'il n'y a pas de
 * projet, au lieu d'une phrase qui renvoie à une autre. Le projet créé s'ouvre.
 *
 * `dialog` se pose à la racine de la page, jamais dans son état vide : le projet existe avant la dernière étape de l'assistant
 * (éléments de départ), la page n'est alors plus vide et l'assistant disparaîtrait avec elle.
 */
import { useState, type ReactNode } from 'react';
import { lazyScreen } from '../../components/lazy-screen';
import { Button } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';

const NewProjectWizard = lazyScreen(() => import('./NewProjectWizard'), 'NewProjectWizard');

/** `quiet` : bouton discret, là où créer un projet n'est pas le geste principal de la page (D-814). */
export function useCreateProject({ quiet = false }: { quiet?: boolean } = {}): { button: ReactNode; dialog: ReactNode } {
  const { navigate } = useNavigation();
  const [creating, setCreating] = useState(false);
  return {
    button: quiet ? (
      <Button size="sm" variant="ghost" onClick={() => setCreating(true)}>
        Nouveau projet
      </Button>
    ) : (
      <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>
        Créer un projet
      </Button>
    ),
    dialog: creating && (
      <NewProjectWizard
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          navigate({ kind: 'project', projectId: id });
        }}
      />
    ),
  };
}
