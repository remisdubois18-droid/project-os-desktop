/**
 * Remplir un champ avec l'assistant, et annuler (chantier IA-ANON, étape 3 ; UC-41). Deux composants :
 * - `AssistantFillPanel`, dans la fiche d'un élément (emplacement `itemFieldMarks`) : les marques « rempli par
 *   l'assistant » de l'élément avec « Annuler », et le geste de remplissage (champ, connexion — une connexion de ce
 *   poste d'abord —, consigne, **aperçu du texte exact**, confirmation) ;
 * - `AssistantFillMarks`, dans le panneau de l'assistant Projet : les marques du projet, avec « Annuler » ;
 * - `FieldFillMark` (relance 1, I6), **à côté de chaque champ** de la fiche (`itemFieldMarks.renderField`) : « Rempli
 *   par l'assistant » tant que le champ porte la valeur écrite par l'assistant, avec « Annuler ». Les marques sont lues
 *   une seule fois par le panneau et partagées ici (petit magasin en mémoire, aucune valeur de champ).
 * Fiche avec des modifications non enregistrées : l'aperçu, le remplissage et l'annulation sont bloqués, et l'écran le dit.
 * L'IA est facultative : sans connexion accordée à l'assistant Projet et sans marque, rien n'est affiché. Aucune valeur
 * de champ n'est gardée ici : la valeur d'avant est celle de l'historique de l'élément.
 */
import { ProcessingPlace } from '../../components/processing-place';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { FillMark, FillPreview } from '../../../core/contracts/api/assistantFill';
import type { ProviderConfig } from '../../../core/contracts/api/providers';
import { consentAssistants } from '../../../core/providers/consent';
import { localFirst } from '../../../core/providers/local-first';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import type { ItemFieldMarksContext } from '../types';
import { FILL_FIELD_MARK, FILL_INTRO, FILL_MARKS_TITLE, FILL_NO_LONGER, FILL_TITLE, FILL_UNSAVED_BLOCK, fillableFields, fillMarkText, LOCAL_TITLE, MASKED_TITLE, sentTextOf } from './anonymize-texts';
import { SentText } from './SentText';

/** Connexions d'assistant activées dont l'accord nomme l'assistant « Projet » (accord demandé pour le remplissage). */
export function fillConnections(configs: readonly ProviderConfig[]): ProviderConfig[] {
  return configs.filter((c) => c.enabled && c.capability !== 'transcription' && consentAssistants(c.consent).includes('project'));
}

function useGuarded() {
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const run = async (fn: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return { run, error, busy };
}

/* Marques de la fiche ouverte, partagées entre le panneau (qui les lit) et les marques posées à côté des champs. */
interface ItemMarks {
  marks: readonly FillMark[];
  reload: () => void;
}
const NO_MARKS: ItemMarks = { marks: [], reload: () => undefined };
const itemMarks = new Map<string, ItemMarks>();
const listeners = new Set<() => void>();
function publishItemMarks(itemId: string, value: ItemMarks | null): void {
  if (value) itemMarks.set(itemId, value);
  else itemMarks.delete(itemId);
  for (const l of listeners) l();
}
function useItemMarks(itemId: string): ItemMarks {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => itemMarks.get(itemId) ?? NO_MARKS,
    () => NO_MARKS,
  );
}

/** Marque à montrer à côté d'un champ : la plus récente, seulement si le champ porte encore la valeur écrite par l'assistant. */
export function fieldMarkOf(marks: readonly FillMark[], fieldKey: string): FillMark | null {
  const latest = marks.find((m) => m.fieldKey === fieldKey);
  return latest && latest.undoneAt === null && latest.undoable ? latest : null;
}

/** Marque à côté d'un champ (jamais une valeur) ; rien si le champ n'a pas été rempli par l'assistant ou a changé depuis. */
export function FieldFillMarkView({ mark, fieldKey, busy, dirty, onUndo }: { mark: FillMark | null; fieldKey: string; busy: boolean; dirty: boolean; onUndo: (m: FillMark) => void }) {
  if (!mark) return null;
  return (
    <p className="small muted" data-field-fill-mark={fieldKey}>
      <strong>{FILL_FIELD_MARK}</strong> ({mark.configLabel}, {mark.destination}) le {formatDateTime(mark.at)}.{' '}
      <Button disabled={busy || dirty} onClick={() => onUndo(mark)} aria-label={`Annuler le remplissage du champ « ${mark.fieldLabel} »`} title={dirty ? FILL_UNSAVED_BLOCK : undefined}>
        Annuler
      </Button>
    </p>
  );
}

