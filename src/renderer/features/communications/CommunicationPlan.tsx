/**
 * Chantier BAO-12 — plan de communication d'un projet, en tête de l'onglet « Communications » (audit US-020 : un seul lieu pour
 * communiquer ; il était un sous-onglet de « Parties prenantes »). Une ligne = un élément du type que le bloc désigne, avec une échéance :
 * les rappels existants la montrent sans rien changer (« Échéances proches », puis « En retard »). Calcul par la règle pure
 * `computeCommunicationPlan` sur `ctx.items`.
 *
 * Les communications du projet sont lues par `call` pour proposer leur titre ; « Ouvrir » sélectionne la
 * communication trouvée dans la liste de l'onglet (`onOpen`). Une communication renommée, archivée ou en double est signalée,
 * jamais devinée. L'application n'envoie rien.
 */
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { MoreHelp } from '../../components/MoreHelp';
import { useMemo, useState } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
import { projectWritable } from '../../../core/domain/project-writable';
import { computeCommunicationPlan, type PlanCommunication, type PlanRow, type StakeholdersConfig } from '../../../core/stakeholders';
import { useQuery } from '../../api/hooks';
import { call } from '../../api/client';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { Badge, Button, FormField, Modal, Spinner } from '../../components/ui';
import { PageActions } from '../../components/page-actions';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { createTitle } from '../../components/create-words';
import { isCopy } from '../projects/copy-text';
import './comm-plan.css';

function CommunicationCell({ row, onOpen }: { row: PlanRow; onOpen: (title: string) => void }) {
  const c = row.communication;
  if (c.status === 'none') return <span className="muted">—</span>;
  const note =
    c.status === 'missing'
      ? 'communication introuvable (renommée ou supprimée ?)'
      : c.status === 'archived'
        ? 'communication archivée'
        : c.status === 'ambiguous'
          ? 'plusieurs communications portent ce titre'
          : c.status === 'unread'
            ? 'les communications du projet n’ont pas pu être lues'
            : null;
  return (
    <span data-communication={c.status}>
      {c.title}
      {note && <span className="comm-plan-mention">{note}</span>}
      {c.status === 'found' && (
        <>
          {' '}
          <button type="button" className="link-button small" aria-label={`Ouvrir la communication « ${c.title} »`} onClick={() => onOpen(c.title)}>
            Ouvrir
          </button>
        </>
      )}
    </span>
  );
}

