/**
 * Brancher l'assistant (D-430) : quatre façons, au choix de la personne, dans la rubrique « Assistant IA ».
 *
 * - **Mon compte Claude** : Claude Code installé sur le poste, connecté par la personne (`providers.connectClaudeCode`) ;
 * - **Mon compte ChatGPT** : connexion par la page d'OpenAI dans le navigateur (`providers.connectChatGpt`) ;
 * - **Une clé API Claude** : la connexion d'avant (`ClaudeSetup` de `AssistantPage.tsx`) ;
 * - **Une IA installée sur ce poste** : Ollama ou LM Studio, adresse locale ; rien ne quitte le poste si le modèle y tourne
 *   (un modèle en ligne d'Ollama, nom contenant « cloud », est traité comme une IA en ligne : RES-02).
 *
 * Chaque façon finit par le même accord (`ConsentBlock`) et la même vérification ; les réglages fins restent dans
 * « Services d’IA ».
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ProviderConfig, ProviderTestResult } from '../../../core/contracts/api/providers';
import { CLAUDE_CODE_MODELS, CLAUDE_CODE_PROVIDER_ID } from '../../../core/providers/claude-code';
import { CONSENT_ASSISTANTS, consentAssistants } from '../../../core/providers/consent';
import { isOnlineModel, modelOptionLabel } from '../../../core/providers/endpoint';
import { DATA_CLASS_KEYS, type DataClassKey } from '../../../core/providers/data-classes';
import { call, toApiError, type ApiError } from '../../api/client';
import { Badge, Button, ErrorBanner, FormField } from '../../components/ui';
import { VerificationPanel } from './VerificationPanel';

export const CHATGPT_PROVIDER = 'chatgpt-account';
export const LOCAL_PROVIDERS = ['ollama', 'lmstudio'] as const;

/** Les façons de brancher l'assistant, dans l'ordre de l'écran. */
export const ASSISTANT_WAYS = [
  { key: 'claude-account', providers: [CLAUDE_CODE_PROVIDER_ID], label: 'Mon compte Claude (abonnement Pro ou Max)', hint: 'Par Claude Code, installé sur ce poste et connecté à votre compte. Sans clé API.' },
  { key: 'chatgpt-account', providers: [CHATGPT_PROVIDER], label: 'Mon compte ChatGPT (abonnement Plus ou Pro)', hint: 'Connexion par la page d’OpenAI dans votre navigateur. Sans clé API.' },
  { key: 'claude-key', providers: ['anthropic'], label: 'Une clé API Claude (Anthropic)', hint: 'Facturée à part de l’abonnement, selon l’usage.' },
  { key: 'local', providers: [...LOCAL_PROVIDERS], label: 'Une IA installée sur ce poste (Ollama, LM Studio)', hint: 'Rien ne quitte le poste si le modèle y tourne. L’IA doit être installée et démarrée.' },
] as const;
export type AssistantWay = (typeof ASSISTANT_WAYS)[number]['key'];

/** Façon proposée à l'ouverture : celle d'une connexion prête, sinon d'une connexion commencée, sinon aucune. */
export function initialWay(configs: readonly ProviderConfig[]): AssistantWay | null {
  const live = configs.filter((c) => !c.archivedAt);
  const of = (c: ProviderConfig) => ASSISTANT_WAYS.find((w) => (w.providers as readonly string[]).includes(c.providerId))?.key ?? null;
  const ready = live.find((c) => c.enabled && of(c));
  if (ready) return of(ready);
  const started = live.find((c) => of(c));
  return started ? of(started) : null;
}

/** Connexion de l'espace pour une façon (la plus ancienne non retirée). */
export function connectionFor(configs: readonly ProviderConfig[], providers: readonly string[]): ProviderConfig | null {
  return configs.find((c) => providers.includes(c.providerId) && !c.archivedAt) ?? null;
}