/** Marque d'un champ de la fiche, branchée sur les marques lues par le panneau de la même fiche. */
export function FieldFillMark({ ctx }: { ctx: ItemFieldMarksContext & { fieldKey: string } }) {
  const shared = useItemMarks(ctx.item.id);
  const { run, error, busy } = useGuarded();
  const mark = fieldMarkOf(shared.marks, ctx.fieldKey);
  return (
    <>
      <FieldFillMarkView
        mark={mark}
        fieldKey={ctx.fieldKey}
        busy={busy}
        dirty={ctx.dirty === true}
        onUndo={(m) =>
          run(async () => {
            try {
              await call('assistantFill.undo', { id: m.id, itemId: m.itemId });
            } finally {
              shared.reload();
            }
          })
        }
      />
      <ErrorBanner error={error} />
    </>
  );
}

/** Bouton d'un geste qui écrit dans l'élément : désactivé, avec un message clair, tant que la fiche a des modifications non enregistrées. */
export function FillSendButton({ dirty, disabled, onClick, variant, children }: { dirty: boolean; disabled: boolean; onClick: () => void; variant?: 'primary'; children: ReactNode }) {
  return (
    <>
      {dirty && (
        <p className="banner banner-error small" role="alert" data-fill-unsaved>
          {FILL_UNSAVED_BLOCK}
        </p>
      )}
      <Button {...(variant ? { variant } : {})} disabled={disabled || dirty} onClick={onClick}>
        {children}
      </Button>
    </>
  );
}

/** Liste des marques, avec « Annuler » ; `refOf` donne la référence de l'élément quand la liste couvre un projet. */
export function FillMarksList({ marks, busy, onUndo, refOf }: { marks: readonly FillMark[]; busy: boolean; onUndo: (m: FillMark) => void; refOf?: (itemId: string) => string | null }) {
  return (
    <ul className="small" data-fill-marks>
      {marks.map((m) => (
        <li key={m.id} data-fill-mark={m.fieldKey} data-fill-state={m.undoneAt ? 'annule' : m.undoable ? 'annulable' : 'modifie'}>
          {fillMarkText(m, refOf?.(m.itemId))} — {formatDateTime(m.at)}.{' '}
          {m.undoneAt ? (
            <span className="muted">Annulé le {formatDateTime(m.undoneAt)}.</span>
          ) : m.undoable ? (
            <Button disabled={busy} onClick={() => onUndo(m)} aria-label={`Annuler le remplissage du champ « ${m.fieldLabel} »`}>
              Annuler
            </Button>
          ) : (
            <span className="muted">({FILL_NO_LONGER})</span>
          )}
        </li>
      ))}
    </ul>
  );
}

const readMarks = (projectId: string, itemId?: string): Promise<FillMark[]> => call('assistantFill.marks', itemId ? { projectId, itemId } : { projectId });

/** Dit une lecture des marques en échec, jamais « aucun champ rempli ». */
const MarksUnread = () => <p className="small providers-error">Les champs remplis par l’assistant n’ont pas pu être lus.</p>;

/** Marques du projet, dans le panneau de l'assistant Projet ; rien si aucun champ n'a été rempli. */
export function AssistantFillMarks({ projectId, refOf }: { projectId: string; refOf: (itemId: string) => string | null }) {
  const marks = useQuery(() => readMarks(projectId), [projectId], (n) => n.some((x) => x.entityKind === 'item'));
  const { run, error, busy } = useGuarded();
  if (marks.error && !marks.data) return <MarksUnread />;
  if (!marks.data || marks.data.length === 0) return null;
  return (
    <div data-fill-marks-project>
      <h3>{FILL_MARKS_TITLE}</h3>
      <ErrorBanner error={error} />
      <FillMarksList
        marks={marks.data}
        busy={busy}
        refOf={refOf}
        onUndo={(m) =>
          run(async () => {
            try {
              await call('assistantFill.undo', { id: m.id, itemId: m.itemId });
            } finally {
              marks.reload();
            }
          })
        }
      />
    </div>
  );
}

