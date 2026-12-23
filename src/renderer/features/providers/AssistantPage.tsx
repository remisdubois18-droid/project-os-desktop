/**
 * Rubrique « Assistant IA » (chantier ASSISTANT-IA-CLAUDE, EP-15 de l'audit du 2026-12-11) : brancher Claude en une
 * page, puis interroger n'importe quel projet.
 *
 * 0. **Façon de brancher l'assistant** (D-430, `AssistantConnections.tsx`) : compte Claude (Claude Code du poste), compte
 *    ChatGPT, clé API Claude, IA installée sur ce poste. La façon d'une connexion existante est proposée d'abord.
 * 1. **Connexion à Claude par clé API** : la clé API (créée sur la console Anthropic : l'abonnement Claude ne donne pas d'accès à
 *    l'API, c'est dit simplement) est vérifiée par `providers.connectClaude` (coffre du poste, liste des modèles, modèle
 *    proposé, test). Le modèle reste modifiable (liste lue auprès d'Anthropic, jamais une liste écrite ici).
 * 2. **Ce qui peut partir** : textes longs, personnes, montants (réglage `assistantSettings`, aucun coché par défaut
 *    côté serveur ; l'écran propose les textes longs et les personnes, décochables avant l'accord).
 * 3. **Accord** : une case explicite, puis `providers.enable` (tous les assistants de l'application) et l'accord par
 *    classe. Les réglages fins restent dans la rubrique « Services d’IA ».
 * 4. **Conversation** : « Tous mes projets » (US-049, D-354 : `PortfolioConversation`, choisi par défaut) ou un projet
 *    choisi (`AssistantConversation`) ; une source ouvre le projet ou la fiche. Une connexion activée avant D-354 dont
 *    l'accord ne nomme pas « Tous les projets » propose d'étendre l'accord (nouvel accord exigé, D6).
 */
import { useId, useState } from 'react';
import type { ClaudeConnection, ProviderConfig, ProviderTestResult } from '../../../core/contracts/api/providers';
import { CLAUDE_PROVIDER_ID } from '../../../core/providers/claude';
import { CONSENT_ASSISTANTS, consentAssistants } from '../../../core/providers/consent';
import { DATA_CLASS_KEYS, type DataClassKey } from '../../../core/providers/data-classes';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { MoreHelp } from '../../components/MoreHelp';
import { AssistantConversation } from './AssistantConversation';
import { PORTFOLIO_ASSISTANT, PortfolioConversation } from './PortfolioConversation';
import { projectAssistantConnections } from './AssistantsTab';
import { VerificationPanel } from './VerificationPanel';
import { ASSISTANT_WAYS, ChatGptAccountSetup, ClaudeAccountSetup, connectionFor, initialWay, LocalAiSetup, type AssistantWay } from './AssistantConnections';
import { CheckSign } from '../../components/icons';

/** Explication de la clé : l'abonnement Claude n'est pas l'API. */
export const SUBSCRIPTION_NOTE =
  'Votre abonnement Claude (Pro, Max…) sert à utiliser Claude sur claude.ai et dans ses applications ; il ne donne pas accès à l’API. Une clé API se crée sur la console Anthropic (console.anthropic.com, rubrique « API Keys »), avec un moyen de paiement : l’usage est facturé à part de l’abonnement, selon la quantité de texte envoyée et reçue (tarifs affichés sur la console). Pour utiliser votre abonnement plutôt qu’une clé, choisissez « Mon compte Claude ».';
/** Ce que l'accord couvre, dit simplement. */
export const CONSENT_TEXT =
  'J’accepte que mes questions et les éléments des projets que j’interroge partent chez Anthropic, hors de ce poste, après masquage des noms de personnes. Je pourrai désactiver l’assistant à tout moment.';