/** Ce que l'accord couvre, dit simplement, selon la destination. */
export function consentText(c: ProviderConfig): string {
  if (!c.sendsOutside) return 'J’accepte que mes questions et les éléments des projets que j’interroge soient lus par l’IA installée sur ce poste (rien ne quitte le poste si ce programme fait lui-même le calcul). Je pourrai désactiver l’assistant à tout moment.';
  // Modèle en ligne servi par un programme de ce poste (Ollama, RES-02) : le service en ligne de ce modèle, pas « ce poste ».
  const who =
    c.providerId === CHATGPT_PROVIDER
      ? 'OpenAI (ChatGPT)'
      : c.providerId === CLAUDE_CODE_PROVIDER_ID || c.providerId === 'anthropic'
        ? 'Anthropic'
        : isOnlineModel(c.model)
          ? `le service en ligne du modèle « ${c.model ?? ''} »`
          : c.destination.replace(/^hors du poste : /, '');
  return `J’accepte que mes questions et les éléments des projets que j’interroge partent chez ${who}, hors de ce poste, après masquage des noms de personnes. Je pourrai désactiver l’assistant à tout moment.`;
}

/** Classes proposées cochées (la personne les décoche avant l'accord si elle le souhaite). */
const PROPOSED_CLASSES: readonly DataClassKey[] = ['project.long-text', 'project.people'];
export const CLASS_TEXT: Record<DataClassKey, string> = {
  'project.long-text': 'Descriptions et textes longs des éléments (recommandé : sans eux, l’assistant ne voit que les titres, états et dates)',
  'project.people': 'Personnes nommées dans les éléments (responsable, participants…), masquées avant l’envoi',
  'project.amounts': 'Montants (budget prévu, engagé, réalisé)',
};

export function TestSteps({ test }: { test: ProviderTestResult }) {
  return (
    <ul className="small" data-claude-test={test.ok ? 'ok' : 'echec'}>
      {test.steps.map((s) => (
        <li key={s.label}>
          {s.ok ? '✓' : '✗'} {s.label} : {s.detail}
        </li>
      ))}
    </ul>
  );
}

/** Lanceur commun : occupé, erreur lisible, rechargement à la fin. */
export function useRunner(onChanged: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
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
  return { busy, setBusy, error, run };
}

export function isActive(c: ProviderConfig | null): boolean {
  return !!c && c.enabled && consentAssistants(c.consent).includes('project');
}

/** Accord : classes de données, case explicite, activation de tous les assistants (comme la connexion par clé). */
export function ConsentBlock({ config, busy, run, title, onActivated }: { config: ProviderConfig; busy: boolean; run: (fn: () => Promise<void>) => Promise<void>; title: string; onActivated?: () => void }) {
  const [classes, setClasses] = useState<DataClassKey[]>([...PROPOSED_CLASSES]);
  const [accepted, setAccepted] = useState(false);
  return (
    <div className="assistant-consent" data-claude-consent>
      <h3>{title}</h3>
      <p className="small muted">Toujours : votre question, le nom et l’étape du projet, et pour chaque élément sa référence, son type, son titre, son état, son étape et ses dates. En plus, si vous le cochez :</p>
      {DATA_CLASS_KEYS.map((k) => (
        <label key={k} className="checkbox-row">
          <input type="checkbox" checked={classes.includes(k)} onChange={(e) => setClasses((c) => (e.target.checked ? DATA_CLASS_KEYS.filter((x) => x === k || c.includes(x)) : c.filter((x) => x !== k)))} /> {CLASS_TEXT[k]}
        </label>
      ))}
      <label className="checkbox-row">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /> {consentText(config)}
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
              onActivated?.();
            })
          }
        >
          Activer l’assistant
        </Button>
      </div>
    </div>
  );
}

/** Choix du modèle parmi ceux de la connexion, puis test du réglage. */
function ModelPicker({ config, busy, run, onTest, hint }: { config: ProviderConfig; busy: boolean; run: (fn: () => Promise<void>) => Promise<void>; onTest: (t: ProviderTestResult) => void; hint: string }) {
  const uid = useId();
  const models = (config.options.models ?? []).map((m) => m.id);
  if (!models.length) return null;
  return (
    <FormField label="Modèle" htmlFor={`${uid}-model`} hint={hint}>
      <select
        id={`${uid}-model`}
        value={config.model ?? ''}
        disabled={busy}
        onChange={(e) => {
          const model = e.target.value;
          void run(async () => {
            await call('providers.update', { id: config.id, rev: config.rev, model });
            onTest(await call('providers.test', { id: config.id }));
          });
        }}
      >
        {!config.model && <option value="">Choisissez un modèle</option>}
        {(config.options.models ?? []).map((m) => (
          <option key={m.id} value={m.id}>
            {modelOptionLabel(m.label ?? m.id, m.id)}
          </option>
        ))}
      </select>
    </FormField>
  );
}

