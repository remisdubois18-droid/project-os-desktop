/**
 * « Formule proposée par l'assistant » dans le brouillon de méthode du Studio (chantier IA-ANON, étape 5 ; UC-41 ;
 * emplacement `studioInserts`, onglet « Types d'objets »). L'écran n'envoie que la structure du type choisi (clé,
 * libellé, type de chaque champ), le champ à calculer et la consigne ; la formule rendue est validée par
 * `applyFormulaToDraft` (validation existante de la méthode) et son résultat est calculé ici par le moteur existant
 * (`formulaSamples`) sur quelques éléments lus sur ce poste — rien de cela n'est envoyé. « Appliquer au brouillon »
 * passe par `apply` : une modification ordinaire du brouillon, que seule une personne enregistre et publie.
 * L'IA est facultative : sans connexion accordée à l'assistant Administration, l'emplacement n'affiche rien.
 */
import { useId, useRef, useState } from 'react';
import type { FormulaPreview } from '../../../core/contracts/api/assistantFill';
import type { ProviderConfig } from '../../../core/contracts/api/providers';
import type { Item } from '../../../core/contracts/entities';
import type { Expression, MethodDefinition } from '../../../core/contracts/method';
import { consentAssistants } from '../../../core/providers/consent';
import { applyFormulaToDraft, formulaSamples, formulaTargets, type FormulaSample } from '../../../core/providers/formula-request';
import { localFirst } from '../../../core/providers/local-first';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { Button, ErrorBanner } from '../../components/ui';
import type { StudioDraftContext } from '../types';
import { FORMULA_APPLIED_NOTE, FORMULA_INTRO, FORMULA_NO_SAMPLE, FORMULA_TITLE, LOCAL_TITLE, MASKED_TITLE, sentTextOf } from './anonymize-texts';

/** Connexions d'assistant activées dont l'accord nomme l'assistant « Administration ». */
export function formulaConnections(configs: readonly ProviderConfig[]): ProviderConfig[] {
  return configs.filter((c) => c.enabled && c.capability !== 'transcription' && consentAssistants(c.consent).includes('administration'));
}

/** Quelques éléments du type, lus sur ce poste dans un projet de cette méthode ; vide si rien n'est lisible. Rien n'est envoyé. */
async function sampleItems(methodKey: string, typeKey: string): Promise<Item[]> {
  try {
    const projects = await call('projects.list', {});
    const project = projects.find((p) => p.methodKey === methodKey);
    return project ? (await call('items.list', { projectId: project.id, typeKeys: [typeKey] })).slice(0, 5) : [];
  } catch {
    return [];
  }
}

interface Proposal {
  expression: Expression;
  next: MethodDefinition | null;
  issues: string[];
  samples: FormulaSample[];
}

