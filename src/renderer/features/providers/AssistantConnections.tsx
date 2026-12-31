/**
 * Brancher l'assistant (D-430) : quatre façons, au choix de la personne, dans la rubrique « Assistant IA ».
 *
 * - **Mon compte Claude** : Claude Code installé sur le poste, connecté par la personne (`providers.connectClaudeCode`) ;
 * - **Mon compte ChatGPT** : connexion par la page d'OpenAI dans le navigateur (`providers.connectChatGpt`) ;
 * - **Une clé API** : Claude, OpenAI, Gemini ou Mistral (`KeySetup.tsx`, `providers.connectKey`, D-581) ;
 * - **Une IA installée sur ce poste** : Ollama ou LM Studio, adresse locale, rien ne quitte le poste.
 *
 * Chaque façon finit par le même accord (`ConsentBlock`) et la même vérification ; les réglages fins restent dans
 * « Services d’IA ».
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { DataClassesState } from '../../../core/contracts/api/assistantSettings';
import type { ProviderConfig, ProviderTestResult } from '../../../core/contracts/api/providers';
import { CLAUDE_CODE_MODELS, CLAUDE_CODE_PROVIDER_ID } from '../../../core/providers/claude-code';
import { assistantModels, isServiceAddress, KEY_SERVICE_IDS, keyService } from '../../../core/providers/key-services';
import { CONSENT_ASSISTANTS, consentAssistants } from '../../../core/providers/consent';
import { endpointOf, placeName } from '../../../core/providers/endpoint';
import { DATA_CLASS_KEYS, dataClass, sameClasses, type DataClassKey } from '../../../core/providers/data-classes';
import { call, platform } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { VerificationPanel } from './VerificationPanel';
import { UsageLine } from './conversation-parts';
import { LocalModelAdvice, MeasureAi } from './LocalModelHelp';
import { CopyButton } from '../../components/CopyButton';
import { MoreHelp } from '../../components/MoreHelp';
import { CheckSign } from '../../components/icons';
import { RichLinkButton } from '../../components/rich-editor/RichLinkButton';
import { useRunner } from '../../components/use-runner';

export const CHATGPT_PROVIDER = 'chatgpt-account';
/** Page de ChatGPT qui montre l'usage de l'abonnement (recommandation d'OpenAI). */
const CHATGPT_USAGE_PAGE = 'https://chatgpt.com/settings/usage';
export const LOCAL_PROVIDERS = ['ollama', 'lmstudio'] as const;

