/**
 * Brancher l'assistant par une clé API (D-318, étendu par D-581) : service, clé, « Vérifier la clé ». `providers.connectKey`
 * garde la clé au coffre du poste, lit les modèles, en propose un et l'essaie ; la suite (accord, vérification) est la partie
 * commune de `AssistantConnections`. La clé n'est jamais relue ni remontrée.
 */
import { useId, useState } from 'react';
import type { ProviderConfig, ProviderTestResult } from '../../../core/contracts/api/providers';
import { KEY_SERVICES, keyService, type KeyServiceId } from '../../../core/providers/key-services';
import { call } from '../../api/client';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { MoreHelp } from '../../components/MoreHelp';
import { useRunner } from '../../components/use-runner';
import { companyOf, connectionFor, Finish, isActive, ModelPicker, StateBadge, stateLine, TestSteps } from './AssistantConnections';

/** Service proposé à l'ouverture : celui d'une connexion activée, sinon commencée, sinon le premier. */
export function initialKeyService(configs: readonly ProviderConfig[]): KeyServiceId {
  const mine = configs.filter((c) => !c.archivedAt && keyService(c.providerId));
  return (keyService((mine.find((c) => c.enabled) ?? mine[0])?.providerId ?? '') ?? KEY_SERVICES[0]!).id;
}

export function KeySetup({ configs, onChanged }: { configs: readonly ProviderConfig[]; onChanged: () => void }) {
  const uid = useId();
  const [service, setService] = useState<KeyServiceId>(() => initialKeyService(configs));
  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-key-setup={service}>
      <h2 id={`${uid}-title`}>Connexion par clé API</h2>
      <FormField label="Service" htmlFor={`${uid}-service`}>
        <select id={`${uid}-service`} value={service} onChange={(e) => setService(e.target.value as KeyServiceId)}>
          {KEY_SERVICES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
              {connectionFor(configs, [s.id])?.enabled ? ' (activé)' : ''}
            </option>
          ))}
        </select>
      </FormField>
      {/* Une clé commencée pour un service ne suit jamais vers un autre : le champ repart vide. */}
      <KeyService key={service} id={service} config={connectionFor(configs, [service])} onChanged={onChanged} />
    </section>
  );
}

function KeyService({ id, config, onChanged }: { id: KeyServiceId; config: ProviderConfig | null; onChanged: () => void }) {
  const uid = useId();
  const s = keyService(id)!;
  const { busy, setBusy, error, run } = useRunner({ onSettled: onChanged });
  const [key, setKey] = useState('');
  const [editKey, setEditKey] = useState(false);
  const [test, setTest] = useState<ProviderTestResult | null>(null);
  const active = isActive(config);
  // Clé absente, jamais vérifiée ou refusée au dernier essai : le champ de la clé reste ouvert.
  const showKeyForm = !config?.hasKey || !config.lastTest?.ok || editKey;
  const shown = test ?? (config?.lastTest && !config.lastTest.ok ? config.lastTest : null);
  const picker = config?.hasKey ? (
    <ModelPicker config={config} busy={busy} run={run} onTest={setTest} hint={`Liste lue auprès de ${s.company}. Changer de modèle demande de redonner votre accord.`} />
  ) : null;
  return (
    <>
      <StateBadge s={config && !config.hasKey ? { tone: 'warning', text: 'Clé à saisir.' } : stateLine(config, `Assistant prêt : ${s.label}`, `${s.label} n’est pas encore branché.`)} />
      {showKeyForm && (
        <>
          <div data-subscription-note>
            <MoreHelp lead={s.billing} label="Où la trouver ?">
              <p>
                La clé se crée sur le site {s.keyPage}, avec un moyen de paiement. Le tarif y est affiché. Pour utiliser un abonnement plutôt qu’une clé, choisissez « Mon compte Claude » ou « Mon
                compte ChatGPT ».
              </p>
            </MoreHelp>
          </div>
          <FormField label={`Clé API ${s.company}`} htmlFor={`${uid}-key`} hint="Gardée dans le coffre de ce poste, jamais dans l’Espace de travail ni ses sauvegardes. Ne la donnez à personne.">
            <input id={`${uid}-key`} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
          </FormField>
          <div className="providers-actions">
            <Button
              variant="primary"
              disabled={busy || key.trim().length < 4}
              onClick={() =>
                run(async () => {
                  setTest(null);
                  const r = await call('providers.connectKey', { providerId: id, key: key.trim() });
                  setKey('');
                  setEditKey(false);
                  setTest(r.test);
                })
              }
            >
              {busy ? 'Vérification…' : 'Vérifier la clé'}
            </Button>
            {editKey && (
              <Button disabled={busy} onClick={() => setEditKey(false)}>
                Annuler
              </Button>
            )}
          </div>
        </>
      )}
      {shown && <TestSteps test={shown} />}
      {!active && picker}
      {config && (
        <Finish
          config={config}
          busy={busy}
          setBusy={setBusy}
          run={run}
          onChanged={onChanged}
          title={`Ce qui peut partir chez ${companyOf(config)}`}
          extra={
            !showKeyForm && (
              <Button size="sm" disabled={busy} onClick={() => setEditKey(true)}>
                Changer de clé
              </Button>
            )
          }
        />
      )}
      {active && (
        <details className="providers-details" data-key-settings>
          <summary>Réglages de la connexion</summary>
          {picker}
        </details>
      )}
      <ErrorBanner error={error} />
      <p className="small muted">Autres services (Azure, xAI, DeepSeek…), délai et longueur des réponses : rubrique « Services d’IA ».</p>
    </>
  );
}
