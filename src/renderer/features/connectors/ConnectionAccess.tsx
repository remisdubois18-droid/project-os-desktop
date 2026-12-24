/**
 * Accès et politique d'une connexion (lot P2 ; RC-01, RC-04) : pour une connexion réseau, serveur, secret dans le coffre
 * du poste et test de connexion ; pour une connexion qui écrit, politique d'écriture — confirmation de chaque synchronisation
 * (défaut) ou application par politique dans un périmètre explicite, les opérations sensibles restant confirmées — et
 * application selon la politique.
 *
 * Le compte rendu de `connectors.run` cite les lignes signalées ou en erreur de `runResult.analysis` (lignes rendues, jamais le
 * texte des raisons), qui ne sont pas traitées par la politique.
 */
import { useId, useState } from 'react';
import type { ConnectorPolicyRun, ConnectorRemoteTest, ConnectorSummary } from '../../../core/contracts/api/connectors';
import { call, toApiError, type ApiError } from '../../api/client';
import { Badge, Button, ErrorBanner, FormField } from '../../components/ui';
import { policyPendingMessage } from './pending-rows';
import { SOURCE_REMOTE_KINDS } from '../../../core/contracts/api/connectors';
import { plural } from '../../components/text';
import { ToolLogin } from './ToolLogin';
import { CheckSign } from '../../components/icons';
import { formatDayOf } from '../../components/dates';