/** Les façons de brancher l'assistant, dans l'ordre de l'écran. */
export const ASSISTANT_WAYS = [
  { key: 'claude-account', providers: [CLAUDE_CODE_PROVIDER_ID], label: 'Mon compte Claude (abonnement Pro ou Max)', hint: 'Par Claude Code, installé sur ce poste et connecté à votre compte. Sans clé API.' },
  { key: 'chatgpt-account', providers: [CHATGPT_PROVIDER], label: 'Mon compte ChatGPT (abonnement Plus ou Pro)', hint: 'Connexion par la page d’OpenAI dans votre navigateur. Sans clé API.' },
  { key: 'key', providers: [...KEY_SERVICE_IDS], label: 'Une clé API (Claude, OpenAI, Gemini, Mistral)', hint: 'Facturée à part de l’abonnement, selon l’usage.' },
  { key: 'local', providers: [...LOCAL_PROVIDERS], label: 'Une IA installée sur ce poste (Ollama, LM Studio)', hint: 'Rien ne quitte le poste. L’IA doit être installée et démarrée.' },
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

/** Destinataire nommé : le service, seulement si l'adresse de la connexion est bien la sienne ; sinon l'adresse. */
export const companyOf = (c: ProviderConfig): string => {
  const service = keyService(c.providerId);
  return service && (!c.sendsOutside || isServiceAddress(c.providerId, c.baseUrl)) ? service.company : c.destination;
};

/** Ce que l'accord couvre, dit simplement, selon la destination. */
export function consentText(c: ProviderConfig): string {
  if (!c.sendsOutside) return 'J’accepte que mes questions et les éléments des projets que j’interroge soient lus par l’IA installée sur ce poste (rien ne quitte le poste). Je pourrai désactiver l’assistant à tout moment.';
  const who = c.providerId === CHATGPT_PROVIDER ? 'OpenAI (ChatGPT)' : c.providerId === CLAUDE_CODE_PROVIDER_ID ? 'Anthropic' : companyOf(c);
  return `J’accepte que mes questions et les éléments des projets que j’interroge partent chez ${who}, hors de ce poste, après masquage des noms de personnes. Je pourrai désactiver l’assistant à tout moment.`;
}

/** Classes proposées cochées tant que rien n'est réglé (la personne les décoche avant l'accord si elle le souhaite). */
const PROPOSED_CLASSES: readonly DataClassKey[] = ['project.long-text', 'project.people'];
/** Ce que chaque case joint : les mots du réglage « Données envoyées à l’IA » (`data-classes.ts`), jamais une autre liste. */
export const CLASS_TEXT: Record<DataClassKey, string> = {
  'project.long-text': `${dataClass('project.long-text').label} : ${dataClass('project.long-text').sent}. Recommandé : sans eux, l’assistant ne voit que les titres, statuts et dates.`,
  'project.people': `${dataClass('project.people').label} : ${dataClass('project.people').sent}. Ils sont masqués avant un envoi hors de ce poste.`,
  'project.amounts': `${dataClass('project.amounts').label} : ${dataClass('project.amounts').sent}. Ils sont masqués avant un envoi hors de ce poste.`,
};

export function TestSteps({ test }: { test: ProviderTestResult }) {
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

export function isActive(c: ProviderConfig | null): boolean {
  return !!c && c.enabled && consentAssistants(c.consent).includes('project');
}

/** Autres connexions activées dont l'accord ne couvre pas ce choix : leurs questions seront refusées tant qu'il n'est pas redonné. */
const accordsToGiveAgain = (setting: DataClassesState, configId: string, classes: readonly DataClassKey[]) =>
  setting.accords.filter((a) => a.configId !== configId && classes.some((k) => !a.covered.includes(k)));

/**
 * Accord : classes de données, case explicite, activation de tous les assistants (comme la connexion par clé). Le réglage des données
 * est commun à toutes les connexions : les cases montrent celui en place, qui n'est réécrit que si le choix change.
 */
export function ConsentBlock({ config, busy, run, title, onActivated }: { config: ProviderConfig; busy: boolean; run: (fn: () => Promise<void>) => Promise<void>; title: string; onActivated?: () => void }) {
  const setting = useQuery(() => call('assistantSettings.dataClasses', undefined), [], (n) => n.some((x) => x.entityKind === 'provider'));
  const [draft, setDraft] = useState<DataClassKey[] | null>(null);
  const [accepted, setAccepted] = useState(false);
  const inPlace = setting.data?.setAt ? setting.data.classes.filter((c) => c.allowed).map((c) => c.key) : null;
  const classes = draft ?? inPlace ?? [...PROPOSED_CLASSES];
  const changes = inPlace === null || !sameClasses(classes, inPlace);
  const again = setting.data && changes ? accordsToGiveAgain(setting.data, config.id, classes) : [];
  return (
    <div className="assistant-consent" data-claude-consent>
      <h3>{title}</h3>
      <p className="small muted">Toujours : votre question, le nom et l’étape du projet, et pour chaque élément sa référence, son type, son titre, son statut, son étape et ses dates. En plus, si vous le cochez :</p>
      {setting.data ? (
        <>
          {DATA_CLASS_KEYS.map((k) => (
            <label key={k} className="checkbox-row">
              <input type="checkbox" checked={classes.includes(k)} onChange={(e) => setDraft(DATA_CLASS_KEYS.filter((x) => (x === k ? e.target.checked : classes.includes(x))))} /> {CLASS_TEXT[k]}
            </label>
          ))}
          <p className="small muted">Ce choix vaut pour toutes les connexions.</p>
          {again.length > 0 && (
            <p className="small" role="status" data-accords-again>
              Il faudra redonner l’accord, dans « Services d’IA », pour : {again.map((a) => a.label).join(', ')}.
            </p>
          )}
        </>
      ) : setting.error ? (
        <ErrorBanner error={setting.error} />
      ) : (
        <Spinner />
      )}
      <label className="checkbox-row">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /> {consentText(config)}
      </label>
      <div className="providers-actions">
        <Button
          variant="primary"
          disabled={busy || !accepted || !setting.data}
          onClick={() =>
            run(async () => {
              const enabled = await call('providers.enable', { id: config.id, rev: config.rev, consent: true, assistants: [...CONSENT_ASSISTANTS] });
              if (changes) await call('assistantSettings.setDataClasses', { classes });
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
export function ModelPicker({ config, busy, run, onTest, hint }: { config: ProviderConfig; busy: boolean; run: (fn: () => Promise<void>) => Promise<void>; onTest: (t: ProviderTestResult) => void; hint: string }) {
  const uid = useId();
  const known = config.options.models ?? [];
  // Modèles utiles à l'assistant seulement (ni son, ni image) ; le modèle en place reste toujours visible.
  const useful = new Set(assistantModels(config.providerId, known.map((m) => m.id)));
  const models = known.filter((m) => useful.has(m.id) || m.id === config.model);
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
            onTest((await call('providers.chooseModel', { id: config.id, model })).test);
          });
        }}
      >
        {!config.model && <option value="">Choisissez un modèle</option>}
        {models.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label ?? m.id}
          </option>
        ))}
      </select>
    </FormField>
  );
}