function NewLineDialog({
  type,
  config,
  ctx,
  communications,
  onClose,
}: {
  type: ObjectTypeDef;
  config: StakeholdersConfig;
  ctx: ProjectContext;
  communications: readonly PlanCommunication[] | null;
  onClose: () => void;
}) {
  const plan = config.plan!;
  const stakeholderTypes = new Set(config.types.map((t) => t.typeKey));
  const audienceField = type.fields.find((f) => f.key === plan.audienceField);
  const stakeholders = ctx.items.filter((i) => !i.deletedAt && (audienceField?.refType ? i.typeKey === audienceField.refType : stakeholderTypes.has(i.typeKey)));
  const live = (communications ?? []).filter((c) => !c.archived);
  const [audience, setAudience] = useState('');
  const [communication, setCommunication] = useState('');
  const [due, setDue] = useState('');
  const [typedTitle, setTypedTitle] = useState<string | null>(null);
  const title = typedTitle ?? communication;
  const ready = title.trim() !== '';
  const dueKey = type.roles?.due;

  const submit = () => {
    if (!ready) return;
    const fields: Record<string, unknown> = {};
    if (audience) fields[plan.audienceField] = audience;
    if (communication && plan.communicationField) fields[plan.communicationField] = communication;
    if (due && dueKey) fields[dueKey] = due;
    onClose();
    ctx.createItem(type.key, { title: title.trim(), fields });
  };

  return (
    <Modal
      title={createTitle(type.label)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!ready} onClick={submit}>
            Continuer
          </Button>
        </>
      }
    >
      <form
        data-comm-plan="nouvelle-ligne"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <FormField label={audienceField?.label ?? 'Destinataire'} htmlFor="comm-plan-audience" hint={stakeholders.length === 0 ? 'Aucune partie prenante : ajoutez-en dans la rubrique « Parties prenantes ».' : undefined}>
          <select id="comm-plan-audience" value={audience} onChange={(e) => setAudience(e.target.value)} data-autofocus>
            <option value="">— aucun —</option>
            {stakeholders.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title} ({i.ref})
              </option>
            ))}
          </select>
        </FormField>
        {plan.communicationField && (
          <FormField
            label={type.fields.find((f) => f.key === plan.communicationField)?.label ?? 'Communication'}
            htmlFor="comm-plan-communication"
            hint={
              communications === null
                ? 'Les communications du projet n’ont pas pu être lues : vous pourrez écrire le titre dans la fiche.'
                : live.length === 0
                  ? 'Aucune communication dans ce projet : préparez-en une sous le plan, dans « Vos communications ».'
                  : 'Une communication du projet (« Vos communications »). Le plan garde son titre.'
            }
          >
            <select id="comm-plan-communication" value={communication} onChange={(e) => setCommunication(e.target.value)}>
              <option value="">— aucune —</option>
              {[...new Set(live.map((c) => c.title))].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {dueKey && (
          <FormField label={type.fields.find((f) => f.key === dueKey)?.label ?? 'Échéance'} htmlFor="comm-plan-due" hint="La ligne apparaîtra dans les rappels à l’approche de cette date.">
            <input id="comm-plan-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </FormField>
        )}
        <FormField label={type.titleLabel || 'Titre'} htmlFor="comm-plan-title" required hint="Proposé : le titre de la communication choisie. Modifiable.">
          <input id="comm-plan-title" type="text" value={title} maxLength={300} onChange={(e) => setTypedTitle(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}

const NO_ROWS: readonly PlanRow[] = [];
/** Ce que compare chaque titre (D-1544). */
const planSorts = (def: ProjectContext['method']['definition'], typeKey: string): SortColumns<PlanRow> => ({
  ref: { value: (r) => r.ref },
  title: { value: (r) => r.title },
  audience: { value: (r) => (r.audience.status === 'found' ? r.audience.title : null) },
  due: { value: (r) => r.due },
  communication: { value: (r) => (r.communication.status === 'none' ? null : r.communication.title) },
  state: { value: (r) => stateOrder(def, typeKey, r.state) },
});

export function CommunicationPlanView({ ctx, config, onOpen }: { ctx: ProjectContext; config: StakeholdersConfig; onOpen: (title: string) => void }) {
  const projectId = ctx.project.id;
  const def = ctx.method.definition;
  const [creating, setCreating] = useState(false);
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);
  // Lecture facultative : en échec, `null`, et le plan le dit.
  const q = useQuery(() => call('communications.list', { projectId, includeArchived: true }), [projectId], concerns);
  const communications = useMemo<PlanCommunication[] | null>(() => (q.data ? q.data.map((c) => ({ id: c.id, title: c.title, archived: c.archived })) : null), [q.data]);
  const today = toIsoDate(new Date());
  const plan = useMemo(() => computeCommunicationPlan(def, config, ctx.items, communications, today), [def, config, ctx.items, communications, today]);
  const sorts = useMemo(() => planSorts(def, plan?.typeKey ?? ''), [def, plan?.typeKey]);
  const sort = useTableSort(`comm-plan ${projectId}`, plan?.rows ?? NO_ROWS, sorts);
  if (!plan) return null;
  // Tant que les communications ne sont pas lues, rien n'est affirmé sur elles (ni « introuvable », ni « non lue »).
  if (q.loading && q.data === undefined) return <Spinner />;
  const type = def.objectTypes.find((t) => t.key === plan.typeKey)!;
  const workflow = findWorkflow(def, plan.typeKey);
  const writable = projectWritable(ctx.project, 'pilotage');
  const late = plan.rows.filter((r) => r.late).length;

  return (
    <section className="comm-plan" aria-labelledby="comm-plan-title-h" data-comm-plan="plan">
      <h2 id="comm-plan-title-h">
        {type.pluralLabel} ({plan.rows.length})
      </h2>
      <PageActions>
        {writable && (
          <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>
            + {type.label}
          </Button>
        )}
        {plan.rows.length > 0 && <RegisterExportButton register="communications" project={ctx.project} />}
      </PageActions>
      {/* V-20 : plan vide, une seule phrase ; le mode d'emploi reste dans l'aide repliée. */}
      <MoreHelp lead={plan.rows.length === 0 ? 'Aucune communication prévue pour l’instant.' : 'L’application n’envoie rien : préparez le texte, copiez-le, puis marquez la ligne comme faite.'}>
        <p data-comm-plan="plan-avis">
          Chaque ligne ouverte qui a une échéance apparaît dans les rappels : « Échéances proches » à l’approche de la date, puis « En retard ». L’application
          n’envoie rien et ne répète aucune ligne : préparez le texte sous le plan, copiez-le, puis marquez la ligne comme faite.
        </p>
      </MoreHelp>
      {!q.loading && communications === null && (
        <p className="banner banner-warning" role="status" data-comm-plan="plan-communications-non-lues">
          Les communications du projet n’ont pas pu être lues : le plan montre les titres tels qu’ils sont écrits, sans dire s’ils existent encore.
        </p>
      )}
      {late > 0 && (
        <p role="status" data-comm-plan="plan-retards">
          <strong>En retard : {late}.</strong>
        </p>
      )}
      {plan.rows.length > 0 && (
        <div className="table-wrap">
          <table aria-label="Plan de communication" className="table comm-plan-table">
            <thead>
              <tr>
                <SortTh by={sort} id="ref">Réf.</SortTh>
                <SortTh by={sort} id="title">{type.titleLabel || 'Titre'}</SortTh>
                <SortTh by={sort} id="audience">{plan.audienceLabel}</SortTh>
                <SortTh by={sort} id="due">{plan.dueLabel}</SortTh>
                {plan.communicationLabel && <SortTh by={sort} id="communication">{plan.communicationLabel}</SortTh>}
                <SortTh by={sort} id="state">Statut</SortTh>
              </tr>
            </thead>
            <tbody>
              {sort.rows.map((r) => (
                <tr key={r.id} data-item-ref={r.ref} data-late={r.late ? 'true' : 'false'}>
                  <td className="ref">{r.ref}</td>
                  <td>
                    <button type="button" className="link-button" aria-label={`${r.title} (${r.ref}) — ouvrir la fiche`} onClick={() => ctx.openItem(r.id)}>
                      {r.title}
                    </button>
                  </td>
                  <td data-audience={r.audience.status}>
                    {r.audience.status === 'found' ? (
                      <button type="button" className="link-button" aria-label={`${r.audience.title} (${r.audience.ref}) — ouvrir la fiche`} onClick={() => ctx.openItem((r.audience as { id: string }).id)}>
                        {r.audience.title}
                      </button>
                    ) : r.audience.status === 'missing' ? (
                      <span className="comm-plan-mention">{isCopy(ctx.project) ? 'partie prenante introuvable (supprimée, ou absente de cette copie)' : 'partie prenante introuvable (supprimée)'}</span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    {r.due ? formatDateFr(r.due) : <span className="muted">—</span>}
                    {r.late && <> <Badge tone="late">En retard</Badge></>}
                  </td>
                  {plan.communicationLabel && (
                    <td>
                      <CommunicationCell row={r} onOpen={onOpen} />
                    </td>
                  )}
                  <td>
                    <StateBadge workflow={workflow} state={r.state} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <NewLineDialog type={type} config={config} ctx={ctx} communications={communications} onClose={() => setCreating(false)} />}
    </section>
  );
}