export function AssistantFillPanel({ ctx }: { ctx: ItemFieldMarksContext }) {
  const uid = useId();
  const { item, type, projectId } = ctx;
  // Lecture en échec : pas de formulaire (l'assistant est facultatif), et l'encart de la fiche le dit.
  const configs = useQuery(() => call('providers.list', {}), [projectId], () => false);
  const marks = useQuery(() => readMarks(projectId, item.id), [item.id, item.rev], () => false);
  const fields = fillableFields(type.fields);
  const connections = fillConnections(configs.data ?? []);
  const [fieldKey, setFieldKey] = useState('');
  const [configId, setConfigId] = useState('');
  const [instruction, setInstruction] = useState('');
  const [preview, setPreview] = useState<FillPreview | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const { run, error, busy } = useGuarded();
  const dirty = ctx.dirty === true;
  // Les marques lues ici servent aussi aux marques posées à côté des champs de la même fiche.
  const reloadMarks = marks.reload;
  useEffect(() => {
    publishItemMarks(item.id, { marks: marks.data ?? [], reload: reloadMarks });
    return () => publishItemMarks(item.id, null);
  }, [item.id, marks.data, reloadMarks]);

  const canFill = connections.length > 0 && fields.length > 0 && !item.deletedAt;
  const listed = marks.data ?? [];
  // IA facultative : sans connexion accordée et sans marque, la fiche reste comme avant.
  if (!canFill && listed.length === 0 && !marks.error) return null;
  const chosenField = fields.find((f) => f.key === fieldKey) ?? fields[0];
  const chosen = connections.find((c) => c.id === configId) ?? localFirst(connections);
  const input = chosen && chosenField ? { configId: chosen.id, itemId: item.id, fieldKey: chosenField.key, ...(instruction.trim() ? { instruction: instruction.trim() } : {}) } : null;

  return (
    <section data-assistant-fill>
      <h3>{FILL_MARKS_TITLE}</h3>
      {marks.error && listed.length === 0 ? (
        <MarksUnread />
      ) : listed.length === 0 ? (
        <p className="muted small">Aucun champ de cet élément n’a été rempli par l’assistant.</p>
      ) : (
        <FillMarksList
          marks={listed}
          busy={busy || dirty}
          onUndo={(m) =>
            run(async () => {
              try {
                await call('assistantFill.undo', { id: m.id, itemId: m.itemId });
              } finally {
                marks.reload();
              }
            })
          }
        />
      )}
      {dirty && listed.some((m) => m.undoable) && (
        <p className="muted small" data-fill-undo-unsaved>
          {FILL_UNSAVED_BLOCK}
        </p>
      )}
      <ErrorBanner error={error} />
      {failure && (
        <p className="banner banner-error" role="alert" data-fill-failed>
          {failure}
        </p>
      )}
      {warning && (
        <p className="banner banner-warning" role="alert" data-fill-cut>
          {warning}
        </p>
      )}
      {canFill && (
        <details className="providers-details" data-fill-form>
          <summary>{FILL_TITLE}</summary>
          <p className="muted small">{FILL_INTRO}</p>
          <FormField label="Champ à remplir" htmlFor={`${uid}-field`}>
            <select
              id={`${uid}-field`}
              value={chosenField?.key ?? ''}
              onChange={(e) => {
                setFieldKey(e.target.value);
                setPreview(null);
              }}
            >
              {fields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Connexion de l’assistant" htmlFor={`${uid}-config`}>
            <select
              id={`${uid}-config`}
              value={chosen?.id ?? ''}
              onChange={(e) => {
                setConfigId(e.target.value);
                setPreview(null);
              }}
            >
              {connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} — {c.model} ({c.destination})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Consigne (facultative)" htmlFor={`${uid}-instruction`} hint="Elle part avec la demande, masquée comme le reste pour une connexion en ligne.">
            <input
              id={`${uid}-instruction`}
              type="text"
              maxLength={1000}
              value={instruction}
              onChange={(e) => {
                setInstruction(e.target.value);
                setPreview(null);
              }}
            />
          </FormField>
          <FillSendButton
            dirty={dirty}
            disabled={busy || !input}
            onClick={() =>
              run(async () => {
                setFailure(null);
                setWarning(null);
                setPreview(await call('assistantFill.preview', input!));
              })
            }
          >
            Voir ce qui serait envoyé
          </FillSendButton>
          {preview && (
            <div className="providers-preview" aria-label="Données envoyées pour remplir le champ" data-fill-preview>
              <p>
                Destination : <strong>{preview.config.destination}</strong> — {preview.config.providerLabel}, modèle « {preview.config.model} ».{' '}
                {preview.config.sendsOutside ? 'Les données quittent ce poste.' : 'Les données restent sur ce poste.'}
              </p>
              <ProcessingPlace provider={preview.config.providerLabel} sendsOutside={preview.config.sendsOutside} destination={preview.config.destination} />
              <strong className="small">{preview.config.sendsOutside ? MASKED_TITLE : LOCAL_TITLE}</strong>
              <SentText text={sentTextOf(preview.request.body) ?? preview.request.body} outside={preview.config.sendsOutside} />
              <ul className="small muted">
                {preview.notices.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              <details>
                <summary>Contenu exact de la requête</summary>
                <pre className="providers-pre">{preview.request.body}</pre>
              </details>
              <FillSendButton
                variant="primary"
                dirty={dirty}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const sent = preview;
                    // L'aperçu est consommé quoi qu'il arrive : un nouvel envoi exige un nouvel aperçu.
                    setPreview(null);
                    try {
                      const r = await call('assistantFill.fill', { ...input!, fingerprint: sent.fingerprint });
                      setFailure(r.error);
                      setWarning(r.warning ?? null);
                    } finally {
                      marks.reload();
                    }
                  })
                }
              >
                {busy ? 'Envoi en cours…' : `Remplir « ${preview.field.label} »`}
              </FillSendButton>
            </div>
          )}
        </details>
      )}
    </section>
  );
}
