/**
 * Section d'espace « Services d’IA » (UC-40, UC-41) : catalogue des fournisseurs avec leur état (« conçu », « à essayer
 * avec votre compte », « vérifié sur un compte réel ») ; un fournisseur conçu n'est jamais activable. Connexions de
 * l'espace : réglage, clé dans le coffre du poste, test de connexion, activation après accord explicite sur les
 * données envoyées et leur destination. Catalogue des connecteurs d'outils (configurés dans « Connecteurs »).
 * Tout est facultatif : le produit est complet sans aucun fournisseur.
 * Textes selon le guide du ton (demande U-4, premier temps) : état en badge court là où la fonction s'active, protocole
 * et références de décision dans un bloc replié « Détails techniques ».
 */
import { useId, useState } from 'react';
import type { ProviderCatalogEntry, ProviderConfig } from '../../../core/contracts/api/providers';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent, neverChanges } from '../../api/refresh';
import { Badge, Button, ErrorBanner, Modal, Spinner } from '../../components/ui';
import { connectorFamilyText, groupConnectorsByFamily } from './connector-families';
import { ProviderDialog, TestSteps } from './ProviderDialog';
import { LOCAL_TESTED_LABEL } from '../../../core/providers/status';
import { badgeText, splitTechnical } from './technical';
import { AssistantConsentModify, AssistantConsentRenewal, AssistantEnableDialog, usesAssistantChoices } from './AssistantConsentChoices';
import { AdminAssistantPanel, adminConnections } from './AdminAssistantPanel';
import { DataSettingsPanel } from './DataSettingsPanel';
import { MoreHelp } from '../../components/MoreHelp';
import { OtherActions } from '../../components/OtherActions';
import { ProcessingPlace, ProcessingPlaceShort } from '../../components/processing-place';

export function StatusBadge({ status, label }: { status: string; label: string }) {
  const tone = status === 'designed' ? 'neutral' : status === 'verified' ? 'success' : 'info';
  return (
    <Badge tone={tone} title={status === 'simulated' ? 'Pas encore vérifié avec vos réglages : faites un essai avant de compter dessus.' : undefined}>
      {badgeText(label)}
    </Badge>
  );
}

/** État montré : une IA de ce poste n'a pas de compte, elle s'essaie sur ce poste. */
const statusText = (x: { status: string; statusLabel: string }, onStation: boolean): string => (onStation && x.status === 'simulated' ? LOCAL_TESTED_LABEL : x.statusLabel);

function techItem(p: ProviderCatalogEntry) {
  return { id: p.id, label: p.label, protocol: p.protocol, text: p.compatibility };
}

/**
 * Bloc replié « Détails techniques » d'une section : protocole et compatibilité de chaque fournisseur (retirée des lignes du tableau,
 * audit de simplicité S5).
 */
