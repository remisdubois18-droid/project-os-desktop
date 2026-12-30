/** « Créer un modèle » de page, de rapport, de sondage ou de tâche (D-736) : un nom, un point de départ, puis l'éditeur s'ouvre. */
import { useState, type FormEvent } from 'react';
import { WORK_TEMPLATE_LABELS, WORK_TEMPLATE_TITLE_MAX, type WorkTemplateKind } from '../../../core/work-templates/model';
import type { WorkTemplate } from '../../../core/contracts/api/worktemplates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useInTeam } from '../../components/message-templates';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { latestPublishedMethods } from '../projects/method-choices';
import { newTaskTemplate, STARTERS, taskTypes } from './new-work-template';

const HINTS: Record<WorkTemplateKind, string> = {
  page: 'Il est proposé dans « Écrire une page » de chaque projet.',
  report: 'Il est proposé dans « Rapports », à la création d’un rapport.',
  survey: 'Il est proposé à la création d’un sondage, dans chaque projet.',
  task: 'Il est proposé dans « Autre élément… », puis « Depuis un modèle… », dans les projets de cette méthode.',
  abacus: 'Il sert à estimer la charge d’une tâche, depuis sa fiche, dans chaque projet.',
};

export function NewWorkTemplateDialog({ kind, onClose, onDone }: { kind: WorkTemplateKind; onClose: () => void; onDone: (t: WorkTemplate) => void }) {
  const [title, setTitle] = useState('');
  const [starterKey, setStarterKey] = useState('');
  const [methodKey, setMethodKey] = useState('');
  const [typeKey, setTypeKey] = useState('');
  const isTask = kind === 'task';
  const starters = kind === 'task' ? [] : STARTERS[kind];
  const starter = starters.find((s) => s.key === starterKey) ?? starters[0];
  const methods = useQuery(() => (isTask ? call('methods.list') : Promise.resolve([])), [isTask], () => false);
  const choices = latestPublishedMethods(methods.data ?? []);
  const wanted = choices.find((m) => m.key === methodKey) ?? choices[0];
  const read = useQuery(() => (wanted ? call('methods.get', { key: wanted.key, version: wanted.version }) : Promise.resolve(null)), [wanted?.key, wanted?.version], () => false);
  // La méthode choisie, jamais celle du choix d'avant.
  const method = read.data && read.data.key === wanted?.key ? read.data : null;
  const types = method ? taskTypes(method.definition) : [];
  const type = types.find((t) => t.key === typeKey) ?? types[0];
  const { run, error, busy } = useRunner({ once: true });
  const inTeam = useInTeam();
  const isReady = title.trim() !== '' && (!isTask || (method !== null && type !== undefined));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isReady) return;
    const name = title.trim();
    const made = await run(() => call('worktemplate.create', { title: name, content: isTask ? newTaskTemplate(method!, type!.key, name) : starter!.content(name) }), 'Modèle créé');
    if (made) onDone(made);
  };
  const label = WORK_TEMPLATE_LABELS[kind];
  return (
    <Modal
      title={`${kind === 'abacus' ? 'Nouvel' : 'Nouveau'} ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="work-template-new" disabled={busy || !isReady}>
            {isTask ? 'Créer et composer' : 'Créer et écrire'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error ?? methods.error ?? read.error} />
      <form id="work-template-new" onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor="work-template-name" required>
          <input id="work-template-name" value={title} maxLength={WORK_TEMPLATE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </FormField>
        {!isTask && (
          <FormField label="Point de départ" htmlFor="work-template-starter" hint={starter?.hint}>
            <select id="work-template-starter" value={starter?.key} onChange={(e) => setStarterKey(e.target.value)}>
              {starters.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </FormField>
        )}
        {isTask && (
          <>
            <FormField label="Méthode" htmlFor="work-template-method" required hint="Elle donne les champs à remplir. Elle ne se change plus ensuite.">
              <select id="work-template-method" value={wanted?.key ?? ''} onChange={(e) => setMethodKey(e.target.value)}>
                {choices.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
              </select>
            </FormField>
            {types.length > 1 && (
              <FormField label="Sorte d’élément" htmlFor="work-template-type">
                <select id="work-template-type" value={type?.key} onChange={(e) => setTypeKey(e.target.value)}>
                  {types.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </FormField>
            )}
          </>
        )}
        <p className="muted small">
          {HINTS[kind]}
          {inTeam && ' Il reste sur cet ordinateur tant que vous ne le proposez pas à l’équipe.'}
        </p>
      </form>
    </Modal>
  );
}