/** Classes proposées cochées dans l'écran (la personne les décoche avant l'accord si elle le souhaite). */
const PROPOSED_CLASSES: readonly DataClassKey[] = ['project.long-text', 'project.people'];
const CLASS_TEXT: Record<DataClassKey, string> = {
  'project.long-text': 'Descriptions et textes longs des éléments (recommandé : sans eux, l’assistant ne voit que les titres, états et dates)',
  'project.people': 'Personnes nommées dans les éléments (responsable, participants…), masquées avant l’envoi',
  'project.amounts': 'Montants (budget prévu, engagé, réalisé)',
};

/** Connexion Claude de l'espace (la plus ancienne non retirée), `null` sans connexion. */
export function claudeConnection(configs: readonly ProviderConfig[]): ProviderConfig | null {
  return configs.find((c) => c.providerId === CLAUDE_PROVIDER_ID && !c.archivedAt) ?? null;
}

/** État de la connexion, en une phrase. */
export function claudeState(c: ProviderConfig | null): { tone: 'success' | 'warning' | 'neutral'; text: string } {
  if (!c) return { tone: 'neutral', text: 'Claude n’est pas encore branché.' };
  if (c.enabled && consentAssistants(c.consent).includes('project')) return { tone: 'success', text: `Assistant prêt : Claude, modèle « ${c.model} ».` };
  if (!c.hasKey) return { tone: 'warning', text: 'Clé à saisir.' };
  if (!c.lastTest) return { tone: 'warning', text: 'Clé pas encore vérifiée : saisissez-la de nouveau puis « Vérifier la clé ».' };
  if (!c.lastTest.ok) return { tone: 'warning', text: 'Le dernier test de la clé a échoué.' };
  return { tone: 'warning', text: 'Clé vérifiée : il reste à donner votre accord pour activer l’assistant.' };
}

export function AssistantPage() {
  const configs = useQuery(() => call('providers.list', {}), [], (n) => n.some((x) => x.entityKind === 'provider'));
  const claude = claudeConnection(configs.data ?? []);
  const ready = projectAssistantConnections(configs.data ?? []);
  return (
    <div className="page assistant-page">
      <header className="page-header">
        <h1>Assistant IA</h1>
        <p className="muted">Posez des questions sur tous vos projets, ou sur un seul. L’assistant répond à partir de leurs actions, décisions, livrables, réunions et documents, et cite ses sources.</p>
      </header>
      {configs.error && <ErrorBanner error={configs.error} />}
      {configs.data !== undefined && <WaySetup configs={configs.data} claude={claude} onChanged={() => configs.reload()} />}
      {ready.length > 0 && <AskChooser connections={ready} onConsentChanged={() => configs.reload()} />}
    </div>
  );
}

/** Choix de la façon de brancher l'assistant, puis la connexion correspondante. */
function WaySetup({ configs, claude, onChanged }: { configs: readonly ProviderConfig[]; claude: ProviderConfig | null; onChanged: () => void }) {
  const uid = useId();
  const [way, setWay] = useState<AssistantWay | null>(() => initialWay(configs));
  return (
    <>
      <fieldset className="card assistant-ways" data-assistant-ways>
        <legend>Brancher l’assistant avec</legend>
        {ASSISTANT_WAYS.map((w) => {
          const c = connectionFor(configs, w.providers);
          return (
            <label key={w.key} className="checkbox-row" data-assistant-way={w.key}>
              <input type="radio" name={`${uid}-way`} checked={way === w.key} onChange={() => setWay(w.key)} /> {w.label}
              {c?.enabled ? ' (activé)' : ''} <span className="small muted">— {w.hint}</span>
            </label>
          );
        })}
      </fieldset>
      {way === 'claude-key' && <ClaudeSetup config={claude} onChanged={onChanged} />}
      {way === 'claude-account' && <ClaudeAccountSetup config={connectionFor(configs, ['claude-code'])} onChanged={onChanged} />}
      {way === 'chatgpt-account' && <ChatGptAccountSetup config={connectionFor(configs, ['chatgpt-account'])} onChanged={onChanged} />}
      {way === 'local' && <LocalAiSetup configs={configs} onChanged={onChanged} />}
    </>
  );
}