/** Partie basse commune : accord, vérification, désactivation ou déconnexion. */
function Finish({ config, busy, setBusy, run, onChanged, title, extra }: { config: ProviderConfig; busy: boolean; setBusy: (b: boolean) => void; run: (fn: () => Promise<void>) => Promise<void>; onChanged: () => void; title: string; extra?: ReactNode }) {
  const active = isActive(config);
  const testOk = !!config.lastTest?.ok && !!config.lastTest.current;
  return (
    <>
      {testOk && !active && <ConsentBlock config={config} busy={busy} run={run} title={title} />}
      {testOk && <VerificationPanel config={config} disabled={busy} onBusy={setBusy} onDone={() => onChanged()} />}
      <div className="providers-actions">
        {active && (
          <Button size="sm" disabled={busy} onClick={() => run(async () => void (await call('providers.disable', { id: config.id, rev: config.rev })))}>
            Désactiver l’assistant
          </Button>
        )}
        {extra}
      </div>
    </>
  );
}

function stateLine(config: ProviderConfig | null, ready: string, missing: string): { tone: 'success' | 'warning' | 'neutral'; text: string } {
  if (!config) return { tone: 'neutral', text: missing };
  if (isActive(config)) return { tone: 'success', text: `${ready}, modèle « ${config.model ?? ''} ».` };
  if (config.lastTest?.ok && config.lastTest.current) return { tone: 'warning', text: 'Connexion vérifiée : il reste à donner votre accord pour activer l’assistant.' };
  return { tone: 'warning', text: 'Connexion à terminer.' };
}

function StateBadge({ s }: { s: { tone: 'success' | 'warning' | 'neutral'; text: string } }) {
  return (
    <p data-claude-state={s.tone}>
      <Badge tone={s.tone}>{s.tone === 'success' ? 'Prêt' : s.tone === 'warning' ? 'À terminer' : 'Non branché'}</Badge> {s.text}
    </p>
  );
}

/* ---------------------------------------------------------------- Compte Claude (Claude Code du poste) */

export function ClaudeAccountSetup({ config, onChanged }: { config: ProviderConfig | null; onChanged: () => void }) {
  const uid = useId();
  const { busy, setBusy, error, run } = useRunner(onChanged);
  const [model, setModel] = useState<(typeof CLAUDE_CODE_MODELS)[number]['id']>((CLAUDE_CODE_MODELS.find((m) => m.id === config?.model)?.id ?? 'sonnet'));
  const [test, setTest] = useState<ProviderTestResult | null>(null);
  const shown = test ?? (config?.lastTest && !config.lastTest.ok ? config.lastTest : null);
  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-claude-account-setup>
      <h2 id={`${uid}-title`}>Mon compte Claude</h2>
      <StateBadge s={stateLine(config, 'Assistant prêt : Claude par votre compte', 'Votre compte Claude n’est pas encore branché.')} />
      {!isActive(config) && (
        <div className="banner" data-claude-code-steps>
          <strong>Votre abonnement Claude passe par Claude Code, le programme d’Anthropic installé sur ce poste.</strong> Anthropic ne permet pas à un autre logiciel de se connecter à votre
          compte claude.ai ; il permet en revanche d’utiliser Claude Code avec votre propre compte. Project OS le lance sans lui donner aucun outil (ni fichier, ni commande, ni Internet) et ne voit
          jamais vos identifiants.
          <ol className="small">
            <li>Installez Claude Code avec l’installateur d’Anthropic (code.claude.com, rubrique « Installation »).</li>
            <li>Ouvrez un terminal, tapez « claude », puis connectez-vous avec votre compte Claude (une seule fois).</li>
            <li>Revenez ici et cliquez sur « Vérifier Claude Code ».</li>
          </ol>
        </div>
      )}
      <FormField label="Modèle" htmlFor={`${uid}-model`} hint="Claude Code prend toujours la dernière version du modèle choisi. Changer de modèle demande de redonner votre accord.">
        <select id={`${uid}-model`} value={model} disabled={busy} onChange={(e) => setModel(e.target.value as typeof model)}>
          {CLAUDE_CODE_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </FormField>
      <div className="providers-actions">
        <Button
          variant={isActive(config) ? 'secondary' : 'primary'}
          disabled={busy}
          onClick={() =>
            run(async () => {
              const r = await call('providers.connectClaudeCode', { model });
              setTest(r.test);
            })
          }
        >
          {busy ? 'Vérification…' : 'Vérifier Claude Code'}
        </Button>
      </div>
      {shown && <TestSteps test={shown} />}
      {config && <Finish config={config} busy={busy} setBusy={setBusy} run={run} onChanged={onChanged} title="Ce qui peut partir chez Anthropic" />}
      <ErrorBanner error={error} />
    </section>
  );
}

