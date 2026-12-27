/**
 * Rubrique « Modèles de projet » du Studio (D-695 à D-697) : des tâches, des durées, des enchaînements et des rôles, préparés une fois. Le projet
 * en prend une copie, avec ses dates et ses personnes ; changer le modèle ne change pas les projets déjà créés.
 */
import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ProjectTemplate } from '../../../../core/contracts/api/projecttemplates';
import { plural } from '../../../../core/domain/text';
import { emptyProjectTemplate, PROJECT_TEMPLATE_TITLE_MAX } from '../../../../core/project-templates';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { askConfirm } from '../../../components/confirm-dialog';
import { useHasAssistant } from '../../../components/ai-propose/use-proposal';
import { CreateCard } from '../../../components/CreateCard';
import { formatDateTime } from '../../../components/dates';
import { afterLeaveGuards } from '../../../components/leave-guard';
import { useInTeam } from '../../../components/message-templates';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { NavigationContext, sectionAnchorOf } from '../../../shell/navigation';
import { latestPublishedMethods } from '../method-choices';
import { copyCandidates } from '../project-copy/use-project-copy';
import { ProposePlanDialog } from './ProposePlanDialog';
import { CreateFromTemplateDialog } from './CreateFromTemplateDialog';
import { KeepProjectDialog } from './KeepProjectDialog';
import { ProjectTemplateEditor } from './ProjectTemplateEditor';
import './project-templates.css';

export const PROJECT_TEMPLATES_KEY = 'project-templates';

const askShare = (title: string) =>
  askConfirm({ title: 'Proposer ce modèle à l’équipe ?', message: `« ${title} » sera proposé à toute l’équipe, pour créer des projets. Ses changements partiront aussi. Vérifiez d’abord qu’aucun titre ni texte ne cite une personne. Un administrateur pourra l’archiver.`, confirmLabel: 'Proposer à l’équipe', cancelLabel: 'Garder pour moi', danger: false });

