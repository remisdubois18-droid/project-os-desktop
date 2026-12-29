/** Projets cités par un objectif ou une période, et que cet ordinateur ne montre pas (D-1170) : un autre administrateur les a choisis, ou ils sont dans la corbeille. */
import { plural } from '../../components/text';

/** « 2 projets absents de cet ordinateur ou dans la corbeille ». */
export const unseenProjects = (n: number): string => plural(n, 'projet absent de cet ordinateur ou dans la corbeille', 'projets absents de cet ordinateur ou dans la corbeille');
/** Dans un formulaire : enregistrer ne les retire pas. */
export const keptProjects = (n: number): string => `Aussi ${n > 1 ? 'choisis' : 'choisi'}, et ${n > 1 ? 'gardés' : 'gardé'} : ${unseenProjects(n)}.`;
