/**
 * Formulaires à faire remplir par quelqu'un qui n'a pas Project OS (D-702 à D-704) : ceux d'un projet, ou ceux des demandes (`projectId` nul).
 * On règle un formulaire, on l'enregistre pour l'envoyer, puis on importe la réponse, que l'on relit avant de la classer.
 */
import { formatDayOf } from '../dates';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { FiledAnswer, FormRecord, FormResponsePreview } from '../../../core/contracts/api/forms';
import type { Item } from '../../../core/contracts/entities';
import type { FieldDef, ObjectTypeDef } from '../../../core/contracts/method';
import { REQUEST_SLOTS, type FormDefinition } from '../../../core/forms';
import { SURVEY_RESPONSE_EXTENSION } from '../../../core/surveys';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { ReadFailed } from '../query-state';
import { plural } from '../text';
import { askConfirm } from '../confirm-dialog';
import { useToast } from '../toast';
import { useAsked } from '../use-asked';
import { Button, Modal, Spinner } from '../ui';
import { PROPOSE_ENTRY, useHasAssistant } from '../ai-propose/use-proposal';
import { newFormSubject } from '../../../core/contracts/api/ui';
import { SAME_AS_SAVED, WaitingDrafts, type DraftCopy } from '../draft-copy';
import { FormEditor, keptForm, startOf } from './FormEditor';
import { ProposeFormDialog } from './ProposeFormDialog';
import { ResponseReview } from './ResponseReview';
import { SendForm } from './SendForm';
import { isLinkField } from '../../../core/domain/link-fields';
import './forms.css';

/** Réponse à un formulaire : fichier de la page, ou classeur rempli. */
export const RESPONSE_FILTER = [{ name: 'Réponse à un formulaire', extensions: [SURVEY_RESPONSE_EXTENSION, 'xlsx'] }];

type Open = { kind: 'edit'; form: FormRecord | null; start: FormDefinition; proposed?: readonly string[]; resumed?: { id: string; subjectId: string } } | { kind: 'describe' } | { kind: 'send'; form: FormRecord } | { kind: 'review'; preview: FormResponsePreview; filePath: string; definition: FormDefinition };