function TechnicalDetails({ items }: { items: { id: string; label: string; protocol?: string | null; text: string }[] }) {
  const rows = items.map((p) => ({ p, compat: splitTechnical(p.text).visible })).filter(({ p, compat }) => p.protocol || compat);
  if (rows.length === 0) return null;
  const withProtocol = rows.some(({ p }) => p.protocol);
  return (
    <details className="providers-details" data-technical-details>
      <summary>Détails techniques</summary>
      <table aria-label="Détails techniques" className="table providers-table">
        <thead>
          <tr>
            <th>Fournisseur</th>
            <th>Compatibilité</th>
            {withProtocol && <th>Protocole</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ p, compat }) => (
            <tr key={p.id}>
              <td>{p.label}</td>
              <td className="small">{compat}</td>
              {withProtocol && <td>{p.protocol}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/**
 * Activation d'une connexion de **transcription** (les connexions d'assistant passent par `AssistantEnableDialog`,
 * `usesAssistantChoices`) : l'accord porte sur l'audio, rien à lire dans le catalogue des assistants.
 */
export function EnableDialog({ config, onClose, onDone }: { config: ProviderConfig; onClose: () => void; onDone: () => void }) {
  const uid = useId();
  const [ok, setOk] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // Mêmes données que celles tracées par `providers.enable` : l'accord affiché est celui réellement enregistré.
  const dataSent = config.embedded
    ? [
        'l’audio de l’enregistrement choisi, préparé et transcrit sur ce poste à chaque demande, seulement après votre accord pour cet envoi : aucune donnée ne quitte le poste',
        'un contrôle du moteur lors du test de connexion (aucun réseau, aucun audio de l’Espace de travail)',
      ]
    : ['l’audio de l’enregistrement choisi, à chaque envoi et seulement après votre accord pour cet envoi', 'une demande de la liste des modèles lors du test de connexion (aucun audio)'];
  return (
    <Modal
      title={`Activer « ${config.label} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            disabled={!ok}
            onClick={async () => {
              try {
                await call('providers.enable', { id: config.id, rev: config.rev, consent: true });
                onDone();
              } catch (e) {
                setError(toApiError(e));
              }
            }}
          >
            Activer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p>
        Destination des données : <strong>{config.destination}</strong> ({config.providerLabel}, modèle « {config.model} »).
      </p>
      <ProcessingPlace provider={config.providerId} sendsOutside={config.sendsOutside} baseUrl={config.baseUrl} destination={config.destination} />
      <p>Données envoyées, et seulement sur votre demande (chaque envoi est précédé de son aperçu) :</p>
      <ul>
        {dataSent.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>
      {!config.embedded && <p className="small muted">Coûts et limites : {config.options.costNote ?? 'inconnus (aucune information saisie)'}.</p>}
      <label className="providers-check" htmlFor={`${uid}-ok`}>
        <input id={`${uid}-ok`} type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />{' '}
        {config.embedded ? 'J’accepte ce traitement de ces données sur ce poste.' : 'J’accepte que ces données soient envoyées à cette destination.'}
      </label>
    </Modal>
  );
}

export function ProvidersPage() {
  const catalog = useQuery(() => call('providers.catalog'), [], exceptProjectContent);
  const configs = useQuery(() => call('providers.list'), [], (n) => n.some((x) => x.entityKind === 'provider'));
  const connectors = useQuery(() => call('connectors.catalog'), [], neverChanges);
  const [editing, setEditing] = useState<{ descriptor: ProviderCatalogEntry; config: ProviderConfig | null } | null>(null);
  const [enabling, setEnabling] = useState<ProviderConfig | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  if (catalog.loading && !catalog.data) return <Spinner />;
  const providers = (catalog.data?.providers ?? []).map((p) => ({ ...p, statusLabel: statusText(p, p.runsLocally) }));
  const assistants = providers.filter((p) => p.capability === 'assistant');
  const transcription = providers.filter((p) => p.capability === 'transcription');
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      configs.reload();
    } catch (e) {
      setError(toApiError(e));
    }
  };

  return (
    <div className="page providers">
      <header className="page-header">
        <div>
          <h1>Services d’IA</h1>
          <p className="muted">
            Facultatifs et <strong>désactivés par défaut</strong> : Project OS fonctionne entièrement sans eux.
          </p>
          <details className="providers-details small">
            <summary>En savoir plus</summary>
            <p>Assistants, transcription et connecteurs d’outils sont facultatifs.</p>
            <p>Un fournisseur « Conçu » n’est pas encore disponible : il ne peut pas être activé.</p>
            <p>« À essayer avec votre compte » : Project OS sait l’utiliser, mais il n’a pas encore été vérifié avec un vrai compte. Faites un essai avant de compter dessus.</p>
            <p>« À essayer sur ce poste » : la même chose, pour une IA qui fonctionne sur ce poste.</p>
          </details>
        </div>
      </header>
      <ErrorBanner error={error ?? catalog.error ?? configs.error} />

      {/* Audit de simplicité (S5) : sans connexion, pas de bloc vide ; la page s'ouvre sur « Assistants ». */}
      {!(configs.data && configs.data.length === 0) && (
      <section className="card" aria-labelledby="providers-configs">
        <h2 id="providers-configs">Connexions de l’Espace de travail</h2>
        {(
          <table aria-label="Connexions de l’Espace de travail" className="table providers-table">
            <thead>
              <tr>
                <th>Connexion</th>
                <th>Destination</th>
                <th>Lieu du traitement</th>
                <th>Modèle</th>
                <th>Clé</th>
                <th>État</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {(configs.data ?? []).map((c) => (
                <tr key={c.id} data-provider-config={c.label}>
                  <td>
                    <strong>{c.label}</strong>
                    <div className="small muted">
                      {c.providerLabel} · <StatusBadge status={c.status} label={statusText(c, !c.sendsOutside)} />
                    </div>
                  </td>
                  <td>{c.destination}</td>
                  <td>
                    <ProcessingPlaceShort provider={c.providerId} sendsOutside={c.sendsOutside} baseUrl={c.baseUrl} destination={c.destination} />
                  </td>
                  <td>{c.model ?? <span className="muted">à choisir</span>}</td>
                  <td>{c.hasKey ? 'dans le coffre du poste' : c.keyToReEnter ? 'à ressaisir (autre adresse)' : 'aucune'}</td>
                  <td>
                    {c.enabled ? <Badge tone="success">Activée</Badge> : <Badge tone="neutral">Désactivée</Badge>}
                    {c.lastTest && <div className="small muted">{c.lastTest.ok && c.lastTest.current ? 'test réussi' : c.lastTest.ok ? 'test à refaire (réglage modifié)' : 'dernier test échoué'}</div>}
                    {!c.enabled && c.activationBlockers.length > 0 && (
                      <ul className="providers-blockers small">
                        {c.activationBlockers.map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="providers-actions">
                    <Button size="sm" onClick={() => setEditing({ descriptor: providers.find((p) => p.id === c.providerId)!, config: c })}>
                      Régler
                    </Button>
                    <AssistantConsentRenewal config={c} onDone={() => configs.reload()} />
                    <AssistantConsentModify config={c} onDone={() => configs.reload()} />
                    {c.enabled ? (
                      <Button size="sm" onClick={() => act(() => call('providers.disable', { id: c.id, rev: c.rev }))}>
                        Désactiver
                      </Button>
                    ) : (
                      <Button size="sm" variant="primary" disabled={c.activationBlockers.length > 0} onClick={() => setEnabling(c)}>
                        Activer…
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => act(() => call('providers.archive', { id: c.id, rev: c.rev }))}>
                      Retirer
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {(configs.data ?? []).filter((c) => c.lastTest && !c.lastTest.ok).length > 0 && (
          <details className="providers-details">
            <summary>Derniers tests échoués</summary>
            {(configs.data ?? [])
              .filter((c) => c.lastTest && !c.lastTest.ok)
              .map((c) => (
                <div key={c.id}>
                  <h3>{c.label}</h3>
                  <TestSteps test={c.lastTest!} />
                </div>
              ))}
          </details>
        )}
      </section>
      )}

      <section className="card" aria-labelledby="providers-assistants">
        <h2 id="providers-assistants">Assistants</h2>
        <p className="muted small">Leurs réponses sont des propositions à valider : rien n’est créé sans vous.</p>
        <div className="providers-scroll">
          <table aria-label="Assistants" className="table providers-table providers-catalogue">
            <thead>
              <tr>
                <th>Fournisseur</th>
                <th>Exécution</th>
                <th>Lieu du traitement</th>
                <th>État</th>
                <th>
                  <span className="sr-only">Gestes</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {assistants.map((p) => (
                <tr key={p.id} data-provider={p.id}>
                  <td>
                    <strong>{p.label}</strong>
                  </td>
                  <td>{p.runsLocally ? 'sur ce poste (adresse locale)' : 'hors du poste'}</td>
                  <td>
                    <ProcessingPlaceShort provider={p.id} sendsOutside={!p.runsLocally} />
                  </td>
                  <td>
                    <StatusBadge status={p.status} label={p.statusLabel} />
                  </td>
                  <td>
                    <Button size="sm" disabled={!p.activatable} title={p.notActivatableReason ? splitTechnical(p.notActivatableReason).visible : undefined} onClick={() => setEditing({ descriptor: p, config: null })}>
                      Configurer…
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TechnicalDetails items={assistants.map(techItem)} />
      </section>

      {/* Réglage des données envoyées à l'IA (T15) : remonté quand une connexion change (activation, accord, retrait). */}
      <DataSettingsPanel key={(configs.data ?? []).map((c) => `${c.id}:${c.rev}`).join('|')} />

      {adminConnections(configs.data ?? []).length > 0 && <AdminAssistantPanel connections={adminConnections(configs.data ?? [])} />}

      <section className="card" aria-labelledby="providers-transcription">
        <h2 id="providers-transcription">Transcription</h2>
        <MoreHelp lead="Le moteur inclus transcrit sur ce poste, sans envoi réseau.">
          <p>
            Il se prépare tout seul au premier clic sur « Transcrire » dans la réunion ; vous pouvez aussi le configurer ici puis lancer « Vérifier le moteur ».
            Sa qualité en français et ses performances restent à vérifier sur votre matériel. Chaque envoi à un fournisseur externe exige votre accord pour cet envoi (Portefeuille, Réunions, affichage « Enregistrements »).
          </p>
        </MoreHelp>
        <div className="providers-scroll">
          <table aria-label="Transcription" className="table providers-table providers-catalogue">
            <thead>
              <tr>
                <th>Fournisseur</th>
                <th>Exécution</th>
                <th>Lieu du traitement</th>
                <th>État</th>
                <th>
                  <span className="sr-only">Gestes</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {transcription.map((p) => (
                <tr key={p.id} data-provider={p.id}>
                  <td>
                    <strong>{p.label}</strong>
                    {!p.activatable && <div className="small muted">{splitTechnical(p.notActivatableReason ?? '').visible}</div>}
                  </td>
                  <td>{p.runsLocally ? 'sur ce poste' : 'hors du poste'}</td>
                  <td>
                    <ProcessingPlaceShort provider={p.id} sendsOutside={!p.runsLocally} />
                  </td>
                  <td>
                    <StatusBadge status={p.status} label={p.statusLabel} />
                  </td>
                  <td>
                    {p.activatable && (
                      <Button size="sm" onClick={() => setEditing({ descriptor: p, config: null })}>
                        Configurer…
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TechnicalDetails items={transcription.map(techItem)} />
      </section>

      {/* Catalogue des connecteurs d'outils : informatif (ils se règlent dans « Connecteurs ») ; replié. */}
      <OtherActions label="Connecteurs d’outils disponibles">
      <section className="card" aria-labelledby="providers-connectors">
        <h2 id="providers-connectors">Connecteurs d’outils</h2>
        <p className="muted small">Ils se configurent par projet dans la section « Connecteurs ». Un connecteur « Conçu » ne peut pas encore être choisi.</p>
        <table aria-label="Connecteurs d’outils" className="table providers-table">
          <thead>
            <tr>
              <th scope="col">Connecteur</th>
              <th scope="col">Famille</th>
              <th scope="col">Capacités</th>
              <th scope="col">État</th>
            </tr>
          </thead>
          {/* Regroupement par famille (tranche CF0) : un groupe par famille principale, ordre du catalogue gardé. */}
          {groupConnectorsByFamily(connectors.data ?? []).map((g) => (
            <tbody key={g.family} data-connector-family={g.family}>
              <tr>
                <th colSpan={4} scope="rowgroup">
                  {g.family}
                </th>
              </tr>
              {g.entries.map((c) => (
                <tr key={c.id} data-connector-catalog={c.id}>
                  <td>
                    <strong>{c.label}</strong>
                    <div className="small muted">{c.standard}</div>
                  </td>
                  <td>{connectorFamilyText(c)}</td>
                  <td className="small">{c.capabilities.map((x) => splitTechnical(x).visible).join(', ')}</td>
                  <td>
                    <StatusBadge status={c.status} label={c.statusLabel} />
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </section>
      </OtherActions>

      {editing && catalog.data && (
        <ProviderDialog
          catalog={catalog.data}
          descriptor={editing.descriptor}
          config={editing.config}
          onClose={() => {
            setEditing(null);
            configs.reload();
          }}
          onSaved={() => configs.reload()}
        />
      )}
      {enabling && usesAssistantChoices(enabling) && (
        <AssistantEnableDialog
          config={enabling}
          onClose={() => setEnabling(null)}
          onDone={() => {
            setEnabling(null);
            configs.reload();
          }}
        />
      )}
      {enabling && !usesAssistantChoices(enabling) && (
        <EnableDialog
          config={enabling}
          onClose={() => setEnabling(null)}
          onDone={() => {
            setEnabling(null);
            configs.reload();
          }}
        />
      )}
    </div>
  );
}