export function FormulaProposalView({ proposal, onApply }: { proposal: Proposal; onApply: () => void }) {
  return (
    <div className="packs-result" role="status" aria-live="polite" data-formula-proposal={proposal.next ? 'valide' : 'refusee'}>
      <strong className="small">Formule rendue</strong>
      <pre className="providers-pre" data-formula-json>
        {JSON.stringify(proposal.expression)}
      </pre>
      {proposal.next ? (
        <>
          <strong className="small">Résultat calculé sur ce poste</strong>
          {proposal.samples.length === 0 ? (
            <p className="muted small">{FORMULA_NO_SAMPLE}</p>
          ) : (
            <ul className="small" data-formula-samples>
              {proposal.samples.map((s) => (
                <li key={s.ref}>
                  {s.ref} — {s.title} : <strong>{s.result === null ? 'aucun résultat (valeur manquante)' : String(s.result)}</strong>
                </li>
              ))}
            </ul>
          )}
          <p className="muted small">{FORMULA_APPLIED_NOTE}</p>
          <Button variant="primary" onClick={onApply}>
            Appliquer au brouillon
          </Button>
        </>
      ) : (
        <>
          <p className="small">Cette formule est refusée par les règles de la méthode : rien n’est appliqué.</p>
          <ul className="small" data-formula-issues>
            {proposal.issues.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function FormulaByAssistant({ draft, apply }: StudioDraftContext) {
  const uid = useId();
  // Connexions lues seulement avec le droit (lecture du droit sans trace) : aucun refus inscrit au Journal pour un compte sans le groupe de l'IA.
  const configs = useQuery(() => callIfAllowed('providers.list', {}).then((c) => c ?? [], () => [] as ProviderConfig[]), [], () => false);
  const connections = formulaConnections(configs.data ?? []);
  const [typeKey, setTypeKey] = useState('');
  const [fieldKey, setFieldKey] = useState('');
  const [configId, setConfigId] = useState('');
  const [instruction, setInstruction] = useState('');
  const [preview, setPreview] = useState<FormulaPreview | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  // IA facultative : sans connexion accordée, le Studio reste comme avant.
  if (connections.length === 0) return null;

  const types = draft.objectTypes.filter((t) => formulaTargets(t.fields).length > 0);
  const type = types.find((t) => t.key === typeKey) ?? types[0];
  const targets = type ? formulaTargets(type.fields) : [];
  const target = targets.find((f) => f.key === fieldKey) ?? targets[0];
  const chosen = connections.find((c) => c.id === configId) ?? localFirst(connections);
  const input =
    type && target && chosen && instruction.trim()
      ? { configId: chosen.id, typeLabel: type.label, fields: type.fields.map((f) => ({ key: f.key, label: f.label, type: f.type })), targetKey: target.key, instruction: instruction.trim() }
      : null;
  const reset = () => {
    setPreview(null);
    setProposal(null);
    setFailure(null);
    setApplied(false);
  };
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

  return (
    <details className="providers-details" data-formula-by-assistant>
      <summary>{FORMULA_TITLE}</summary>
      <p className="muted small">{FORMULA_INTRO}</p>
      <div className="studio-label">
        <label htmlFor={`${uid}-type`}>Type d’objet</label>
        <select
          id={`${uid}-type`}
          value={type?.key ?? ''}
          onChange={(e) => {
            setTypeKey(e.target.value);
            setFieldKey('');
            reset();
          }}
        >
          {types.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <div className="studio-label">
        <label htmlFor={`${uid}-field`}>Champ à calculer</label>
        <select
          id={`${uid}-field`}
          value={target?.key ?? ''}
          onChange={(e) => {
            setFieldKey(e.target.value);
            reset();
          }}
        >
          {targets.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      <div className="studio-label">
        <label htmlFor={`${uid}-config`}>Connexion de l’assistant</label>
        <select
          id={`${uid}-config`}
          value={chosen?.id ?? ''}
          onChange={(e) => {
            setConfigId(e.target.value);
            reset();
          }}
        >
          {connections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} — {c.model} ({c.destination})
            </option>
          ))}
        </select>
      </div>
      <div className="studio-label">
        <label htmlFor={`${uid}-instruction`}>Ce que le champ doit calculer</label>
        <input
          id={`${uid}-instruction`}
          type="text"
          maxLength={1000}
          value={instruction}
          onChange={(e) => {
            setInstruction(e.target.value);
            reset();
          }}
        />
      </div>
      <ErrorBanner error={error} />
      <Button disabled={busy || !input} onClick={() => run(async () => { reset(); setPreview(await call('assistantFill.formulaPreview', input!)); })}>
        Voir ce qui serait envoyé
      </Button>
      {preview && (
        <div className="providers-preview" aria-label="Données envoyées pour la formule" data-formula-preview>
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
          <Button
            variant="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const sent = preview;
                setPreview(null);
                const r = await call('assistantFill.formula', { ...input!, fingerprint: sent.fingerprint });
                if (!r.expression) {
                  setFailure(r.error ?? 'Aucune formule proposée.');
                  return;
                }
                // Validation par les règles de la méthode, puis calcul sur ce poste : rien de plus n'est envoyé.
                const judged = applyFormulaToDraft(draft, type!.key, target!.key, r.expression);
                const fields = judged.definition?.objectTypes.find((t) => t.key === type!.key)?.fields ?? [];
                const samples = judged.definition ? formulaSamples(fields, target!.key, await sampleItems(draft.key, type!.key)) : [];
                setProposal({ expression: r.expression, next: judged.definition, issues: judged.issues, samples });
              })
            }
          >
            {busy ? 'Envoi en cours…' : `Demander la formule à ${preview.config.label}`}
          </Button>
        </div>
      )}
      {failure && (
        <p className="banner banner-error" role="alert" data-formula-failed>
          {failure}
        </p>
      )}
      {proposal && !applied && (
        <FormulaProposalView
          proposal={proposal}
          onApply={() => {
            if (proposal.next) apply(proposal.next);
            setApplied(true);
          }}
        />
      )}
      {applied && (
        <p className="banner banner-info" role="status" data-formula-applied>
          Formule appliquée au brouillon : rien n’est enregistré ni publié tant que vous ne le faites pas.
        </p>
      )}
    </details>
  );
}