export function ProjectTemplatesPage() {
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState<'project' | 'method' | 'describe' | null>(null);
  const [using, setUsing] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);
  const list = useQuery(() => call('projecttemplate.list', { includeArchived: archived }), [archived], (n) => n.some((x) => x.entityKind === 'project_template'));
  const projects = useQuery(() => (creating === 'project' ? call('projects.list', {}) : Promise.resolve([])), [creating], () => false);
  const { run, error, busy } = useRunner();
  const inTeam = useInTeam();
  const hasAssistant = useHasAssistant();
  const cards = useRef<HTMLDivElement>(null);
  const navigation = useContext(NavigationContext);
  const route = navigation?.route;
  // Nouveau clic sur la rubrique : retour à la liste (la saisie en cours a déjà fait l'objet d'une question).
  const reselected = navigation?.reselected;
  const seenReselected = useRef(reselected);
  useEffect(() => {
    if (reselected === seenReselected.current) return;
    seenReselected.current = reselected;
    setOpen(null);
  }, [reselected]);
  // Demandes de l'accueil du Studio : montrer les façons de créer, ou ouvrir un modèle. Une demande vaut une fois, à l'arrivée.
  useEffect(() => {
    const anchor = route ? sectionAnchorOf(route, PROJECT_TEMPLATES_KEY) : null;
    if (anchor === 'creer') afterLeaveGuards(() => {
      setOpen(null);
      requestAnimationFrame(() => cards.current?.querySelector('button')?.focus());
    });
    else if (anchor?.startsWith('modele-')) afterLeaveGuards(() => setOpen(anchor.slice('modele-'.length)));
  }, [route]);

  if (open) return <ProjectTemplateEditor key={open} id={open} onClose={() => setOpen(null)} onCopied={setOpen} />;
  const rows = list.data ?? [];
  const kept = (t: ProjectTemplate) => {
    setCreating(null);
    setOpen(t.id);
  };
  return (
    <div className="page documents-page" data-testid="project-templates">
      <header className="page-header">
        <div>
          <h1>Modèles de projet</h1>
          <p className="muted">Un modèle prépare les tâches, leurs durées, leurs enchaînements et les rôles d’un futur projet.</p>
        </div>
      </header>
      <section className="template-create" aria-labelledby="project-template-create">
        <h2 id="project-template-create">Créer un modèle</h2>
        <div className="template-create-cards" ref={cards}>
          <CreateCard kind="from-project" label="À partir d’un projet" hint="Ses tâches, ses durées et ses rôles, sans les noms" onClick={() => setCreating('project')} />
          <CreateCard kind="from-method" label="À partir d’une méthode" hint="Vide : vous composez les tâches" onClick={() => setCreating('method')} />
          {hasAssistant && <CreateCard kind="describe" label="Avec l’IA" hint="Vous décrivez le projet, elle propose un plan à relire" onClick={() => setCreating('describe')} />}
        </div>
      </section>
      <section aria-label="Vos modèles de projet">
        <ErrorBanner error={list.error ?? projects.error ?? error} />
        {!list.data && list.loading && <Spinner />}
        {list.data && rows.length === 0 && <EmptyState title="Aucun modèle de projet">Choisissez un point de départ ci-dessus pour préparer le premier.</EmptyState>}
        {rows.length > 0 && (
          <ul className="documents-rows message-rows">
            {rows.map((t) => (
              <li key={t.id} data-project-template={t.title}>
                <button type="button" className="documents-row" onClick={() => setOpen(t.id)} disabled={t.archived}>
                  <span className="documents-row-title">
                    {t.title} {t.archived && <Badge tone="muted">Archivé</Badge>} {inTeam && !t.shared && <Badge tone="neutral">Sur cet ordinateur seulement</Badge>}
                  </span>
                  <span className="documents-row-meta small">
                    {t.methodName} · {plural(t.items, 'élément', 'éléments')} · modifié le {formatDateTime(t.updatedAt)}, {t.updatedBy}
                  </span>
                </button>
                {!t.archived && (
                  <Button size="sm" disabled={t.items === 0} aria-label={`Créer un projet depuis ${t.title}…`} onClick={() => setUsing(t.id)}>
                    Créer un projet…
                  </Button>
                )}
                {inTeam && !t.shared && !t.archived && (
                  <Button size="sm" disabled={busy} aria-label={`Proposer ${t.title} à l’équipe…`} onClick={() => void askShare(t.title).then((yes) => (yes ? run(() => call('projecttemplate.share', { id: t.id }), 'Modèle proposé à l’équipe') : null))}>
                    Proposer à l’équipe…
                  </Button>
                )}
                <Button size="sm" disabled={busy} aria-label={`${t.archived ? 'Restaurer' : 'Archiver'} ${t.title}`} onClick={() => void run(() => call('projecttemplate.archive', { id: t.id, archived: !t.archived }), t.archived ? 'Modèle restauré' : 'Modèle archivé')}>
                  {t.archived ? 'Restaurer' : 'Archiver'}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <label className="checkbox small">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Afficher les modèles archivés
        </label>
      </section>
      {creating === 'project' && <KeepProjectDialog projects={copyCandidates(projects.data ?? [])} onClose={() => setCreating(null)} onKept={kept} />}
      {creating === 'method' && <NewTemplateDialog onClose={() => setCreating(null)} onDone={kept} />}
      {creating === 'describe' && <ProposePlanDialog onClose={() => setCreating(null)} onOpen={(projectId) => navigation?.navigate({ kind: 'project', projectId })} onKept={kept} />}
      {using && (
        <CreateFromTemplateDialog
          templateId={using}
          onClose={() => setUsing(null)}
          onOpen={(projectId) => {
            setUsing(null);
            navigation?.navigate({ kind: 'project', projectId });
          }}
        />
      )}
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
