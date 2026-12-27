/**
 * Rubrique « Modèles de schémas » du Studio (D-687) : cartes d'idées, procédures et tableaux blancs dessinés une fois, proposés comme
 * point de départ dans l'onglet « Schémas » de chaque projet. Le projet en prend une copie ; changer le modèle ne change pas ses schémas.
 */
import { useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import type { DiagramTemplate } from '../../../core/contracts/api/documents';
import { DIAGRAM_TEMPLATE_TITLE_MAX, type AnyDiagramKind } from '../../../core/diagrams';
import { call } from '../../api/client';
import { CreateCard } from '../../components/CreateCard';
import { askConfirm } from '../../components/confirm-dialog';
import { formatDateTime } from '../../components/dates';
import { afterLeaveGuards } from '../../components/leave-guard';
import { useInTeam } from '../../components/message-templates';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { NavigationContext, sectionAnchorOf } from '../../shell/navigation';
import { DiagramEditor } from './DiagramEditor';
import { templateExtras } from './extras';
import { DIAGRAM_KIND_CHOICES, DIAGRAM_KIND_LABELS } from './kinds';
import { useProposedDiagram } from './proposed-diagram';
import { useDiagramTemplates, useStartingPoint } from './starting-point';
import './diagrams.css';

export const DIAGRAM_TEMPLATES_KEY = 'diagram-templates';

const askShare = (title: string) =>
  askConfirm({ title: 'Proposer ce modèle à l’équipe ?', message: `« ${title} » sera proposé à toute l’équipe, dans tous ses projets. Ses changements partiront aussi. Un administrateur pourra l’archiver.`, confirmLabel: 'Proposer à l’équipe', cancelLabel: 'Garder pour moi', danger: false });

export function DiagramTemplatesPage() {
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState<AnyDiagramKind | null>(null);
  const [renaming, setRenaming] = useState<DiagramTemplate | null>(null);
  const [archived, setArchived] = useState(false);
  const list = useDiagramTemplates(archived);
  const { run, error, busy } = useRunner();
  const inTeam = useInTeam();
  const cards = useRef<HTMLDivElement>(null);
  const navigation = useContext(NavigationContext);
  const route = navigation?.route;
  // Nouveau clic sur la rubrique : retour à la liste. Le cadre de l'espace a déjà demandé pour un dessin non enregistré ; la valeur lue à
  // l'arrivée ne compte pas.
  const reselected = navigation?.reselected;
  const seenReselected = useRef(reselected);
  useEffect(() => {
    if (reselected === seenReselected.current) return;
    seenReselected.current = reselected;
    setOpen(null);
  }, [reselected]);
  // Demandes de l'accueil du Studio : montrer les sortes à créer, ou ouvrir un modèle. Une demande vaut une fois, à l'arrivée.
  useEffect(() => {
    const anchor = route ? sectionAnchorOf(route, DIAGRAM_TEMPLATES_KEY) : null;
    if (anchor === 'creer') afterLeaveGuards(() => {
      setOpen(null);
      requestAnimationFrame(() => cards.current?.querySelector('button')?.focus());
    });
    else if (anchor?.startsWith('modele-')) afterLeaveGuards(() => setOpen(anchor.slice('modele-'.length)));
  }, [route]);

  if (open) {
    return (
      <div className="page">
        <DiagramEditor key={open} ctx={null} documentId={open} onClose={() => setOpen(null)} extras={templateExtras} />
      </div>
    );
  }
  const rows = list.data ?? [];
  return (
    <div className="page documents-page" data-testid="diagram-templates">
      <header className="page-header">
        <div>
          <h1>Modèles de schémas</h1>
          <p className="muted">Un modèle sert de point de départ dans l’onglet « Schémas » de tous vos projets.</p>
        </div>
      </header>
      <section className="template-create" aria-labelledby="diagram-template-create">
        <h2 id="diagram-template-create">Créer un modèle</h2>
        <div className="template-create-cards" ref={cards}>
          {DIAGRAM_KIND_CHOICES.map((c) => (
            <CreateCard key={c.kind} kind={c.kind} label={c.label} hint={c.hint[0]!.toUpperCase() + c.hint.slice(1)} onClick={() => setCreating(c.kind)} />
          ))}
        </div>
      </section>
      <section aria-label="Vos modèles de schémas">
        <ErrorBanner error={list.error ?? error} />
        {!list.data && list.loading && <Spinner />}
        {list.data && rows.length === 0 && <EmptyState title="Aucun modèle de schéma">Choisissez une sorte ci-dessus pour dessiner le premier. Un schéma de projet peut aussi être gardé comme modèle.</EmptyState>}
        {rows.length > 0 && (
          <ul className="documents-rows message-rows">
            {rows.map((t) => (
              <li key={t.id} data-diagram-template={t.title}>
                <button type="button" className="documents-row" onClick={() => setOpen(t.id)} disabled={t.archived}>
                  <span className="documents-row-title">
                    {t.title} {t.archived && <Badge tone="muted">Archivé</Badge>} {inTeam && !t.shared && <Badge tone="neutral">Sur cet ordinateur seulement</Badge>}
                  </span>
                  <span className="documents-row-meta small">
                    {DIAGRAM_KIND_LABELS[t.kind] ?? 'Schéma'} · modifié le {formatDateTime(t.updatedAt)}, {t.updatedBy}
                  </span>
                </button>
                {inTeam && !t.shared && !t.archived && (
                  <Button size="sm" disabled={busy} aria-label={`Proposer ${t.title} à l’équipe…`} onClick={() => void askShare(t.title).then((yes) => (yes ? run(() => call('documents.shareDiagramTemplate', { id: t.id }), 'Modèle proposé à l’équipe') : null))}>
                    Proposer à l’équipe…
                  </Button>
                )}
                {!t.archived && (
                  <Button size="sm" disabled={busy} aria-label={`Renommer ${t.title}…`} onClick={() => setRenaming(t)}>
                    Renommer…
                  </Button>
                )}
                <Button size="sm" disabled={busy} aria-label={`${t.archived ? 'Restaurer' : 'Archiver'} ${t.title}`} onClick={() => void run(() => call('documents.archiveDiagramTemplate', { id: t.id, archived: !t.archived }), t.archived ? 'Modèle restauré' : 'Modèle archivé')}>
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
      {creating && (
        <NewTemplateDialog
          kind={creating}
          onClose={() => setCreating(null)}
          onDone={(t) => {
            setCreating(null);
            setOpen(t.id);
          }}
        />
      )}
      {renaming && <RenameDialog template={renaming} onClose={() => setRenaming(null)} />}
    </div>
  );
}

function NewTemplateDialog({ kind, onClose, onDone }: { kind: AnyDiagramKind; onClose: () => void; onDone: (t: DiagramTemplate) => void }) {
  const [title, setTitle] = useState('');
  const { run, error, busy } = useRunner({ once: true });
  const start = useStartingPoint(kind);
  const ai = useProposedDiagram(kind, undefined, (d) => setTitle((t) => t.trim() || d.title));
  const inTeam = useInTeam();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const made = await run(async () => call('documents.createDiagramTemplate', { title: title.trim(), content: ai.picked ? ai.picked.content : await start.content(title.trim()) }), 'Modèle créé');
    if (made) onDone(made);
  };
  if (ai.dialog) return ai.dialog;
  return (
    <Modal
      title={`Nouveau modèle : ${DIAGRAM_KIND_LABELS[kind].toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="diagram-template-new" disabled={busy || !title.trim()}>
            Créer et dessiner
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="diagram-template-new" onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor="diagram-template-name" required>
          <input id="diagram-template-name" value={title} maxLength={DIAGRAM_TEMPLATE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </FormField>
        {ai.entry && <p>{ai.entry}</p>}
        {ai.summary ?? start.field}
        {inTeam && <p className="muted small">Il reste sur cet ordinateur tant que vous ne le proposez pas à l’équipe.</p>}
      </form>
    </Modal>
  );
}

function RenameDialog({ template, onClose }: { template: DiagramTemplate; onClose: () => void }) {
  const [title, setTitle] = useState(template.title);
  const { run, error, busy } = useRunner({ once: true });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('documents.updateDiagramTemplate', { id: template.id, title: title.trim(), rev: template.rev }), 'Modèle renommé')) onClose();
  };
  return (
    <Modal
      title="Renommer le modèle"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="diagram-template-rename" disabled={busy || !title.trim()}>
            Renommer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="diagram-template-rename" onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor="diagram-template-title" required>
          <input id="diagram-template-title" value={title} maxLength={DIAGRAM_TEMPLATE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </FormField>
      </form>
    </Modal>
  );
}
