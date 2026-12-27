/**
 * Rubrique « Autres modèles » du Studio (D-714) : les pages, rapports, sondages et tâches gardés comme modèles, rangés par sorte. On les regarde, on
 * les renomme, on les archive, on les propose à l'équipe ; on s'en sert là où l'on crée la même chose.
 */
import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import type { WorkTemplate } from '../../../core/contracts/api/worktemplates';
import { WORK_TEMPLATE_KINDS, WORK_TEMPLATE_LABELS, WORK_TEMPLATE_TITLE_MAX, workTemplateOutline, type WorkTemplateKind } from '../../../core/work-templates/model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { formatDateTime } from '../../components/dates';
import { useInTeam } from '../../components/message-templates';
import { QueryView } from '../../components/query-state';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { OTHER_TEMPLATES_KEY, partsOf, useWorkTemplates } from '../../components/work-templates/use-work-templates';
import { NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import '../../components/work-templates/work-templates.css';

const GROUPS: Record<WorkTemplateKind, { title: string; keep: string; use: string }> = {
  page: { title: 'Pages', keep: 'Ouvrez une page dans Project OS, puis « Garder comme modèle… » dans le menu à trois points.', use: 'Le modèle sert ensuite dans « Écrire une page ».' },
  report: { title: 'Rapports', keep: 'Dans « Rapports », cliquez « Modifier », puis « Garder comme modèle… » sous « Autres gestes ».', use: 'Le modèle sert ensuite dans « Nouveau rapport ».' },
  survey: { title: 'Sondages', keep: 'Ouvrez un sondage, puis cliquez « Garder comme modèle… ».', use: 'Le modèle sert ensuite dans « Nouveau sondage ».' },
  task: { title: 'Tâches et sous-tâches', keep: 'Ouvrez une tâche, puis « Plus d’options » et « Garder pour tous les projets… ».', use: 'Le modèle sert ensuite dans « Autre élément… », puis « Depuis un modèle… ».' },
};

const askShare = (title: string) =>
  askConfirm({ title: 'Proposer ce modèle à l’équipe ?', message: `« ${title} » sera proposé à toute l’équipe. Ses changements partiront aussi. Vérifiez d’abord qu’aucun texte ne cite une personne. Un administrateur pourra l’archiver.`, confirmLabel: 'Proposer à l’équipe', cancelLabel: 'Garder pour moi', danger: false });

export function WorkTemplatesPage() {
  const [shown, setShown] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<WorkTemplate | null>(null);
  const [archived, setArchived] = useState(false);
  const list = useWorkTemplates(undefined, archived);
  const { run, error, busy } = useRunner();
  const inTeam = useInTeam();
  const navigation = useContext(NavigationContext);
  const route = navigation?.route;
  // Demande de l'accueil du Studio : montrer un modèle. Une demande vaut une fois, à l'arrivée.
  const seen = useRef<unknown>(null);
  useEffect(() => {
    if (!route || seen.current === route) return;
    seen.current = route;
    const anchor = sectionAnchorOf(route, OTHER_TEMPLATES_KEY);
    if (anchor?.startsWith('modele-')) setShown(anchor.slice('modele-'.length));
  }, [route]);
  return (
    <div className="page documents-page" data-testid="work-templates">
      <header className="page-header">
        <div>
          <h1>Autres modèles</h1>
          <p className="muted">Une page, un rapport, un sondage ou une tâche déjà faits, à reprendre dans tous vos projets.</p>
        </div>
      </header>
      <ErrorBanner error={list.error ?? error} />
      {!list.data && list.loading && <Spinner />}
      {list.data &&
        WORK_TEMPLATE_KINDS.map((kind) => {
          const rows = list.data!.filter((t) => t.kind === kind);
          const { title, keep, use } = GROUPS[kind];
          return (
            <section key={kind} aria-labelledby={`work-templates-${kind}`}>
              <h2 id={`work-templates-${kind}`}>{title}</h2>
              <p className="muted small work-templates-where">
                {rows.length === 0 && 'Aucun modèle pour l’instant. '}
                {keep} {use}
              </p>
              {rows.length > 0 && (
                <ul className="documents-rows message-rows">
                  {rows.map((t) => (
                    <li key={t.id} data-work-template={t.title}>
                      <button type="button" className="documents-row" onClick={() => setShown(t.id)}>
                        <span className="documents-row-title">
                          {t.title} {t.archived && <Badge tone="muted">Archivé</Badge>} {inTeam && !t.shared && <Badge tone="neutral">Sur cet ordinateur seulement</Badge>}
                        </span>
                        <span className="documents-row-meta small">
                          {partsOf(t)} · modifié le {formatDateTime(t.updatedAt)}, {t.updatedBy}
                        </span>
                      </button>
                      {!t.archived && (
                        <Button size="sm" disabled={busy} aria-label={`Renommer ${t.title}…`} onClick={() => setRenaming(t)}>
                          Renommer…
                        </Button>
                      )}
                      {inTeam && !t.shared && !t.archived && (
                        <Button size="sm" disabled={busy} aria-label={`Proposer ${t.title} à l’équipe…`} onClick={() => void askShare(t.title).then((yes) => (yes ? run(() => call('worktemplate.share', { id: t.id }), 'Modèle proposé à l’équipe') : null))}>
                          Proposer à l’équipe…
                        </Button>
                      )}
                      <Button size="sm" disabled={busy} aria-label={`${t.archived ? 'Restaurer' : 'Archiver'} ${t.title}`} onClick={() => void run(() => call('worktemplate.archive', { id: t.id, archived: !t.archived }), t.archived ? 'Modèle restauré' : 'Modèle archivé')}>
                        {t.archived ? 'Restaurer' : 'Archiver'}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      <label className="checkbox small">
        <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Afficher les modèles archivés
      </label>
      {shown && <OutlineDialog id={shown} onClose={() => setShown(null)} />}
      {renaming && <RenameDialog template={renaming} onClose={() => setRenaming(null)} />}
    </div>
  );
}

/** Ce que contient un modèle. */
function OutlineDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const read = useQuery(() => call('worktemplate.read', { id }), [id], (n) => n.some((x) => x.entityKind === 'work_template'));
  return (
    <Modal title={read.data ? `${WORK_TEMPLATE_LABELS[read.data.kind]} : ${read.data.title}` : 'Modèle'} onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <QueryView q={read} what="ce modèle">
        {(t) => (
          <div className="work-template-outline" data-testid="work-template-outline">
            <p>{workTemplateOutline(t.content)}</p>
          </div>
        )}
      </QueryView>
    </Modal>
  );
}

function RenameDialog({ template, onClose }: { template: WorkTemplate; onClose: () => void }) {
  const [title, setTitle] = useState(template.title);
  const { run, error, busy } = useRunner({ once: true });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (await run(() => call('worktemplate.update', { id: template.id, title: title.trim(), rev: template.rev }), 'Modèle renommé')) onClose();
  };
  return (
    <Modal
      title="Renommer le modèle"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="work-template-rename" disabled={busy || !title.trim()}>Renommer</Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="work-template-rename" onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor="work-template-name" required>
          <input id="work-template-name" value={title} maxLength={WORK_TEMPLATE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </FormField>
      </form>
    </Modal>
  );
}