/** Partie basse commune : accord, vérification, désactivation ou déconnexion. */
export function Finish({ config, busy, setBusy, run, onChanged, title, extra }: { config: ProviderConfig; busy: boolean; setBusy: (b: boolean) => void; run: (fn: () => Promise<void>) => Promise<void>; onChanged: () => void; title: string; extra?: ReactNode }) {
  const active = isActive(config);
  const testOk = !!config.lastTest?.ok && !!config.lastTest.current;
  return (
    <>
      {testOk && !active && <ConsentBlock key={config.id} config={config} busy={busy} run={run} title={title} />}
      {testOk && <VerificationPanel config={config} disabled={busy} onBusy={setBusy} onDone={() => onChanged()} />}
      <div className="providers-actions">
        {active && (
          <Button size="sm" disabled={busy} onClick={() => run(async () => void (await call('providers.disable', { id: config.id, rev: config.rev })))}>
            Désactiver l’assistant
          </Button>
        )}
        {extra}
      </div>
      <UsageLine configId={config.id} />
    </>
  );
}

export function stateLine(config: ProviderConfig | null, ready: string, missing: string): { tone: 'success' | 'warning' | 'neutral'; text: string } {
  if (!config) return { tone: 'neutral', text: missing };
  if (isActive(config)) return { tone: 'success', text: `${ready}, modèle « ${config.model ?? ''} ».` };
  if (config.lastTest?.ok && config.lastTest.current) return { tone: 'warning', text: 'Connexion vérifiée : il reste à donner votre accord pour activer l’assistant.' };
  return { tone: 'warning', text: 'Connexion à terminer.' };
}

export function StateBadge({ s }: { s: { tone: 'success' | 'warning' | 'neutral'; text: string } }) {
  return (
    <p data-claude-state={s.tone}>
      <Badge tone={s.tone}>{s.tone === 'success' ? 'Prêt' : s.tone === 'warning' ? 'À terminer' : 'Non branché'}</Badge> {s.text}
    </p>
  );
}

/* ---------------------------------------------------------------- Compte Claude (Claude Code du poste) */

