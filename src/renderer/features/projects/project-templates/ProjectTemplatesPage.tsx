/**
 * Créer ou corriger un modèle de projet, depuis « Modèles » (D-695 à D-697) : des tâches, des durées, des enchaînements et des rôles, préparés une fois. Le projet
 * en prend une copie, avec ses dates et ses personnes ; changer le modèle ne change pas les projets déjà créés.
 */
import { useContext, useRef, useState, type FormEvent } from 'react';
import type { ProjectTemplate } from '../../../../core/contracts/api/projecttemplates';
import { emptyProjectTemplate, PROJECT_TEMPLATE_TITLE_MAX } from '../../../../core/project-templates';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { useHasAssistant } from '../../../components/ai-propose/use-proposal';
import { CreateCard } from '../../../components/CreateCard';
import { useInTeam } from '../../../components/message-templates';
import { Button, ErrorBanner, FormField, Modal } from '../../../components/ui';
import { BACK_TO_TEMPLATES } from '../../../components/templates/TemplateFrame';
import { useOpenTemplate } from '../../../components/templates/use-open-template';
import { useRunner } from '../../../components/use-runner';
import { NavigationContext } from '../../../shell/navigation';
import { latestPublishedMethods } from '../method-choices';
import { copyCandidates } from '../project-copy/use-project-copy';
import { ProposePlanDialog } from './ProposePlanDialog';
import { KeepProjectDialog } from './KeepProjectDialog';
import { ProjectTemplateEditor } from './ProjectTemplateEditor';
import './project-templates.css';

export const PROJECT_TEMPLATES_KEY = 'project-templates';

export function ProjectTemplatesPage() {
  const [creating, setCreating] = useState<'project' | 'method' | 'describe' | null>(null);
  const projects = useQuery(() => (creating === 'project' ? call('projects.list', {}) : Promise.resolve([])), [creating], () => false);
  const hasAssistant = useHasAssistant();
  const cards = useRef<HTMLDivElement>(null);
  const { open, setOpen, toTemplates } = useOpenTemplate(PROJECT_TEMPLATES_KEY, () => cards.current?.querySelector('button')?.focus());
  const navigation = useContext(NavigationContext);

  if (open) return <ProjectTemplateEditor key={open} id={open} onClose={toTemplates} onCopied={setOpen} />;
  const kept = (t: ProjectTemplate) => {
    setCreating(null);
    setOpen(t.id);
  };
  return (
    <div className="page documents-page" data-testid="project-templates">
      <Button variant="ghost" onClick={toTemplates}>{BACK_TO_TEMPLATES}</Button>
      <header className="page-header">
        <div>
          <h1>Nouveau modèle de projet</h1>
          <p className="muted">Un modèle prépare les tâches, leurs durées, leurs enchaînements et les rôles d’un futur projet.</p>
        </div>
      </header>
      <ErrorBanner error={projects.error} />
      <section className="template-create" aria-labelledby="project-template-create">
        <h2 id="project-template-create">D’où partir ?</h2>
        <div className="template-create-cards" ref={cards}>
          <CreateCard kind="from-project" label="À partir d’un projet" hint="Ses tâches, ses durées et ses rôles, sans les noms" onClick={() => setCreating('project')} />
          <CreateCard kind="from-method" label="À partir d’une méthode" hint="Vide : vous composez les tâches" onClick={() => setCreating('method')} />
          {hasAssistant && <CreateCard kind="describe" label="Avec l’IA" hint="Vous décrivez le projet, elle propose un plan à relire" onClick={() => setCreating('describe')} />}
        </div>
      </section>
      {creating === 'project' && <KeepProjectDialog projects={copyCandidates(projects.data ?? [])} onClose={() => setCreating(null)} onKept={kept} />}
      {creating === 'method' && <NewTemplateDialog onClose={() => setCreating(null)} onDone={kept} />}
      {creating === 'describe' && <ProposePlanDialog onClose={() => setCreating(null)} onOpen={(projectId) => navigation?.navigate({ kind: 'project', projectId })} onKept={kept} />}
    </div>
  );
}

function NewTemplateDialog({ onClose, onDone }: { onClose: () => void; onDone: (t: ProjectTemplate) => void }) {
  const [title, setTitle] = useState('');
  const [methodKey, setMethodKey] = useState('');
  const methods = useQuery(() => call('methods.list'), [], (n) => n.some((x) => x.entityKind === 'method'));
  const choices = latestPublishedMethods(methods.data ?? []);
  const method = choices.find((m) => m.key === methodKey) ?? choices[0];
  const { run, error, busy } = useRunner({ once: true });
  const inTeam = useInTeam();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!method) return;
    const made = await run(() => call('projecttemplate.create', { title: title.trim(), content: emptyProjectTemplate(method) }), 'Modèle créé');
    if (made) onDone(made);
  };
  return (
    <Modal
      title="Nouveau modèle de projet"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="project-template-new" disabled={busy || !title.trim() || !method}>
            Créer et composer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error ?? methods.error} />
      <form id="project-template-new" onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor="project-template-name" required>
          <input id="project-template-name" value={title} maxLength={PROJECT_TEMPLATE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </FormField>
        <FormField label="Méthode" htmlFor="project-template-method" required hint="Elle donne les types d’éléments et les étapes. Elle ne se change plus ensuite.">
          <select id="project-template-method" value={method?.key ?? ''} onChange={(e) => setMethodKey(e.target.value)}>
            {choices.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
          </select>
        </FormField>
        {inTeam && <p className="muted small">Il reste sur cet ordinateur tant que vous ne le proposez pas à l’équipe.</p>}
      </form>
    </Modal>
  );
}
