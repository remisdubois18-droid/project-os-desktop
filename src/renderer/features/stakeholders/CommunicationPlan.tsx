/**
 * Chantier BAO-12 — plan de communication d'un projet. Une ligne = un élément du type que le bloc désigne, avec une échéance :
 * les rappels existants la montrent sans rien changer (« Échéances proches », puis « En retard »). Calcul par la règle pure
 * `computeCommunicationPlan` sur `ctx.items`.
 *
 * Les communications du projet (module Communications, COM-1a) sont lues **sans trace** par `callIfAllowed` pour proposer leur
 * titre ; ce module n'importe pas celui des communications : « Ouvrir les communications » passe par `ctx.showTab`. Une
 * communication renommée, archivée ou en double est signalée, jamais devinée. L'application n'envoie rien.
 */
import { useMemo, useState } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
import { projectWritable } from '../../../core/domain/project-writable';
import { computeCommunicationPlan, creationOffer, type PlanCommunication, type PlanRow, type StakeholdersConfig } from '../../../core/stakeholders';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { Button, FormField, Modal, Spinner } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { CreationNotice, useCreationRight } from './creation-right';

function CommunicationCell({ row, ctx }: { row: PlanRow; ctx: ProjectContext }) {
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
            ? 'communications du projet non lues (droit absent)'
            : null;
  return (
    <span data-communication={c.status}>
      {c.title}
      {note && <span className="stk-mention">{note}</span>}
      {c.status === 'found' && (
        <>
          {' '}
          <button type="button" className="link-button small" aria-label={`Ouvrir les communications (pour « ${c.title} »)`} onClick={() => ctx.showTab('communications')}>
            Ouvrir les communications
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
      title={`Nouvel élément : ${type.label}`}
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
        data-stk="nouvelle-ligne"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <FormField label={audienceField?.label ?? 'Destinataire'} htmlFor="stk-plan-audience" hint={stakeholders.length === 0 ? 'Aucune partie prenante : ajoutez-en dans « Registre et carte ».' : undefined}>
          <select id="stk-plan-audience" value={audience} onChange={(e) => setAudience(e.target.value)} data-autofocus>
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
            htmlFor="stk-plan-communication"
            hint={
              communications === null
                ? 'Les communications du projet ne sont pas lues avec vos droits : vous pourrez écrire le titre dans la fiche.'
                : live.length === 0
                  ? 'Aucune communication dans ce projet : préparez-en une dans l’onglet « Communications ».'
                  : 'Une communication du projet (onglet « Communications »). Le plan garde son titre.'
            }
          >
            <select id="stk-plan-communication" value={communication} onChange={(e) => setCommunication(e.target.value)}>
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
          <FormField label={type.fields.find((f) => f.key === dueKey)?.label ?? 'Échéance'} htmlFor="stk-plan-due" hint="La ligne apparaîtra dans les rappels à l’approche de cette date.">
            <input id="stk-plan-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </FormField>
        )}
        <FormField label={type.titleLabel || 'Titre'} htmlFor="stk-plan-title" required hint="Proposé : le titre de la communication choisie. Modifiable.">
          <input id="stk-plan-title" type="text" value={title} maxLength={300} onChange={(e) => setTypedTitle(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}

export function CommunicationPlanView({ ctx, config }: { ctx: ProjectContext; config: StakeholdersConfig }) {
  const projectId = ctx.project.id;
  const def = ctx.method.definition;
  const [creating, setCreating] = useState(false);
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);
  // Lecture facultative, sans trace : `null` si le droit n'est pas acquis (aucun appel « pour voir »).
  const q = useQuery(() => callIfAllowed('communications.list', { projectId, includeArchived: true }, projectId), [projectId], concerns);
  const communications = useMemo<PlanCommunication[] | null>(() => (q.data ? q.data.map((c) => ({ id: c.id, title: c.title, archived: c.archived })) : null), [q.data]);
  const today = toIsoDate(new Date());
  const plan = useMemo(() => computeCommunicationPlan(def, config, ctx.items, communications, today), [def, config, ctx.items, communications, today]);
  const createRight = useCreationRight(projectId);
  if (!plan) return null;
  // Tant que les communications ne sont pas lues, rien n'est affirmé sur elles (ni « introuvable », ni « non lue »).
  if (q.loading && q.data === undefined) return <Spinner />;
  const type = def.objectTypes.find((t) => t.key === plan.typeKey)!;
  const workflow = findWorkflow(def, plan.typeKey);
  // Bouton de création selon le droit du compte (lu sans trace) : refusé → aucun bouton, et c'est dit.
  const offer = creationOffer(projectWritable(ctx.project), createRight?.permission);
  const late = plan.rows.filter((r) => r.late).length;

  return (
    <section className="stk-block" aria-labelledby="stk-plan-title-h" data-stk="plan">
      <h2 id="stk-plan-title-h">
        {type.pluralLabel} ({plan.rows.length})
      </h2>
      <div className="stk-toolbar">
        {offer.offered && (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nouvel élément : {type.label}
          </Button>
        )}
        <Button onClick={() => ctx.showTab('communications')}>Ouvrir les communications</Button>
      </div>
      <CreationNotice offer={offer} />
      <p className="small muted" data-stk="plan-avis">
        Chaque ligne ouverte qui a une échéance apparaît dans les rappels : « Échéances proches » à l’approche de la date, puis « En retard ». L’application
        n’envoie rien et ne répète aucune ligne : préparez le texte dans l’onglet « Communications », copiez-le, puis marquez la ligne comme faite.
      </p>
      {!q.loading && communications === null && (
        <p className="banner banner-warning" role="status" data-stk="plan-communications-non-lues">
          Les communications du projet ne sont pas lues avec vos droits : le plan montre les titres tels qu’ils sont écrits, sans dire s’ils existent encore.
        </p>
      )}
      {late > 0 && (
        <p role="status" data-stk="plan-retards">
          <strong>En retard : {late}.</strong>
        </p>
      )}
      {plan.rows.length === 0 ? (
        <p className="muted small">Aucune communication prévue pour l’instant.</p>
      ) : (
        <div className="table-wrap">
          <table className="table stk-register">
            <thead>
              <tr>
                <th scope="col">Réf.</th>
                <th scope="col">{type.titleLabel || 'Titre'}</th>
                <th scope="col">{plan.audienceLabel}</th>
                <th scope="col">{plan.dueLabel}</th>
                {plan.communicationLabel && <th scope="col">{plan.communicationLabel}</th>}
                <th scope="col">Statut</th>
              </tr>
            </thead>
            <tbody>
              {plan.rows.map((r) => (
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
                      <span className="stk-mention">partie prenante introuvable (supprimée, ou non lue avec vos droits)</span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    {r.due ? formatDateFr(r.due) : <span className="muted">—</span>}
                    {r.late && <span className="stk-mention">en retard</span>}
                  </td>
                  {plan.communicationLabel && (
                    <td>
                      <CommunicationCell row={r} ctx={ctx} />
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