export function FormsPanel({
  projectId,
  types = [],
  items = [],
  writable = true,
  removable = writable,
  canFile = true,
  startNew = false,
  show = null,
  actions,
  onMade,
  onMerge,
}: {
  projectId: string | null;
  /** Types d'élément que la personne peut créer ici ; vide pour les demandes. */
  types?: readonly ObjectTypeDef[];
  items?: readonly Item[];
  /** Peut régler et envoyer un formulaire. */
  writable?: boolean;
  removable?: boolean;
  /** Peut classer une réponse. */
  canFile?: boolean;
  /** Ouvre un nouveau formulaire dès l'arrivée (accueil du Studio). Pour les demandes seulement. */
  startNew?: boolean;
  /** Formulaire trouvé par la recherche : sa ligne vient à l'écran (D-1380). */
  show?: string | null | undefined;
  /** Pose les boutons de tête ailleurs que sur la page (en-tête du projet). */
  actions?: (buttons: ReactNode, empty: boolean) => ReactNode;
  onMade: (id: string) => void;
  /** Compare deux fiches nées de la même réponse, pour les fusionner ; `undefined` : la personne ne le peut pas. */
  onMerge?: (pair: readonly [string, string], done: () => void) => (() => void) | undefined;
}) {
  const toast = useToast();
  const [open, setOpen] = useState<Open | null>(() => {
    const start = startNew && projectId === null ? startOf({ kind: 'request' }, []) : null;
    return start && { kind: 'edit', form: null, start };
  });
  const busy = useRef(false);
  const hasAssistant = useHasAssistant();
  const q = useQuery<FormRecord[]>(() => call('form.list', { projectId }), [projectId], (notices) => notices.some((n) => n.entityKind === 'form' || n.entityKind === 'item'));
  const request = projectId === null;
  const typeOf = (d: FormDefinition | null): ObjectTypeDef | undefined => (d?.target.kind === 'item' ? types.find((t) => t.key === (d.target as { typeKey: string }).typeKey) : undefined);
  const kindOf = (d: FormDefinition): string => (request ? REQUEST_SLOTS.label : (typeOf(d)?.label ?? 'Élément'));
  const close = () => setOpen(null);
  const asked = useMemo(() => (show ? { id: show } : null), [show]);
  useAsked(asked, q.data !== undefined, ({ id }) => {
    const line = document.querySelector<HTMLElement>(`.forms-row[data-form-id="${CSS.escape(id)}"]`);
    line?.scrollIntoView({ block: 'center' });
    line?.focus({ preventScroll: true });
  });

  const attempt = async (what: string, run: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await run();
    } catch (e) {
      const { message, issues } = toApiError(e);
      toast.error(what, [message, ...issues.map((i) => i.message)]);
    } finally {
      busy.current = false;
    }
  };
  const create = () => {
    const start = request ? startOf({ kind: 'request' }, []) : types[0] && startOf({ kind: 'item', typeKey: (types.find((t) => t.traits.includes('risk')) ?? types[0]).key }, types);
    if (start) setOpen({ kind: 'edit', form: null, start });
  };
  /** Déjà envoyé entre-temps, un formulaire ne se modifie plus : le brouillon continue dans une copie. */
  const resume = (form: FormRecord | null) => (kept: DraftCopy) => {
    const start = keptForm(kept, types);
    if (form && JSON.stringify(start) === JSON.stringify(form.definition)) return SAME_AS_SAVED;
    setOpen({ kind: 'edit', form: form?.sentAt ? null : form, start, resumed: { id: kept.id, subjectId: kept.subjectId } });
  };
  const importResponse = () =>
    attempt('La réponse n’a pas pu être lue.', async () => {
      const filePath = await call('shell.chooseFile', { title: 'Choisir la réponse reçue', filters: RESPONSE_FILTER });
      if (!filePath) return;
      const read = () => call('form.readResponse', { projectId, filePath });
      const preview = await read().catch(async (e: unknown) => {
        const { details, message } = toApiError(e);
        const removed = details as { reason?: string; formId?: string } | undefined;
        if (removed?.reason !== 'form_removed' || !writable) throw e;
        if (!(await askConfirm({ title: 'Remettre le formulaire ?', message, confirmLabel: 'Remettre le formulaire', cancelLabel: 'Annuler', danger: false }))) return null;
        await call('form.restore', { id: removed.formId! });
        return read();
      });
      if (!preview) return;
      const definition = (await call('form.list', { projectId })).find((f) => f.id === preview.formId)?.definition;
      if (definition) setOpen({ kind: 'review', preview, filePath, definition });
    });
  const remove = (f: FormRecord) =>
    attempt('Le formulaire n’a pas pu être supprimé.', async () => {
      if (f.sentAt && !(await askConfirm({ title: `Supprimer « ${f.title} » ?`, message: 'Il a déjà été enregistré pour l’envoi. Si une réponse revient, Project OS proposera de le remettre.', confirmLabel: 'Supprimer', cancelLabel: 'Annuler' }))) return;
      await call('form.remove', { id: f.id, rev: f.rev });
      const undo = () => void attempt('Le formulaire n’a pas pu être remis.', async () => void (await call('form.restore', { id: f.id })));
      toast.success('Formulaire supprimé', { actions: [{ label: 'Annuler', run: undo }] });
    });
  const references = (def: FieldDef) => (isLinkField(def) ? items.filter((i) => i.typeKey === def.refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` })) : []);

  const forms = q.data;
  if (!forms) return q.failed ? <ReadFailed what="les formulaires" error={q.error!} onRetry={q.reload} /> : <Spinner />;
  const buttons = (
    <>
      {canFile && forms.length > 0 && <Button onClick={() => void importResponse()}>Importer une réponse</Button>}
      {writable && hasAssistant && (request || types.length > 0) && <Button onClick={() => setOpen({ kind: 'describe' })}>{PROPOSE_ENTRY}</Button>}
      {writable && (request || types.length > 0) && (
        <Button {...(actions ? { variant: 'primary' as const, 'data-shortcut': 'new', 'aria-keyshortcuts': 'Control+N' } : {})} onClick={create}>
          Nouveau formulaire
        </Button>
      )}
    </>
  );

  return (
    <>
      <div className="forms-panel" data-testid="forms">
        <p className="muted">
          Pour quelqu’un qui n’a pas Project OS : il remplit une page ou un classeur Excel et vous renvoie sa réponse. {request ? 'Vous la relisez, puis elle devient une demande. Pour un risque ou une action, ouvrez « Formulaires » dans le projet.' : 'Vous la relisez, puis elle rejoint le projet.'}
        </p>
        {q.failed && <ReadFailed what="les formulaires" error={q.error!} onRetry={q.reload} stale />}
        {writable && <WaitingDrafts kind="form" subjectId={newFormSubject(projectId)} onResume={resume(null)} />}
        {actions ? actions(buttons, forms.length === 0) : <div className="forms-buttons">{buttons}</div>}
        {forms.length > 0 && (
          <ul className="forms-list" aria-label="Formulaires">
            {forms.map((f) => {
              const def = f.definition;
              return (
                <li key={f.id} className={f.id === show ? 'forms-row is-found' : 'forms-row'} data-form={f.title} data-form-id={f.id} tabIndex={f.id === show ? -1 : undefined}>
                  <div className="forms-body">
                    <strong>{f.title}</strong>
                    <span className="small muted">
                      {[def && `Crée : ${kindOf(def).toLowerCase()}`, f.sentAt ? `enregistré pour l’envoi le ${formatDayOf(f.sentAt)}` : 'pas encore envoyé', plural(f.received, 'réponse classée', 'réponses classées', 'aucune réponse classée')].filter(Boolean).join(' · ')}
                    </span>
                    {f.problem && <span className="forms-problem">{f.problem}</span>}
                    {f.twins.map((group) => {
                      const [one, two] = group as [FiledAnswer, FiledAnswer];
                      const merge = onMerge?.([one.id, two.id], q.reload);
                      return (
                        <div key={one.id} className="banner banner-warning" role="status" data-testid="forms-twin">
                          La même réponse a été classée par plusieurs personnes :{' '}
                          {group.map((a, n) => (
                            <span key={a.id}>
                              {n > 0 && (n === group.length - 1 ? ' et ' : ', ')}
                              <button type="button" className="link-button" onClick={() => onMade(a.id)}>
                                {a.ref}
                              </button>{' '}
                              par {a.by}
                            </span>
                          ))}
                          .{' '}
                          {merge && (
                            <Button size="sm" aria-label={`Fusionner ${one.ref} et ${two.ref}`} onClick={merge}>
                              Fusionner les deux…
                            </Button>
                          )}
                        </div>
                      );
                    })}
                    {writable && <WaitingDrafts kind="form" subjectId={f.id} latestVersion={f.rev} onResume={resume(f)} />}
                  </div>
                  {writable && (
                    <div className="forms-gestures">
                      {def && !f.problem && (
                        <>
                          <Button size="sm" aria-label={`Envoyer : ${f.title}`} onClick={() => setOpen({ kind: 'send', form: f })}>
                            Envoyer
                          </Button>
                          {f.sentAt ? (
                            <Button size="sm" variant="ghost" aria-label={`Copier : ${f.title}`} title="Déjà envoyé, il ne se modifie plus : la copie se modifie." onClick={() => setOpen({ kind: 'edit', form: null, start: def })}>
                              Copier
                            </Button>
                          ) : (
                            <Button size="sm" variant="ghost" aria-label={`Modifier : ${f.title}`} onClick={() => setOpen({ kind: 'edit', form: f, start: def })}>
                              Modifier
                            </Button>
                          )}
                        </>
                      )}
                      {removable && (
                        <Button size="sm" variant="ghost" aria-label={`Supprimer : ${f.title}`} onClick={() => void remove(f)}>
                          Supprimer
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {open?.kind === 'edit' && (
        <FormEditor
          projectId={projectId}
          types={types}
          form={open.form}
          start={open.start}
          proposed={open.proposed}
          resumed={open.resumed}
          onClose={close}
          onSaved={() => {
            close();
            q.reload();
            toast.success('Formulaire enregistré');
          }}
        />
      )}
      {open?.kind === 'describe' && <ProposeFormDialog projectId={projectId} types={types} onClose={close} onPick={(start, proposed) => setOpen({ kind: 'edit', form: null, start, proposed })} />}
      {open?.kind === 'send' && open.form.definition && (
        <Modal title={`Envoyer « ${open.form.title} »`} onClose={close} footer={<Button onClick={close}>Fermer</Button>}>
          <SendForm questionnaire={open.form.definition.questionnaire} write={(kind, target) => call('form.exportFile', { id: open.form.id, kind, ...target })} onWritten={q.reload} />
          <p className="small muted">Une fois enregistré pour l’envoi, le formulaire ne se modifie plus. Vous pourrez le copier.</p>
        </Modal>
      )}
      {open?.kind === 'review' && (
        <ResponseReview
          preview={open.preview}
          filePath={open.filePath}
          kind={kindOf(open.definition)}
          fields={request ? REQUEST_SLOTS.fields : (typeOf(open.definition)?.fields ?? [])}
          references={references}
          onClose={close}
          onDone={(made) => {
            close();
            q.reload();
            toast.success(`${made.ref} créé à partir de la réponse`);
            onMade(made.id);
          }}
        />
      )}
    </>
  );
}