function TestSteps({ test }: { test: ProviderTestResult }) {
  return (
    <ul className="small" data-claude-test={test.ok ? 'ok' : 'echec'}>
      {test.steps.map((s) => (
        <li key={s.label}>
          <CheckSign ok={s.ok} /> {s.label} : {s.detail}
        </li>
      ))}
    </ul>
  );
}

function ClaudeSetup({ config, onChanged }: { config: ProviderConfig | null; onChanged: () => void }) {
  const uid = useId();
  const [key, setKey] = useState('');
  const [editKey, setEditKey] = useState(false);
  const [result, setResult] = useState<ClaudeConnection | null>(null);
  const [classes, setClasses] = useState<DataClassKey[]>([...PROPOSED_CLASSES]);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const state = claudeState(config);
  const active = state.tone === 'success';
  const models = (config?.options.models ?? []).filter((m) => m.source === 'listed').map((m) => m.id);
  const testOk = !!config?.lastTest?.ok && config.hasKey;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  // Clé absente, jamais vérifiée ou refusée au dernier essai : le champ de la clé reste ouvert.
  const showKeyForm = !config || !config.hasKey || !config.lastTest?.ok || editKey;
  const modelChoice = (
    <>
      {config?.hasKey && models.length > 0 && (
        <FormField label="Modèle" htmlFor={`${uid}-model`} hint="Liste lue auprès d’Anthropic. Le premier « Opus » est proposé : le plus capable ; un « Sonnet » ou un « Haiku » répond plus vite et coûte moins cher. Changer de modèle demande de redonner votre accord.">
          <select
            id={`${uid}-model`}
            value={config.model ?? ''}
            disabled={busy}
            onChange={(e) => {
              const model = e.target.value;
              void run(async () => {
                await call('providers.update', { id: config.id, rev: config.rev, model });
                const test = await call('providers.test', { id: config.id });
                setResult({ config, test, models });
              });
            }}
          >
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </FormField>
      )}

    </>
  );

  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-claude-setup>
      <h2 id={`${uid}-title`}>Connexion à Claude par clé API</h2>
      <p data-claude-state={state.tone}>
        <Badge tone={state.tone}>{active ? 'Prêt' : config ? 'À terminer' : 'Non branché'}</Badge> {state.text}
      </p>

      {showKeyForm && (
        <>
          {/* S1 (D-431) : une phrase visible, l'explication repliée. */}
          <div data-subscription-note>
            <MoreHelp lead="Un abonnement Claude (Pro, Max…) ne suffit pas : il faut une clé API, facturée à part." label="Pourquoi ?">
              <p>{SUBSCRIPTION_NOTE}</p>
            </MoreHelp>
          </div>
          <FormField label="Clé API Anthropic" htmlFor={`${uid}-key`} hint="Elle commence en général par « sk-ant- ». Elle est gardée dans le coffre de ce poste, jamais dans l’Espace de travail ni ses sauvegardes.">
            <input id={`${uid}-key`} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
          </FormField>
          <div className="providers-actions">
            <Button
              variant="primary"
              disabled={busy || key.trim().length < 4}
              onClick={() =>
                run(async () => {
                  const r = await call('providers.connectClaude', { key: key.trim() });
                  setKey('');
                  setEditKey(false);
                  setResult(r);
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
      {result && <TestSteps test={result.test} />}
      {!result && config?.lastTest && !config.lastTest.ok && <TestSteps test={config.lastTest} />}

      {!active && modelChoice}
      {config && testOk && !active && (
        <div className="assistant-consent" data-claude-consent>
          <h3>Ce qui peut partir chez Anthropic</h3>
          <p className="small muted">Toujours : votre question, le nom et l’étape du projet, et pour chaque élément sa référence, son type, son titre, son état, son étape et ses dates. En plus, si vous le cochez :</p>
          {DATA_CLASS_KEYS.map((k) => (
            <label key={k} className="checkbox-row">
              <input type="checkbox" checked={classes.includes(k)} onChange={(e) => setClasses((c) => (e.target.checked ? DATA_CLASS_KEYS.filter((x) => x === k || c.includes(x)) : c.filter((x) => x !== k)))} />{' '}
              {CLASS_TEXT[k]}
            </label>
          ))}
          <label className="checkbox-row">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /> {CONSENT_TEXT}
          </label>
          <div className="providers-actions">
            <Button
              variant="primary"
              disabled={busy || !accepted}
              onClick={() =>
                run(async () => {
                  const enabled = await call('providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: [...CONSENT_ASSISTANTS] });
                  await call('assistantSettings.setDataClasses', { classes });
                  if (classes.length) await call('assistantSettings.acceptDataClasses', { configId: enabled.id, classes, consent: true });
                  setAccepted(false);
                  setResult(null);
                })
              }
            >
              Activer l’assistant
            </Button>
          </div>
        </div>
      )}

      {config && testOk && <VerificationPanel config={config} disabled={busy} onBusy={setBusy} onDone={() => onChanged()} />}

      {active && (
        <details className="providers-details" data-claude-settings>
          <summary>Réglages de la connexion</summary>
          {modelChoice}
        </details>
      )}
      {config && (
        <div className="providers-actions">
          {!showKeyForm && (
            <Button size="sm" disabled={busy} onClick={() => setEditKey(true)}>
              Changer de clé
            </Button>
          )}
          {active && (
            <Button size="sm" disabled={busy} onClick={() => run(async () => void (await call('providers.disable', { id: config.id, rev: config.rev })))}>
              Désactiver l’assistant
            </Button>
          )}
        </div>
      )}
      <ErrorBanner error={error} />
      <p className="small muted">Réglages avancés (délai, limite de longueur, autres fournisseurs, IA installée sur ce poste) : rubrique « Services d’IA ».</p>
    </section>
  );
}

/** Connexions prêtes dont l'accord nomme aussi « Tous les projets ». */
export function portfolioConnections(ready: readonly ProviderConfig[]): ProviderConfig[] {
  return ready.filter((c) => consentAssistants(c.consent).includes(PORTFOLIO_ASSISTANT));
}

/** Texte de l'extension de l'accord (connexion activée avant l'assistant « Tous les projets »). */
export const PORTFOLIO_CONSENT_TEXT =
  'J’accepte que mes questions, l’état de chacun de mes projets en cours et les éléments trouvés pour mes questions dans tous mes projets partent vers la connexion choisie, dans les mêmes conditions que pour un projet (noms de personnes masqués hors de ce poste).';

function AskChooser({ connections, onConsentChanged }: { connections: readonly ProviderConfig[]; onConsentChanged: () => void }) {
  const uid = useId();
  const nav = useNavigation();
  const [scope, setScope] = useState<'all' | 'one'>('all');
  const portfolio = portfolioConnections(connections);
  return (
    <>
      <fieldset className="assistant-scope" data-assistant-scope>
        <legend>Interroger</legend>
        <label className="checkbox-row">
          <input type="radio" name={`${uid}-scope`} checked={scope === 'all'} onChange={() => setScope('all')} /> Tous mes projets
        </label>
        <label className="checkbox-row">
          <input type="radio" name={`${uid}-scope`} checked={scope === 'one'} onChange={() => setScope('one')} /> Un projet
        </label>
      </fieldset>
      {scope === 'one' ? (
        <ProjectChooser connections={connections} />
      ) : portfolio.length > 0 ? (
        <PortfolioConversation
          connections={portfolio}
          onOpenSource={(s) => {
            if (s.projectId) nav.navigate({ kind: 'project', projectId: s.projectId, ...(s.itemId ? { itemId: s.itemId } : {}) });
          }}
        />
      ) : (
        <ExtendConsent config={connections[0]!} onDone={onConsentChanged} />
      )}
    </>
  );
}

/** Accord à étendre : une connexion activée avant D-354 ne couvre pas « Tous les projets » (nouvel accord exigé). */
function ExtendConsent({ config, onDone }: { config: ProviderConfig; onDone: () => void }) {
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  return (
    <section className="card" data-portfolio-consent>
      <h2>Tous mes projets</h2>
      <p className="small">
        L’accord donné pour « {config.label} » ne couvre pas encore les questions sur tous vos projets. Pour les poser, donnez cet accord : le reste de votre accord (assistants et données
        autorisés) est gardé tel quel.
      </p>
      <label className="checkbox-row">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /> {PORTFOLIO_CONSENT_TEXT}
      </label>
      <div className="providers-actions">
        <Button
          variant="primary"
          disabled={busy || !accepted}
          onClick={() => {
            setBusy(true);
            setError(null);
            void (async () => {
              try {
                // L'accord renouvelé garde exactement les assistants déjà nommés et n'ajoute que « Tous les projets ». L'accord
                // par classe suit la date de l'accord général : seules les classes que cette connexion couvrait déjà sont
                // redonnées (lues avant le renouvellement), jamais une classe de plus.
                const before = await call('assistantSettings.dataClasses', undefined);
                const covered = before.accords.find((a) => a.configId === config.id)?.covered ?? [];
                const enabled = await call('providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: [...consentAssistants(config.consent).filter((a) => a !== PORTFOLIO_ASSISTANT), PORTFOLIO_ASSISTANT] });
                if (covered.length) await call('assistantSettings.acceptDataClasses', { configId: enabled.id, classes: covered, consent: true });
              } catch (e) {
                setError(toApiError(e));
              } finally {
                setBusy(false);
                onDone();
              }
            })();
          }}
        >
          Donner l’accord
        </Button>
      </div>
      <ErrorBanner error={error} />
    </section>
  );
}

function ProjectChooser({ connections }: { connections: readonly ProviderConfig[] }) {
  const uid = useId();
  const nav = useNavigation();
  const projects = useQuery(() => call('projects.list', {}), [], (n) => n.some((x) => x.entityKind === 'project'));
  const [projectId, setProjectId] = useState('');
  const list = (projects.data ?? []).filter((p) => p.status === 'active');
  const chosen = list.find((p) => p.id === projectId) ?? list[0] ?? null;
  const detail = useQuery(() => (chosen ? call('projects.get', { id: chosen.id }) : Promise.resolve(null)), [chosen?.id], (n) => n.some((x) => x.entityKind === 'project'));
  const items = useQuery(async () => (chosen ? { projectId: chosen.id, rows: await call('items.list', { projectId: chosen.id }) } : null), [chosen?.id], (n) => n.some((x) => x.entityKind === 'item'));
  if (projects.data !== undefined && list.length === 0) return <EmptyState title="Aucun projet actif">Créez un projet pour interroger l’assistant.</EmptyState>;
  return (
    <section className="assistant-ask" aria-label="Poser une question">
      <FormField label="Projet" htmlFor={`${uid}-project`}>
        <select id={`${uid}-project`} value={chosen?.id ?? ''} onChange={(e) => setProjectId(e.target.value)}>
          {list.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </FormField>
      {/* `useQuery` garde le projet précédent pendant la lecture ou après un échec : jamais ses données pour une question sur un autre. */}
      {chosen && detail.data?.project.id === chosen.id && items.data?.projectId === chosen.id && (
        <AssistantConversation
          key={chosen.id}
          projectId={chosen.id}
          typeKeys={detail.data.method.definition.objectTypes.map((t) => t.key)}
          items={items.data.rows}
          project={detail.data.project}
          method={detail.data.method}
          onOpenItem={(itemId) => nav.navigate({ kind: 'project', projectId: chosen.id, tab: 'assistants', itemId })}
          connections={connections}
        />
      )}
    </section>
  );
}
