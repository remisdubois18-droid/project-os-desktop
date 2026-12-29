/** Projets cités par un objectif ou une période, et que cet ordinateur ne montre pas (D-1170) : un autre administrateur les a choisis, ou ils sont dans la corbeille. */
import { plural } from '../../components/text';
import { Button } from '../../components/ui';

/** « 2 projets absents de cet ordinateur ou dans la corbeille ». */
export const unseenProjects = (n: number): string => plural(n, 'projet absent de cet ordinateur ou dans la corbeille', 'projets absents de cet ordinateur ou dans la corbeille');

/** Dans un formulaire : enregistrer les garde, sauf si on les retire. */
export function KeptProjects({ count, onRemove }: { count: number; onRemove: () => void }) {
  return count === 0 ? null : (
    <p className="muted">
      {`Aussi ${count > 1 ? 'choisis' : 'choisi'}, et ${count > 1 ? 'gardés' : 'gardé'} : ${unseenProjects(count)}.`}{' '}
      <Button size="sm" variant="ghost" onClick={onRemove}>
        {count > 1 ? 'Les retirer' : 'Le retirer'}
      </Button>
    </p>
  );
}
