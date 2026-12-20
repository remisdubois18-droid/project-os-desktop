/**
 * « Ajouter une tâche » depuis « Mon travail » (audit du 18/12/2026, chantier U1, TRV-15) : le geste le plus fréquent sans passer par le
 * projet. La personne choisit le projet (choisi d'office s'il n'y en a qu'un), puis la fiche de création habituelle s'ouvre (`ItemEditor`,
 * même fiche que dans le projet : titre, responsable, échéance d'abord). Rien n'est créé tant que la fiche n'est pas enregistrée.
 *
 * Type créé : le premier type de la méthode du projet qui porte le trait « action » (« Tâche » dans les méthodes fournies). Un projet dont
 * la méthode n'en a pas n'est pas proposé une fois lu : l'écran le dit.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item, MethodVersionRecord } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { call, toApiError } from '../../api/client';
import { Button, FormField, Modal } from '../../components/ui';
import { ItemEditor } from '../projects/ItemEditor';

export const ADD_TASK_LABEL = 'Ajouter une tâche';
export const ADD_TASK_NO_TYPE = 'La méthode de ce projet n’a pas de type « tâche » : ouvrez le projet pour y ajouter un élément.';

/** Type « tâche » d'une méthode : le premier type qui porte le trait « action » ; `undefined` s'il n'y en a pas. */
export function taskTypeOf(def: MethodDefinition): { key: string; label: string } | undefined {
  return def.objectTypes.find((t) => t.traits.includes('action'));
}

interface Opened {
  projectId: string;
  typeKey: string;
  method: MethodVersionRecord;
  items: Item[];
}

export function AddTaskDialog({ projects, onClose }: { projects: readonly { id: string; name: string }[]; onClose: () => void }) {
  const [projectId, setProjectId] = useState(projects.length === 1 ? projects[0]!.id : '');
  const [opened, setOpened] = useState<Opened | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Lecture en cours (garde immédiate : l'effet d'arrivée peut être rejoué en mode strict). */
  const reading = useRef(false);

  const open = async (id: string) => {
    if (!id || reading.current) return;
    reading.current = true;
    setBusy(true);
    setNote(null);
    try {
      const detail = await call('projects.get', { id });
      const type = taskTypeOf(detail.method.definition);
      if (!type) return setNote(ADD_TASK_NO_TYPE);
      const items = await call('items.list', { projectId: id });
      setOpened({ projectId: id, typeKey: type.key, method: detail.method, items });
    } catch (e) {
      setNote(toApiError(e).message);
    } finally {
      reading.current = false;
      setBusy(false);
    }
  };

  // Un seul projet actif : la fiche s'ouvre tout de suite, sans fenêtre de choix.
  useEffect(() => {
    if (projects.length === 1) void open(projects[0]!.id);
    // Ouverture une seule fois, à l'arrivée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (opened) {
    return (
      <ItemEditor
        target={{ mode: 'create', typeKey: opened.typeKey }}
        method={opened.method}
        items={opened.items}
        projectId={opened.projectId}
        onClose={onClose}
      />
    );
  }
  if (projects.length === 1 && !note) return null;
  return (
    <Modal
      title={ADD_TASK_LABEL}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!projectId || busy} onClick={() => void open(projectId)}>
            Continuer
          </Button>
        </>
      }
    >
      <FormField label="Projet" htmlFor="add-task-project" hint="La tâche est ajoutée à ce projet.">
        <select id="add-task-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} data-autofocus>
          <option value="">— choisir un projet —</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </FormField>
      {note && (
        <p className="small" role="alert" data-testid="add-task-note">
          {note}
        </p>
      )}
    </Modal>
  );
}
