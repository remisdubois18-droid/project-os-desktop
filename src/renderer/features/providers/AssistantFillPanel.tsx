/**
 * Remplir un champ avec l'assistant, et annuler (chantier IA-ANON, étape 3 ; UC-41). Deux composants :
 * - `AssistantFillPanel`, dans la fiche d'un élément (emplacement `itemFieldMarks`) : les marques « rempli par
 *   l'assistant » de l'élément avec « Annuler », et le geste de remplissage (champ, connexion — une connexion de ce
 *   poste d'abord —, consigne, **aperçu du texte exact**, confirmation) ;
 * - `AssistantFillMarks`, dans le panneau de l'assistant Projet : les marques du projet, avec « Annuler ».
 * L'IA est facultative : sans connexion accordée à l'assistant Projet et sans marque, rien n'est affiché. Aucune valeur
 * de champ n'est gardée ici : la valeur d'avant est celle de l'historique de l'élément.
 */
import { useId, useRef, useState } from 'react';
import type { FillMark, FillPreview } from '../../../core/contracts/api/assistantFill';
import type { ProviderConfig } from '../../../core/contracts/api/providers';
import { consentAssistants } from '../../../core/providers/consent';
import { localFirst } from '../../../core/providers/local-first';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import type { ItemFieldMarksContext } from '../types';
import { FILL_INTRO, FILL_MARKS_TITLE, FILL_NO_LONGER, FILL_TITLE, FILL_UNSAVED_HINT, fillableFields, fillMarkText, LOCAL_TITLE, MASKED_TITLE, sentTextOf } from './anonymize-texts';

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

/** Marques du projet, dans le panneau de l'assistant Projet ; rien si aucun champ n'a été rempli. */
export function AssistantFillMarks({ projectId, refOf }: { projectId: string; refOf: (itemId: string) => string | null }) {
  const marks = useQuery(() => call('assistantFill.marks', { projectId }).catch(() => [] as FillMark[]), [projectId], (n) => n.some((x) => x.entityKind === 'item'));
  const { run, error, busy } = useGuarded();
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
  const configs = useQuery(() => call('providers.list', {}).catch(() => [] as ProviderConfig[]), [], () => false);
  const marks = useQuery(() => call('assistantFill.marks', { projectId, itemId: item.id }).catch(() => [] as FillMark[]), [item.id, item.rev], () => false);
  const fields = fillableFields(type.fields);
  const connections = fillConnections(configs.data ?? []);
  const [fieldKey, setFieldKey] = useState('');
  const [configId, setConfigId] = useState('');
  const [instruction, setInstruction] = useState('');
  const [preview, setPreview] = useState<FillPreview | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const { run, error, busy } = useGuarded();

  const canFill = connections.length > 0 && fields.length > 0 && !item.deletedAt;
  const listed = marks.data ?? [];
  // IA facultative : sans connexion accordée et sans marque, la fiche reste comme avant.
  if (!canFill && listed.length === 0) return null;
  const chosenField = fields.find((f) => f.key === fieldKey) ?? fields[0];
  const chosen = connections.find((c) => c.id === configId) ?? localFirst(connections);
  const input = chosen && chosenField ? { configId: chosen.id, itemId: item.id, fieldKey: chosenField.key, ...(instruction.trim() ? { instruction: instruction.trim() } : {}) } : null;

  return (
    <section data-assistant-fill>
      <h3>{FILL_MARKS_TITLE}</h3>
      {listed.length === 0 ? (
        <p className="muted small">Aucun champ de cet élément n’a été rempli par l’assistant.</p>
      ) : (
        <FillMarksList
          marks={listed}
          busy={busy}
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
      <ErrorBanner error={error} />
      {failure && (
        <p className="banner banner-error" role="alert" data-fill-failed>
          {failure}
        </p>
      )}
      {canFill && (
        <details className="providers-details" data-fill-form>
          <summary>{FILL_TITLE}</summary>
          <p className="muted small">
            {FILL_INTRO} {FILL_UNSAVED_HINT}
          </p>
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
          <Button
            disabled={busy || !input}
            onClick={() =>
              run(async () => {
                setFailure(null);
                setPreview(await call('assistantFill.preview', input!));
              })
            }
          >
            Voir ce qui serait envoyé
          </Button>
          {preview && (
            <div className="providers-preview" aria-label="Données envoyées pour remplir le champ" data-fill-preview>
              <p>
                Destination : <strong>{preview.config.destination}</strong> — {preview.config.providerLabel}, modèle « {preview.config.model} ».{' '}
                {preview.config.sendsOutside ? 'Les données quittent ce poste.' : 'Les données restent sur ce poste.'}
              </p>
              <strong className="small">{preview.config.sendsOutside ? MASKED_TITLE : LOCAL_TITLE}</strong>
              <div className="providers-pre" data-sent-text tabIndex={0} role="group" aria-label={preview.config.sendsOutside ? MASKED_TITLE : LOCAL_TITLE}>
                {sentTextOf(preview.request.body) ?? preview.request.body}
              </div>
              <ul className="small muted">
                {preview.notices.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              <details>
                <summary>Contenu exact de la requête</summary>
                <pre className="providers-pre">{preview.request.body}</pre>
              </details>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const sent = preview;
                    // L'aperçu est consommé quoi qu'il arrive : un nouvel envoi exige un nouvel aperçu.
                    setPreview(null);
                    try {
                      const r = await call('assistantFill.fill', { ...input!, fingerprint: sent.fingerprint });
                      setFailure(r.error);
                    } finally {
                      marks.reload();
                    }
                  })
                }
              >
                {busy ? 'Envoi en cours…' : `Remplir « ${preview.field.label} »`}
              </Button>
            </div>
          )}
        </details>
      )}
    </section>
  );
}
