/**
 * Rubrique « Assistant IA » (chantier ASSISTANT-IA-CLAUDE, EP-15 de l'audit du 2026-12-11) : brancher une IA en une
 * page, puis interroger n'importe quel projet.
 *
 * 1. **Façon de brancher l'assistant** (D-430, D-581 ; `AssistantConnections.tsx`, `KeySetup.tsx`) : compte Claude (Claude Code
 *    du poste), compte ChatGPT, clé API (Claude, OpenAI, Gemini, Mistral), IA installée sur ce poste. La façon d'une connexion
 *    existante est proposée d'abord. Chacune finit par le même accord : ce qui peut partir, puis une case explicite.
 * 2. **Conversation** : « Tous mes projets » (US-049, D-354 : `PortfolioConversation`, choisi par défaut) ou un projet
 *    choisi (`AssistantConversation`) ; une source ouvre le projet ou la fiche. Une connexion activée avant D-354 dont
 *    l'accord ne nomme pas « Tous les projets » propose d'étendre l'accord (nouvel accord exigé, D6).
 * 3. **Envois de « Tous mes projets »** (UC-41) : ces questions n'ont pas de projet, elles se listent ici ; celles d'un projet, dans son
 *    onglet « Assistant IA ». La liste reste lisible même si plus aucune connexion n'est prête.
 */
import { useId, useState } from 'react';
import type { ProviderConfig } from '../../../core/contracts/api/providers';
import { consentAssistants } from '../../../core/providers/consent';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, FormField } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { AssistantConversation } from './AssistantConversation';
import { PORTFOLIO_ASSISTANT, PortfolioConversation } from './PortfolioConversation';
import { projectAssistantConnections } from './AssistantsTab';
import { useAskTarget, useAssistantQuestion } from './conversation-store';
import { KeySetup } from './KeySetup';
import { StatusRepeatWatcher } from '../projects/status-repeat/StatusRepeatWatcher';
import { assistantsReads } from './reads';
import { SentRuns } from './SentRuns';
import { ASSISTANT_WAYS, ChatGptAccountSetup, ClaudeAccountSetup, connectionFor, initialWay, LocalAiSetup, type AssistantWay } from './AssistantConnections';

export function AssistantPage() {
  const configs = useQuery(() => call('providers.list', {}), [], (n) => n.some((x) => x.entityKind === 'provider'));
  const ready = projectAssistantConnections(configs.data ?? []);
  return (
    <div className="page assistant-page">
      <header className="page-header">
        <h1>Assistant IA</h1>
        <p className="muted">Posez des questions sur tous vos projets, ou sur un seul. L’assistant répond à partir de leurs actions, décisions, livrables, réunions et documents, et cite ses sources.</p>
      </header>
      {configs.error && <ErrorBanner error={configs.error} />}
      {configs.data !== undefined && <WaySetup configs={configs.data} onChanged={() => configs.reload()} />}
      {ready.length > 0 && <AskChooser connections={ready} onConsentChanged={() => configs.reload()} />}
      <SentRuns read={assistantsReads.portfolioRuns} scope="portfolio" title="Envois de « Tous mes projets »" unread="Les envois de « Tous mes projets » n’ont pas pu être lus." quietWhenEmpty />
    </div>
  );
}

/** Choix de la façon de brancher l'assistant, puis la connexion correspondante. */
function WaySetup({ configs, onChanged }: { configs: readonly ProviderConfig[]; onChanged: () => void }) {
  const uid = useId();
  const [way, setWay] = useState<AssistantWay | null>(() => initialWay(configs));
  return (
    <>
      <fieldset className="assistant-ways" data-assistant-ways>
        <legend>Brancher l’assistant avec</legend>
        {ASSISTANT_WAYS.map((w) => {
          const c = connectionFor(configs, w.providers);
          return (
            <label key={w.key} className="assistant-way" data-assistant-way={w.key}>
              <input type="radio" name={`${uid}-way`} checked={way === w.key} onChange={() => setWay(w.key)} />
              <span>
                <strong>
                  {w.label}
                  {c?.enabled ? ' (activé)' : ''}
                </strong>{' '}
                <span className="assistant-way-hint">{w.hint}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {way === 'key' && <KeySetup configs={configs} onChanged={onChanged} />}
      {way === 'claude-account' && <ClaudeAccountSetup config={connectionFor(configs, ['claude-code'])} onChanged={onChanged} />}
      {way === 'chatgpt-account' && <ChatGptAccountSetup config={connectionFor(configs, ['chatgpt-account'])} onChanged={onChanged} />}
      {way === 'local' && <LocalAiSetup configs={configs} onChanged={onChanged} />}
    </>
  );
}

/** Connexions prêtes dont l'accord nomme aussi « Tous les projets ». */
export function portfolioConnections(ready: readonly ProviderConfig[]): ProviderConfig[] {
  return ready.filter((c) => consentAssistants(c.consent).includes(PORTFOLIO_ASSISTANT));
}

/** Texte de l'extension de l'accord (connexion activée avant l'assistant « Tous les projets »). */
export const PORTFOLIO_CONSENT_TEXT =
  'J’accepte que mes questions, l’état de chacun de mes projets en cours et les éléments trouvés pour mes questions dans tous mes projets partent vers la connexion choisie, dans les mêmes conditions que pour un projet (noms de personnes masqués hors de ce poste).';

export function AskChooser({ connections, onConsentChanged }: { connections: readonly ProviderConfig[]; onConsentChanged: () => void }) {
  const uid = useId();
  const nav = useNavigation();
  const [{ scope }, setTarget] = useAskTarget();
  useAssistantQuestion();
  const portfolio = portfolioConnections(connections);
  return (
    <>
      <fieldset className="assistant-scope" data-assistant-scope>
        <legend>Interroger</legend>
        <label className="checkbox-row">
          <input type="radio" name={`${uid}-scope`} checked={scope === 'all'} onChange={() => setTarget({ scope: 'all' })} /> Tous mes projets
        </label>
        <label className="checkbox-row">
          <input type="radio" name={`${uid}-scope`} checked={scope === 'one'} onChange={() => setTarget({ scope: 'one' })} /> Un projet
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
  const [{ projectId }, setTarget] = useAskTarget();
  const list = (projects.data ?? []).filter((p) => p.status === 'active');
  const chosen = list.find((p) => p.id === projectId) ?? list[0] ?? null;
  const detail = useQuery(() => (chosen ? call('projects.get', { id: chosen.id }) : Promise.resolve(null)), [chosen?.id], (n) => n.some((x) => x.entityKind === 'project'));
  const items = useQuery(async () => (chosen ? { projectId: chosen.id, rows: await call('items.list', { projectId: chosen.id }) } : null), [chosen?.id], (n) => n.some((x) => x.entityKind === 'item'));
  if (projects.data !== undefined && list.length === 0) return <EmptyState title="Aucun projet actif">Créez un projet pour interroger l’assistant.</EmptyState>;
  return (
    <section className="assistant-ask" aria-label="Poser une question">
      {/* Accepter ici une proposition qui termine une action répétée crée la suivante, comme dans le projet (D-564). */}
      <StatusRepeatWatcher defOf={(id) => (id === detail.data?.project.id ? detail.data.method.definition : null)} />
      <FormField label="Projet" htmlFor={`${uid}-project`}>
        <select id={`${uid}-project`} value={chosen?.id ?? ''} onChange={(e) => setTarget({ projectId: e.target.value })}>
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