/** Lignes à coller par la personne (documentation d'Anthropic, lue le 24/12/2026) : Project OS ne les lance jamais lui-même. */
export function claudeCodeCommands(os: string): { terminal: string; install: string; signIn: string } {
  return os === 'win32'
    ? { terminal: 'PowerShell (menu Démarrer)', install: 'irm https://claude.ai/install.ps1 | iex', signIn: '& "$env:USERPROFILE\\.local\\bin\\claude.exe" auth login' }
    : { terminal: 'un terminal', install: 'curl -fsSL https://claude.ai/install.sh | bash', signIn: '~/.local/bin/claude auth login' };
}

function CommandLine({ text, name }: { text: string; name: string }) {
  return (
    <span className="assistant-command">
      <code>{text}</code> <CopyButton text={text} label="Copier" name={`Copier ${name}`} />
    </span>
  );
}

export function ClaudeAccountSetup({ config, onChanged }: { config: ProviderConfig | null; onChanged: () => void }) {
  const uid = useId();
  const { busy, setBusy, error, run } = useRunner({ onSettled: onChanged });
  const [model, setModel] = useState<(typeof CLAUDE_CODE_MODELS)[number]['id']>((CLAUDE_CODE_MODELS.find((m) => m.id === config?.model)?.id ?? 'sonnet'));
  const [test, setTest] = useState<ProviderTestResult | null>(null);
  const shown = test ?? (config?.lastTest && !config.lastTest.ok ? config.lastTest : null);
  const commands = claudeCodeCommands(platform());
  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-claude-account-setup>
      <h2 id={`${uid}-title`}>Mon compte Claude</h2>
      <StateBadge s={stateLine(config, 'Assistant prêt : Claude par votre compte', 'Votre compte Claude n’est pas encore branché.')} />
      {!isActive(config) && (
        <div className="banner" data-claude-code-steps>
          <MoreHelp lead={<strong>Votre abonnement passe par Claude Code, le programme d’Anthropic installé sur ce poste.</strong>} label="Pourquoi ?">
            <p>
              Anthropic ne permet pas à un autre logiciel de se connecter à votre compte claude.ai. Il permet d’utiliser Claude Code avec votre propre compte. Project OS le lance sans lui donner
              aucun outil (ni fichier, ni commande, ni Internet) et ne voit jamais vos identifiants.
            </p>
          </MoreHelp>
          <ol className="small">
            <li>
              Une seule fois : ouvrez {commands.terminal}, collez cette ligne, puis Entrée. <CommandLine text={commands.install} name="la ligne d’installation" />
            </li>
            <li>
              Collez ensuite celle-ci : la page de connexion d’Anthropic s’ouvre dans votre navigateur. <CommandLine text={commands.signIn} name="la ligne de connexion" />
            </li>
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
  const { busy, setBusy, error, run } = useRunner({ onSettled: onChanged });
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
  // Compte tout juste connecté : les modèles de l'abonnement sont lus une fois, un modèle est proposé et essayé.
  const listedOnce = useRef<string | null>(null);
  // Réglage et lanceur lus au moment de l'effet, qui ne repart qu'au changement de compte ou de connexion.
  const latest = useRef({ config, run });
  latest.current = { config, run };
  useEffect(() => {
    const { config, run } = latest.current;
    if (!config || !connected || config.model || listedOnce.current === config.id) return;
    listedOnce.current = config.id;
    void run(async () => setTest((await call('providers.chooseModel', { id: config.id })).test));
  }, [config?.id, connected]);
  const shown = test && (!test.ok || !config?.model) ? test : config?.lastTest && !config.lastTest.ok && config.model ? config.lastTest : null;
  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-chatgpt-setup>
      <h2 id={`${uid}-title`}>Mon compte ChatGPT</h2>
      <StateBadge s={connected ? stateLine(config, 'Assistant prêt : ChatGPT par votre compte', '') : { tone: config ? 'warning' : 'neutral', text: 'Votre compte ChatGPT n’est pas encore connecté.' }} />
      {connected && account?.name && (
        <p className="small" data-chatgpt-account>
          Compte connecté : {account.name}. Vous utilisez votre abonnement ChatGPT. <RichLinkButton text="Gérer l’usage" address={CHATGPT_USAGE_PAGE} />
        </p>
      )}
      {!connected && !pending && (
        <>
          <p className="small">
            La page de connexion d’OpenAI s’ouvre dans votre navigateur. L’usage de l’assistant compte dans les limites de votre abonnement ChatGPT (Plus ou Pro), sans clé API ni facture à part.
            La connexion est gardée dans le coffre de ce poste, jamais dans l’Espace de travail ni ses sauvegardes.
          </p>
          <div className="providers-actions">
            <Button variant="primary" disabled={busy} onClick={() => run(async () => void (await call('providers.connectChatGpt', undefined)))}>
              Continuer avec ChatGPT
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
      {config && connected && !config.model && (
        <div className="providers-actions">
          <Button size="sm" disabled={busy} onClick={() => run(async () => setTest((await call('providers.chooseModel', { id: config.id })).test))}>
            {busy ? 'Lecture des modèles…' : 'Relire les modèles'}
          </Button>
        </div>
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
  const { busy, setBusy, error, run } = useRunner({ onSettled: onChanged });
  const existing = connectionFor(configs, LOCAL_PROVIDERS);
  const [engine, setEngine] = useState<(typeof LOCAL_PROVIDERS)[number]>((existing?.providerId as (typeof LOCAL_PROVIDERS)[number] | undefined) ?? 'ollama');
  const config = configs.find((c) => c.providerId === engine && !c.archivedAt) ?? null;
  /** Lieu d'un modèle qui n'est pas sur ce poste, dit par son nom ou par Ollama. */
  const place = config ? endpointOf({ base_url: config.baseUrl, model: config.model }, config.options).relayed : undefined;
  const [test, setTest] = useState<ProviderTestResult | null>(null);
  const shown = test ?? (config?.lastTest && !config.lastTest.ok ? config.lastTest : null);
  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-local-ai-setup>
      <h2 id={`${uid}-title`}>IA installée sur ce poste</h2>
      <StateBadge s={stateLine(config, `Assistant prêt : ${LOCAL_LABELS[engine]} ${config?.sendsOutside ? 'en ligne' : 'sur ce poste'}`, 'Aucune IA de ce poste n’est encore branchée.')} />
      <p className="small">
        Installez et démarrez Ollama (ollama.com) ou LM Studio (lmstudio.ai), téléchargez-y un modèle, puis cliquez sur « Détecter ». Vos données ne quittent pas le poste ; les réponses
        dépendent de la puissance du poste et du modèle choisi.
      </p>
      <LocalModelAdvice engine={engine} />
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
              setTest((await call('providers.chooseModel', { id: c.id })).test);
            })
          }
        >
          {busy ? 'Recherche…' : 'Détecter'}
        </Button>
      </div>
      {config && <ModelPicker config={config} busy={busy} run={run} onTest={setTest} hint="Modèles téléchargés dans ce logiciel. Changer de modèle demande de redonner votre accord." />}
      {config?.model && place && (
        <p className="small text-warning" data-runs-elsewhere>
          « {config.model} » s’exécute hors de ce poste ({placeName(place)}) : vos données quittent le poste. Il est traité comme un service en ligne. Pour tout garder ici, choisissez un modèle téléchargé.
        </p>
      )}
      {shown && <TestSteps test={shown} />}
      {config && isActive(config) && !config.sendsOutside && <MeasureAi key={`${config.id} ${config.model ?? ''}`} config={config} engine={engine} disabled={busy} />}
      {config && <Finish config={config} busy={busy} setBusy={setBusy} run={run} onChanged={onChanged} title={config.sendsOutside ? 'Ce que ce modèle en ligne pourra lire' : 'Ce que l’IA de ce poste pourra lire'} />}
      <ErrorBanner error={error} />
    </section>
  );
}
