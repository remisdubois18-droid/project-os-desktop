/**
 * Éléments ouverts d'une personne, tous projets (audit du 18/12/2026, constat TRV-06, chantier U5) : depuis la « Liste des personnes »,
 * un nom ouvre cette fenêtre. Même chargement et même liste que « Tous les éléments ouverts » de « Mon travail » (`loadMyWork`,
 * `MyWorkFullList`, catégorie `open`), filtrée sur la personne : responsable de l'élément à son nom ou à l'une de ses autres écritures
 * (fusions de la liste des personnes, `personResolver`). Aucune lecture nouvelle, aucune donnée écrite.
 */
import { personResolver, type PeopleDirectory } from '../../../core/people';
import { useQuery } from '../../api/hooks';
import { ErrorBanner, Modal, Spinner } from '../../components/ui';
import type { PersonWorkProps } from '../../components/people-context';
import { useNavigation } from '../../shell/navigation';
import { loadMyWork, type MyWork } from './data';
import { MyWorkFullList } from './MyWorkFullList';

/** Vue de « Mon travail » réduite aux éléments ouverts dont la personne (nom ou autre écriture) est responsable ; états de lecture gardés. */
export function personWork(w: MyWork, name: string, dir: PeopleDirectory | null): MyWork {
  const r = personResolver(dir);
  const who = r.canonical(name);
  const isPerson = (assignee: string | null) => assignee !== null && r.canonical(assignee) === who;
  return { ...w, projects: w.projects.map((p) => ({ ...p, open: (p.open ?? []).filter((e) => isPerson(e.assignee)) })) };
}

export function PersonWorkDialog({ name, directory, onClose, onLeave }: PersonWorkProps) {
  const { navigate } = useNavigation();
  const q = useQuery(() => loadMyWork(), []);
  const title = `Éléments ouverts de ${name}`;
  if (!q.data)
    return (
      <Modal title={title} onClose={onClose} wide>
        {q.error ? <ErrorBanner error={q.error} title="Impossible de lire les projets." /> : <Spinner />}
      </Modal>
    );
  return (
    <MyWorkFullList
      kind="open"
      title={title}
      work={personWork(q.data, name, directory)}
      note={`Actions et autres éléments à échéance, encore ouverts, dont « ${name} » est responsable (sous ce nom ou une autre écriture), dans les projets actifs accessibles à votre compte.`}
      onOpen={(projectId, itemId) => {
        onClose();
        onLeave?.();
        navigate({ kind: 'project', projectId, itemId });
      }}
      onClose={onClose}
    />
  );
}