/* ---------------------------------------------------------------------------------- Compte ChatGPT */

export function ChatGptAccountSetup({ config, onChanged }: { config: ProviderConfig | null; onChanged: () => void }) {
  const uid = useId();
  const { busy, setBusy, error, run } = useRunner(onChanged);
  const [test, setTest] = useState<ProviderTestResult | null>(null);
  const account = config?.account ?? null;
  const pending = account?.pending ?? null;
  const connected = !!config?.hasKey;
  // Connexion en cours dans le navigateur : l'écran relit la connexion toutes les 2 secondes jusqu'au retour.
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(onChanged, 2000);
    return () => clearInterval(t);
  }, [pending, onChanged]);
  // Compte tout juste connecté : les modèles de l'abonnement sont lus une fois (test sans modèle choisi).
  const listedOnce = useRef<string | null>(null);
  // Réglage et lanceur lus au moment de l'effet, qui ne repart qu'au changement de compte ou de connexion.
  const latest = useRef({ config, run });
  latest.current = { config, run };
  useEffect(() => {
    const { config, run } = latest.current;
    if (!config || !connected || (config.options.models ?? []).length || listedOnce.current === config.id) return;
    listedOnce.current = config.id;
    void run(async () => setTest(await call('providers.test', { id: config.id })));
  }, [config?.id, connected]);
  const shown = test && (!test.ok || !config?.model) ? test : config?.lastTest && !config.lastTest.ok && config.model ? config.lastTest : null;
  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-chatgpt-setup>
      <h2 id={`${uid}-title`}>Mon compte ChatGPT</h2>
      <StateBadge s={connected ? stateLine(config, 'Assistant prêt : ChatGPT par votre compte', '') : { tone: config ? 'warning' : 'neutral', text: 'Votre compte ChatGPT n’est pas encore connecté.' }} />
      {connected && account?.name && <p className="small" data-chatgpt-account>Compte connecté : {account.name}.</p>}
      {!connected && !pending && (
        <>
          <p className="small">
            La page de connexion d’OpenAI s’ouvre dans votre navigateur. L’usage de l’assistant compte dans les limites de votre abonnement ChatGPT (Plus ou Pro), sans clé API ni facture à part.
            La connexion est gardée dans le coffre de ce poste, jamais dans l’espace ni ses sauvegardes.
          </p>
          <div className="providers-actions">
            <Button variant="primary" disabled={busy} onClick={() => run(async () => void (await call('providers.connectChatGpt', undefined)))}>
              Se connecter avec ChatGPT
            </Button>
          </div>
        </>
      )}
      {pending && config && (
        <div className="banner" data-chatgpt-pending>
          {pending.opened ? 'La page de connexion d’OpenAI est ouverte dans votre navigateur : connectez-vous, puis revenez ici.' : 'Ouvrez cette adresse dans votre navigateur pour vous connecter, puis revenez ici :'}
          {!pending.opened && (
            <p className="small">
              <code>{pending.authorizationUrl}</code>
            </p>
          )}
          <div className="providers-actions">
            <Button size="sm" disabled={busy} onClick={() => run(async () => void (await call('providers.cancelChatGpt', { id: config.id })))}>
              Annuler
            </Button>
          </div>
        </div>
      )}
      {account?.lastError && !pending && !connected && (
        <p className="small" role="alert" data-chatgpt-error>
          {account.lastError}
        </p>
      )}
      {config && connected && <ModelPicker config={config} busy={busy} run={run} onTest={setTest} hint="Modèles de votre abonnement, lus auprès d’OpenAI. Changer de modèle demande de redonner votre accord." />}
      {shown && <TestSteps test={shown} />}
      {config && connected && (
        <Finish
          config={config}
          busy={busy}
          setBusy={setBusy}
          run={run}
          onChanged={onChanged}
          title="Ce qui peut partir chez OpenAI"
          extra={
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (config.enabled) await call('providers.disable', { id: config.id, rev: config.rev });
                  await call('providers.clearKey', { id: config.id });
                  setTest(null);
                })
              }
            >
              Se déconnecter
            </Button>
          }
        />
      )}
      <ErrorBanner error={error} />
    </section>
  );
}