export function ConnectionAccess({ connection, onChanged }: { connection: ConnectorSummary; onChanged: () => void }) {
  const uid = useId();
  const c = connection;
  const [secret, setSecret] = useState('');
  /** Connexion « clé et jeton » (CONN-JT2) : clé d'API saisie à côté du jeton (`secret`). */
  const [apiKey, setApiKey] = useState('');
  const keyToken = c.remote?.auth === 'key-token';
  /** Connexion « clé d'accès personnelle » (D-347, GLPI) : jeton d'application facultatif saisi à côté de la clé. */
  const [appToken, setAppToken] = useState('');
  const sessionKey = c.remote?.auth === 'session-key';
  const [test, setTest] = useState<ConnectorRemoteTest | null>(null);
  const [runResult, setRunResult] = useState<ConnectorPolicyRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  /** Connexion à un outil (source REST ou standard) : le vocabulaire est celui d'un outil, jamais celui d'un fichier. */
  const isSource = c.transport === 'webdav' && (SOURCE_REMOTE_KINDS as readonly string[]).includes(c.remote?.kind ?? '');
  /** Même règle que `connectors.setPolicy` : un outil lu et un agenda reçu se confirment à chaque lecture, sans politique. */
  const readOnly = isSource ? 'l’outil' : c.calendar?.direction === 'incoming' ? 'l’agenda' : null;
  const current = c.policy.mode === 'policy' ? c.policy : null;
  const [mode, setMode] = useState<'confirm' | 'policy'>(c.policy.mode);
  const [toProject, setToProject] = useState(current?.toProject ?? true);
  const [toFile, setToFile] = useState(current?.toFile ?? true);
  const [createItems, setCreateItems] = useState(current?.createItems ?? false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="connectors-access">
      <ErrorBanner error={error} />
      {c.remote && (
        <fieldset className="connectors-fieldset">
          <legend>{isSource ? 'Accès à l’outil' : 'Serveur WebDAV'}</legend>
          <p className="hint">
            {c.filePath} — authentification : {c.remote.auth === 'basic' ? `identifiant « ${c.remote.username ?? ''} » et ${isSource ? 'jeton d’accès ou clé d’API' : 'mot de passe d’application'}` : c.remote.auth === 'bearer' ? 'jeton' : c.remote.auth === 'key-token' ? 'clé d’API et jeton' : c.remote.auth === 'session-key' ? 'clé d’accès personnelle (session ouverte à chaque lecture, puis fermée)' : c.remote.auth === 'oauth2' ? `page de connexion de l’outil, client « ${c.remote.username ?? ''} »` : 'aucune'}
          </p>
          {c.remote.auth !== 'none' && (
            <>
              <p>
                {c.hasSecret ? (
                  <Badge tone="success">Secret dans le coffre du poste</Badge>
                ) : c.secretToReEnter ? (
                  <Badge tone="warning">Secret à ressaisir : saisi pour une autre adresse ou un autre identifiant, jamais envoyé ici</Badge>
                ) : (
                  <Badge tone="warning">Aucun secret enregistré</Badge>
                )}{' '}
                Jamais dans l’Espace de travail ni ses sauvegardes.
              </p>
              {keyToken && (
                <FormField label="Clé d’API Trello" htmlFor={`${uid}-api-key`}>
                  <input id={`${uid}-api-key`} type="password" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
                </FormField>
              )}
              <FormField label={c.login ? 'Secret du client' : keyToken ? 'Jeton Trello' : sessionKey ? 'Clé d’accès personnelle (Jeton d’API)' : c.remote.auth === 'basic' ? (isSource ? 'Jeton d’accès ou clé d’API' : 'Mot de passe d’application') : 'Jeton'} htmlFor={`${uid}-secret`}>
                <input id={`${uid}-secret`} type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />
              </FormField>
              {sessionKey && (
                <FormField label="Jeton d’application (seulement si l’administrateur de l’outil en a fixé un)" htmlFor={`${uid}-app-token`}>
                  <input id={`${uid}-app-token`} type="password" autoComplete="off" value={appToken} onChange={(e) => setAppToken(e.target.value)} />
                </FormField>
              )}
              {sessionKey && (
                <p className="hint">La clé et le jeton d’application sont enregistrés ensemble : en ressaisissant la clé, ressaisissez aussi le jeton d’application s’il en faut un.</p>
              )}
              <div className="connectors-actions">
                <Button
                  size="sm"
                  disabled={busy || !secret || (keyToken && !apiKey)}
                  onClick={() =>
                    run(async () => {
                      // « Clé et jeton » : les deux secrets partent par un seul appel (une seule entrée au coffre) ; les
                      // blancs d'un copier-coller autour d'une valeur sont retirés.
                      await call(
                        'connectors.setSecret',
                        keyToken
                          ? { id: c.id, secret: secret.trim(), apiKey: apiKey.trim() }
                          : sessionKey
                            ? { id: c.id, secret: secret.trim(), ...(appToken.trim() ? { appToken: appToken.trim() } : {}) }
                            : { id: c.id, secret },
                      );
                      setSecret('');
                      setApiKey('');
                      setAppToken('');
                    })
                  }
                >
                  Enregistrer dans le coffre
                </Button>
                {c.hasSecret && (
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(async () => void (await call('connectors.clearSecret', { id: c.id })))}>
                    Effacer le secret
                  </Button>
                )}
              </div>
            </>
          )}
          {c.login && <ToolLogin connection={c} login={c.login} onChanged={onChanged} />}
          <div className="connectors-actions">
            <Button size="sm" disabled={busy} onClick={() => run(async () => setTest(await call('connectors.testRemote', { id: c.id })))}>
              Tester la connexion
            </Button>
            <span className="hint">{isSource ? 'Lecture seule : rien n’est écrit dans l’outil.' : 'Lecture seule : aucun fichier n’est écrit.'}</span>
          </div>
          {test && (
            <div data-remote-test={test.ok ? 'ok' : 'échec'}>
              {test.ok ? <Badge tone="success">Connexion réussie</Badge> : <Badge tone="danger">Connexion impossible</Badge>}
              <ul className="connectors-messages">
                {test.steps.map((s, i) => (
                  <li key={i}>
                    <CheckSign ok={s.ok} /> {s.label} — {s.detail}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </fieldset>
      )}

      {readOnly ? (
        <p className="muted small">Chaque lecture de {readOnly} est confirmée par vous.</p>
      ) : (
        <fieldset className="connectors-fieldset">
          <legend>Politique d’écriture</legend>
          <div className="connectors-radios">
            <label>
              <input type="radio" name={`${uid}-mode`} checked={mode === 'confirm'} onChange={() => setMode('confirm')} /> Confirmer chaque synchronisation (par défaut)
            </label>
            <label>
              <input type="radio" name={`${uid}-mode`} checked={mode === 'policy'} onChange={() => setMode('policy')} /> Appliquer selon une politique
            </label>
          </div>
          {mode === 'policy' && (
            <>
              <label className="connectors-check">
                <input type="checkbox" checked={toProject} onChange={(e) => setToProject(e.target.checked)} /> Reporter dans le projet les valeurs dont le fichier est maître
              </label>
              <label className="connectors-check">
                <input type="checkbox" checked={createItems} disabled={!toProject} onChange={(e) => setCreateItems(e.target.checked)} /> Créer les objets des lignes nouvelles du fichier
              </label>
              <label className="connectors-check">
                <input type="checkbox" checked={toFile} onChange={(e) => setToFile(e.target.checked)} /> Réécrire le fichier pour les valeurs dont Project OS est maître
              </label>
              <p className="hint">
                Toujours confirmées, jamais appliquées par la politique : suppression ou retrait, valeur modifiée des deux côtés (conflit), décision arrivant dans un état
                terminé, première synchronisation (premier envoi hors du poste), connexion modifiée depuis la politique. Chaque application est tracée avec la politique et
                son auteur ; la version précédente du fichier est conservée.
              </p>
            </>
          )}
          <div className="connectors-actions">
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await call('connectors.setPolicy', { id: c.id, rev: c.rev, policy: mode === 'confirm' ? { mode } : { mode, toProject, toFile, createItems: toProject && createItems } });
                })
              }
            >
              Enregistrer la politique
            </Button>
            {current && (
              <span className="hint">
                En vigueur : configurée par {current.configuredBy} le {formatDayOf(current.configuredAt)}
                {current.current ? '' : ' — connexion modifiée depuis : à reconfirmer'}
              </span>
            )}
          </div>
          {current && (
            <div className="connectors-actions">
              <Button variant="primary" size="sm" disabled={busy} onClick={() => run(async () => setRunResult(await call('connectors.run', { id: c.id })))}>
                Appliquer selon la politique
              </Button>
            </div>
          )}
          {runResult && <PolicyRunReport runResult={runResult} />}
        </fieldset>
      )}
    </div>
  );
}

/**
 * Compte rendu d'une application par politique (`connectors.run`) : appliquée ou non, puis les lignes signalées ou en
 * erreur de `runResult.analysis`, que la politique n'a pas traitées . Les lignes citées sont calculées
 * à partir des lignes rendues, jamais à partir du texte des raisons.
 */
export function PolicyRunReport({ runResult }: { runResult: ConnectorPolicyRun }) {
  const pending = policyPendingMessage(runResult.analysis.rows);
  return runResult.applied ? (
    <div role="status" data-policy-run="applied">
      <p className="connectors-done">
        Synchronisation appliquée selon la politique : {plural(runResult.sync!.counts.toProject, 'ligne reportée', 'lignes reportées')} dans le projet, {runResult.sync!.counts.toFile} dans le fichier.
      </p>
      {pending && (
        <p className="connectors-warning" data-policy-pending>
          {pending}
        </p>
      )}
    </div>
  ) : (
    <div role="status" data-policy-run="not-applied">
      <p className="connectors-warning">Rien n’a été appliqué par la politique :</p>
      <ul className="connectors-messages">
        {runResult.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      {pending && (
        <p className="connectors-warning" data-policy-pending>
          {pending}
        </p>
      )}
      <p className="hint">Utilisez « Analyser la synchronisation » pour confirmer ces opérations une à une.</p>
    </div>
  );
}
