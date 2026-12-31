/**
 * Réglage d'une connexion à un fournisseur d'assistant : adresse, modèle (liste lue ou saisie explicite), matrice des
 * capacités du modèle (déclarée ou mesurée, jamais supposée), clé dans le coffre du poste, test de connexion, coûts et
 * limites saisis. Aucun appel réseau sans clic sur « Tester la connexion ».
 */
import { findProvider } from '../../../core/providers/catalog';
import { defaultLimits } from '../../../core/providers/endpoint-settings';
import { checkEndpoint } from '../../../core/providers/endpoint';
import { ProcessingPlace } from '../../components/processing-place';
import { useId, useRef, useState } from 'react';
import type { ProviderCatalogEntry, ProviderConfig, ProviderModelEntry, ProvidersCatalog, ProviderTestResult } from '../../../core/contracts/api/providers';
import { MODEL_CAPABILITY_KEYS, type ModelCapabilityKey } from '../../../core/providers/protocols';
import { call, requestVaultSetup, toApiError, type ApiError } from '../../api/client';
import { Badge, Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { badgeText, splitTechnical } from './technical';
import { VerificationPanel } from './VerificationPanel';
import { CheckSign } from '../../components/icons';
import { formatDateTime } from '../../components/dates';

export function TestSteps({ test }: { test: ProviderTestResult }) {
  return (
    <div className="providers-test" data-test-ok={test.ok ? 'oui' : 'non'}>
      <p>
        {test.ok ? <Badge tone="success">Test réussi</Badge> : <Badge tone="danger">Test échoué</Badge>}{' '}
        <span className="small muted">
          {formatDateTime(test.at)} par {test.by} · {test.durationMs} ms{!test.current ? ' · réglage modifié depuis' : ''}
        </span>
      </p>
      <ul className="providers-steps">
        {test.steps.map((s, i) => (
          <li key={i}>
            <strong><CheckSign ok={s.ok} /> {s.label}</strong> — {s.detail}
          </li>
        ))}
      </ul>
      {test.error && <p className="providers-error">{test.error}</p>}
    </div>
  );
}

function capabilityText(catalog: ProvidersCatalog, m: ProviderModelEntry, k: ModelCapabilityKey): string {
  const c = m.capabilities?.[k];
  if (!c || c.value === null || c.source === 'unknown') return 'inconnu';
  const v = typeof c.value === 'number' ? String(c.value) : c.value ? 'oui' : 'non';
  return `${v} (${catalog.capabilitySourceLabels[c.source]})`;
}

export function ProviderDialog({
  catalog,
  descriptor,
  config,
  onClose,
  onSaved,
}: {
  catalog: ProvidersCatalog;
  descriptor: ProviderCatalogEntry;
  config: ProviderConfig | null;
  onClose: () => void;
  onSaved: (c: ProviderConfig) => void;
}) {
  const uid = useId();
  const defaults = defaultLimits(findProvider(descriptor.id)!);
  const embedded = descriptor.transcriptionProtocol === 'local-sherpa';
  const [current, setCurrent] = useState<ProviderConfig | null>(config);
  const [label, setLabel] = useState(config?.label ?? descriptor.label);
  const [baseUrl, setBaseUrl] = useState(config?.baseUrl ?? descriptor.defaultBaseUrl ?? '');
  const [model, setModel] = useState(config?.model ?? '');
  const [apiVersion, setApiVersion] = useState(config?.options.apiVersion ?? '');
  const [allowInsecure, setAllowInsecure] = useState(config?.options.allowInsecure ?? false);
  const [timeoutSeconds, setTimeoutSeconds] = useState(String(config?.options.timeoutSeconds ?? ''));
  const [maxTokens, setMaxTokens] = useState(String(config?.options.maxTokens ?? ''));
  const [costNote, setCostNote] = useState(config?.options.costNote ?? '');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [test, setTest] = useState<ProviderTestResult | null>(config?.lastTest ?? null);
  const snapshot = JSON.stringify([label, baseUrl, model, apiVersion, allowInsecure, timeoutSeconds, maxTokens, costNote]);
  const savedSnapshot = useRef(snapshot);
  const dirty = snapshot !== savedSnapshot.current || key.length > 0;
  useDirtyGuard(() => snapshot !== savedSnapshot.current || key.length > 0);
  const close = () => { if (!busy) afterLeaveGuards(onClose); };
  const models = current?.options.models ?? [];
  const selected = models.find((m) => m.id === model) ?? null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const options = (c: ProviderConfig | null, extra: Partial<ProviderConfig['options']> = {}) => ({
    ...(c?.options ?? {}),
    ...(apiVersion.trim() ? { apiVersion: apiVersion.trim() } : {}),
    allowInsecure,
    ...(timeoutSeconds.trim() ? { timeoutSeconds: Number(timeoutSeconds) } : {}),
    ...(maxTokens.trim() ? { maxTokens: Number(maxTokens) } : {}),
    ...(costNote.trim() ? { costNote: costNote.trim() } : {}),
    ...extra,
  });

  const save = async (extra: Partial<ProviderConfig['options']> = {}): Promise<ProviderConfig> => {
    const opts = options(current, extra);
    if (!apiVersion.trim()) delete opts.apiVersion;
    if (!costNote.trim()) delete opts.costNote;
    if (!timeoutSeconds.trim()) delete opts.timeoutSeconds;
    if (!maxTokens.trim()) delete opts.maxTokens;
    const saved = current
      ? await call('providers.update', { id: current.id, rev: current.rev, label, baseUrl, model, options: opts })
      : await call('providers.create', { providerId: descriptor.id, label, ...(baseUrl.trim() ? { baseUrl } : {}), ...(model.trim() ? { model } : {}), options: opts });
    savedSnapshot.current = snapshot;
    setCurrent(saved);
    onSaved(saved);
    return saved;
  };

  const declare = (k: ModelCapabilityKey, v: string) =>
    run(async () => {
      if (!selected) return;
      const caps = { ...(selected.capabilities ?? {}) };
      if (v === 'unknown') delete caps[k];
      else caps[k] = { value: v === 'yes', source: 'declared-by-user' };
      await save({ models: models.map((m) => (m.id === selected.id ? { ...m, capabilities: caps } : m)) });
    });

  const addManualModel = () =>
    run(async () => {
      const id = model.trim();
      if (!id || models.some((m) => m.id === id)) {
        await save();
        return;
      }
      await save({ models: [...models, { id, label: null, source: 'manual', capabilities: {} }] });
    });

  const insecure = /^http:\/\//i.test(baseUrl.trim()) && !/^http:\/\/(localhost|127\.|\[::1\])/i.test(baseUrl.trim());

  return (
    <Modal
      title={current ? `Réglage : ${current.label}` : `Nouvelle connexion : ${descriptor.label}`}
      onClose={close}
      ownQuestion
      wide
      footer={
        <>
          <Button disabled={busy} onClick={close}>Fermer</Button>
          <Button variant="primary" disabled={busy} onClick={() => run(async () => void (await save()))}>
            Enregistrer le réglage
          </Button>
        </>
      }
    >
      <div className="providers-dialog">
        <p className="muted small">
          <Badge tone={descriptor.status === 'designed' ? 'neutral' : descriptor.status === 'verified' ? 'success' : 'info'}>{badgeText(descriptor.statusLabel)}</Badge>{' '}
          {splitTechnical(descriptor.compatibility).visible}
        </p>
        <ErrorBanner error={error} />
        <FormField label="Nom" htmlFor={`${uid}-label`}>
          <input id={`${uid}-label`} value={label} onChange={(e) => setLabel(e.target.value)} />
        </FormField>
        {embedded ? (
          <p className="muted small">Moteur inclus : la transcription se fait sur ce poste, sans adresse ni clé ; le modèle est celui livré avec l’application.</p>
        ) : (
          <FormField label="Adresse du point d’accès" htmlFor={`${uid}-url`} hint={descriptor.defaultBaseUrl ? `Proposée : ${descriptor.defaultBaseUrl} (à vérifier)` : 'À saisir.'}>
            <input id={`${uid}-url`} value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://…" />
          </FormField>
        )}
        {/* FDP-07 : lieu du traitement selon l'adresse saisie (sur ce poste, Union européenne, hors UE…). */}
        {!embedded && <ProcessingPlace provider={descriptor.id} sendsOutside={!checkEndpoint(baseUrl.trim(), true, model, current && current.baseUrl === baseUrl.trim() && current.model === model.trim() ? current.options.runsAt : null).loopback} baseUrl={baseUrl.trim() || null} />}
        {!embedded && (insecure || allowInsecure) && (
          <label className="providers-check">
            <input type="checkbox" checked={allowInsecure} onChange={(e) => setAllowInsecure(e.target.checked)} /> Liaison non chiffrée (http) vers un autre poste acceptée : les données et la clé y circulent en clair.
          </label>
        )}
        {descriptor.requires.includes('apiVersion') && (
          <FormField label="Version d’API" htmlFor={`${uid}-apiv`} hint="Celle de votre ressource (aucune valeur n’est supposée).">
            <input id={`${uid}-apiv`} value={apiVersion} onChange={(e) => setApiVersion(e.target.value)} />
          </FormField>
        )}
        {!embedded && (
        <FormField
          label={descriptor.protocol === 'azure-openai' ? 'Déploiement (modèle)' : 'Modèle'}
          htmlFor={`${uid}-model`}
          hint={models.length ? 'Choisissez dans la liste lue auprès du fournisseur, ou saisissez un identifiant.' : 'Aucune liste lue : lancez le test de connexion, ou saisissez l’identifiant exact.'}
        >
          <input id={`${uid}-model`} list={`${uid}-models`} value={model} onChange={(e) => setModel(e.target.value)} />
          <datalist id={`${uid}-models`}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label ?? m.id}
              </option>
            ))}
          </datalist>
        </FormField>
        )}
        {!embedded && model.trim() && !selected && current && (
          <Button size="sm" disabled={busy} onClick={addManualModel}>
            Ajouter « {model.trim()} » à la liste (saisie explicite)
          </Button>
        )}
        {selected && (
          <table className="providers-matrix" aria-label={`Capacités du modèle ${selected.id}`}>
            <thead>
              <tr>
                <th>Capacité de « {selected.id} »</th>
                <th>Valeur</th>
                <th>Déclarer</th>
              </tr>
            </thead>
            <tbody>
              {MODEL_CAPABILITY_KEYS.filter((k) => k !== 'context').map((k) => (
                <tr key={k}>
                  <td>{catalog.capabilityLabels[k]}</td>
                  <td>{capabilityText(catalog, selected, k)}</td>
                  <td>
                    <select
                      aria-label={`Déclarer : ${catalog.capabilityLabels[k]}`}
                      value={selected.capabilities?.[k]?.source === 'declared-by-user' ? (selected.capabilities[k]!.value ? 'yes' : 'no') : 'unknown'}
                      disabled={busy || selected.capabilities?.[k]?.source === 'measured' || selected.capabilities?.[k]?.source === 'declared-by-provider'}
                      onChange={(e) => declare(k, e.target.value)}
                    >
                      <option value="unknown">—</option>
                      <option value="yes">oui</option>
                      <option value="no">non</option>
                    </select>
                  </td>
                </tr>
              ))}
              <tr>
                <td>{catalog.capabilityLabels.context}</td>
                <td>{capabilityText(catalog, selected, 'context')}</td>
                <td />
              </tr>
            </tbody>
          </table>
        )}
        {!embedded && (
          <>
            <div className="providers-row">
              <FormField label="Délai maximal (secondes)" htmlFor={`${uid}-timeout`} hint={`Par défaut : ${defaults.timeoutSeconds}.`}>
                <input id={`${uid}-timeout`} type="number" min={1} max={600} value={timeoutSeconds} onChange={(e) => setTimeoutSeconds(e.target.value)} />
              </FormField>
              <FormField label="Jetons produits au plus" htmlFor={`${uid}-tokens`} hint={`Par défaut : ${defaults.maxTokens}.`}>
                <input id={`${uid}-tokens`} type="number" min={16} value={maxTokens} onChange={(e) => setMaxTokens(e.target.value)} />
              </FormField>
            </div>
            <FormField label="Coûts et limites" htmlFor={`${uid}-cost`} hint="À saisir d’après les conditions du fournisseur ; affiché « inconnu » sinon (jamais estimé par Project OS).">
              <textarea id={`${uid}-cost`} rows={2} value={costNote} onChange={(e) => setCostNote(e.target.value)} />
            </FormField>
          </>
        )}

        <fieldset className="providers-key">
          <legend>Clé du fournisseur (coffre du poste)</legend>
          {descriptor.auth === 'none' ? (
            <p className="muted small">Ce fournisseur ne demande pas de clé.</p>
          ) : !current ? (
            <p className="muted small">Enregistrez d’abord le réglage.</p>
          ) : !current.vaultAvailable ? (
            <div className="providers-error">
              <p role="alert">Pour garder la clé, Project OS a besoin d’un coffre à mots de passe sur cet ordinateur. Il n’y en a pas encore.</p>
              {/* US-045 (D-340) : le coffre se crée ici, au moment où il sert ; la fiche est relue ensuite. */}
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  if (!(await requestVaultSetup())) return;
                  try {
                    const fresh = await call('providers.get', { id: current.id });
                    setCurrent(fresh);
                    onSaved(fresh);
                  } catch (e) {
                    setError(toApiError(e));
                  }
                }}
              >
                Créer le coffre…
              </Button>
            </div>
          ) : (
            <>
              <p className="small">
                {current.hasKey ? (
                  <Badge tone="success">Clé enregistrée</Badge>
                ) : current.keyToReEnter ? (
                  <Badge tone="warning">Clé à ressaisir : saisie pour une autre adresse, jamais envoyée ici</Badge>
                ) : (
                  <Badge tone="neutral">Aucune clé</Badge>
                )}{' '}
                {descriptor.auth === 'optional-api-key' ? 'Facultative pour ce fournisseur.' : ''} Gardée dans le coffre de ce poste, jamais dans l’Espace de travail ni ses sauvegardes.
              </p>
              <FormField label="Nouvelle clé" htmlFor={`${uid}-key`}>
                <input id={`${uid}-key`} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
              </FormField>
              <Button
                size="sm"
                disabled={busy || !key.trim()}
                onClick={() =>
                  run(async () => {
                    const c = await call('providers.setKey', { id: current.id, key });
                    setKey('');
                    setCurrent(c);
                    onSaved(c);
                  })
                }
              >
                Enregistrer la clé
              </Button>{' '}
              {current.hasKey && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const c = await call('providers.clearKey', { id: current.id });
                      setCurrent(c);
                      onSaved(c);
                    })
                  }
                >
                  Effacer la clé
                </Button>
              )}
            </>
          )}
        </fieldset>

        <fieldset className="providers-key">
          <legend>{embedded ? 'Contrôle du moteur' : 'Test de connexion'}</legend>
          <p className="muted small">
            {embedded
              ? 'Chargement du moteur et du modèle livrés, puis essai sur un court silence — aucun appel réseau, aucune donnée de l’Espace de travail. Peut durer une minute.'
              : 'Appel réseau explicite : liste des modèles si le protocole la fournit, puis un court message fixe au modèle choisi (aucune donnée de l’Espace de travail).'}
          </p>
          <Button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const saved = await save();
                const t = await call('providers.test', { id: saved.id });
                setTest(t);
                const fresh = await call('providers.get', { id: saved.id });
                setCurrent(fresh);
                onSaved(fresh);
              })
            }
          >
            {busy ? 'Test en cours…' : embedded ? 'Vérifier le moteur' : 'Tester la connexion'}
          </Button>
          {test && <TestSteps test={test} />}
        </fieldset>
        {current && descriptor.protocol && !current.archivedAt && (
          <VerificationPanel
            config={current}
            disabled={busy || dirty}
            disabledReason={dirty ? 'Enregistrez d’abord le réglage : la vérification porte sur le réglage enregistré.' : null}
            onBusy={setBusy}
            onDone={(fresh) => {
              setCurrent(fresh);
              if (fresh.lastTest) setTest(fresh.lastTest);
              onSaved(fresh);
            }}
          />
        )}
      </div>
    </Modal>
  );
}