/* --------------------------------------------------------------------------- IA installée sur ce poste */

const LOCAL_LABELS: Record<(typeof LOCAL_PROVIDERS)[number], string> = { ollama: 'Ollama', lmstudio: 'LM Studio' };

export function LocalAiSetup({ configs, onChanged }: { configs: readonly ProviderConfig[]; onChanged: () => void }) {
  const uid = useId();
  const { busy, setBusy, error, run } = useRunner(onChanged);
  const existing = connectionFor(configs, LOCAL_PROVIDERS);
  const [engine, setEngine] = useState<(typeof LOCAL_PROVIDERS)[number]>((existing?.providerId as (typeof LOCAL_PROVIDERS)[number] | undefined) ?? 'ollama');
  const config = configs.find((c) => c.providerId === engine && !c.archivedAt) ?? null;
  const [test, setTest] = useState<ProviderTestResult | null>(null);
  const shown = test ?? (config?.lastTest && !config.lastTest.ok ? config.lastTest : null);
  // Modèle en ligne (nom contenant « cloud », RES-02) : distinct d'une adresse d'un autre poste du réseau.
  const online = isOnlineModel(config?.model);
  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-local-ai-setup>
      <h2 id={`${uid}-title`}>IA installée sur ce poste</h2>
      <StateBadge s={stateLine(config, online ? `Assistant prêt : ${LOCAL_LABELS[engine]}, modèle en ligne` : `Assistant prêt : ${LOCAL_LABELS[engine]} sur ce poste`, 'Aucune IA de ce poste n’est encore branchée.')} />
      <p className="small">
        Installez et démarrez Ollama (ollama.com) ou LM Studio (lmstudio.ai), téléchargez-y un modèle, puis cliquez sur « Détecter ». Vos données ne quittent pas le poste si le modèle y
        tourne ; les réponses dépendent de la puissance du poste et du modèle choisi. Certains modèles d’Ollama passent par Internet (nom contenant « cloud ») : Project OS les traite comme
        une IA en ligne et masque les noms, montants et coordonnées avant l’envoi.
      </p>
      <fieldset className="assistant-scope">
        <legend>Logiciel</legend>
        {LOCAL_PROVIDERS.map((p) => (
          <label key={p} className="checkbox-row">
            <input type="radio" name={`${uid}-engine`} checked={engine === p} onChange={() => setEngine(p)} /> {LOCAL_LABELS[p]}
          </label>
        ))}
      </fieldset>
      <div className="providers-actions">
        <Button
          variant={isActive(config) ? 'secondary' : 'primary'}
          disabled={busy}
          onClick={() =>
            run(async () => {
              const c = config ?? (await call('providers.create', { providerId: engine }));
              setTest(await call('providers.test', { id: c.id }));
            })
          }
        >
          {busy ? 'Recherche…' : 'Détecter'}
        </Button>
      </div>
      {config && <ModelPicker config={config} busy={busy} run={run} onTest={setTest} hint="Modèles de ce logiciel. Changer de modèle demande de redonner votre accord." />}
      {online && (
        <p className="banner small" data-online-model>
          Ce modèle tourne en ligne, pas sur ce poste : vos données quittent le poste, après masquage des noms de personnes. Pour les garder sur le poste, choisissez un modèle téléchargé.
        </p>
      )}
      {shown && <TestSteps test={shown} />}
      {config && <Finish config={config} busy={busy} setBusy={setBusy} run={run} onChanged={onChanged} title={online ? 'Ce qui peut partir chez le service en ligne de ce modèle' : config.sendsOutside ? 'Ce qui peut partir hors de ce poste' : 'Ce que l’IA de ce poste pourra lire'} />}
      <ErrorBanner error={error} />
    </section>
  );
}
