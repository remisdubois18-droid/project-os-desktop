/**
 * Rubrique « Lecture par une IA » (D-740 à D-743) : ouvrir à l'application Claude ou ChatGPT de ce poste la lecture de projets choisis, voir
 * ce qui a été lu, tout couper d'un geste. Lui permettre de proposer des changements est un choix à part (D-1140). Coupé par défaut ; aucun projet ni aucune donnée n'est coché d'avance.
 */
import { useId, useState } from 'react';
import type { ReaderAccess, ReadingState, ReadRecord } from '../../../core/contracts/api/assistantReading';
import { tied } from '../../../core/domain/spacing';
import { classNouns, DATA_CLASS_KEYS, type DataClassKey } from '../../../core/providers/data-classes';
import { READER_LABELS, type ReaderApp, type ReadToolName } from '../../../core/providers/reading/tools';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { MoreHelp } from '../../components/MoreHelp';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { Badge, Button, ErrorBanner, formatDateTime, Modal, Spinner } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import './reading.css';

/** Ce que chaque case ouvre, avec les mots de cette lecture : ni extraits ni totaux de l'assistant « Tous les projets ». */
const CLASS_TEXTS: Readonly<Record<DataClassKey, { label: string; about: string }>> = {
  'project.long-text': { label: 'Textes longs', about: 'les descriptions et les autres champs de texte long' },
  'project.people': { label: 'Personnes', about: 'les noms : responsable, demandeur, et ceux écrits dans les titres et les textes' },
  'project.amounts': { label: 'Montants', about: 'les montants des lignes de budget, des risques, des titres et des textes, et les totaux de chaque projet' },
};
const TOOL_TEXTS: Readonly<Record<ReadToolName, string>> = { projets: 'Liste des projets', projet: 'Résumé d’un projet', elements: 'Liste d’éléments', element: 'Un élément', chercher: 'Recherche', proposer: 'Changements proposés' };
const APPS: readonly ReaderApp[] = ['claude', 'chatgpt'];

const accessOf = (state: ReadingState, app: ReaderApp): ReaderAccess => state.access.find((a) => a.app === app)!;

/** Choix des projets et des données, avec l'accord. Le même écran ouvre l'accès et le modifie. */
function AccessDialog({ state, app, onClose, onDone }: { state: ReadingState; app: ReaderApp; onClose: () => void; onDone: (text: string) => void }) {
  const uid = useId();
  const access = accessOf(state, app);
  const name = READER_LABELS[app];
  const openable = state.projects.filter((p) => p.refusal === null);
  const refused = state.projects.filter((p) => p.refusal !== null);
  const [projects, setProjects] = useState<string[]>(() => access.projectIds.filter((id) => openable.some((p) => p.id === id)));
  const [classes, setClasses] = useState<DataClassKey[]>(access.classes);
  const [propose, setPropose] = useState(access.propose);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const flip = <T,>(list: T[], x: T, on: boolean) => (on ? [...list.filter((y) => y !== x), x] : list.filter((y) => y !== x));
  // Un choix changé après l'accord le redemande.
  const choose = (then: () => void) => {
    setOk(false);
    then();
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await call(access.on ? 'assistantReading.change' : 'assistantReading.open', { app, projectIds: projects, classes, propose, consent: true });
      onDone(access.on ? `Choix enregistré pour ${name}` : `Accès préparé pour ${name}`);
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={access.on ? `Ce que ${name} peut lire` : `Ouvrir la lecture à ${name}`}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="primary" disabled={busy || !ok || projects.length === 0} onClick={() => void save()}>
            {access.on ? 'Enregistrer le choix' : 'Ouvrir la lecture'}
          </Button>
        </>
      }
    >
      <div className="reading-dialog" data-testid="reading-dialog">
        <fieldset disabled={busy}>
          <legend>Projets à ouvrir</legend>
          {openable.length === 0 && <p className="muted">Aucun projet ne peut être ouvert pour l’instant.</p>}
          <div className="reading-projects">
            {openable.map((p) => (
              <label key={p.id} className="checkbox-row" htmlFor={`${uid}-${p.id}`}>
                <input id={`${uid}-${p.id}`} type="checkbox" checked={projects.includes(p.id)} onChange={(e) => choose(() => setProjects(flip(projects, p.id, e.target.checked)))} />
                <span>
                  {p.name}
                  {p.code && <span className="muted"> · {p.code}</span>}
                </span>
              </label>
            ))}
          </div>
          {refused.length > 0 && (
            <ul className="small muted">
              {refused.map((p) => (
                <li key={p.id}>
                  {p.name} : {p.refusal}
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Données à ouvrir en plus</legend>
          <p className="small muted">
            Toujours lus : le nom et l’étape du projet ; la référence, le type, le titre, l’état et les dates de ses éléments. Les noms et les montants y sont remplacés par « Personne 1 » ou « Montant 1 ».
          </p>
          {DATA_CLASS_KEYS.map((k) => (
            <label key={k} className="checkbox-row" htmlFor={`${uid}-${k}`}>
              <input id={`${uid}-${k}`} type="checkbox" checked={classes.includes(k)} onChange={(e) => choose(() => setClasses(flip(classes, k, e.target.checked)))} />
              <span>
                <strong>{CLASS_TEXTS[k].label}</strong> : {tied(CLASS_TEXTS[k].about)}
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Changements</legend>
          <label className="checkbox-row" htmlFor={`${uid}-propose`}>
            <input id={`${uid}-propose`} type="checkbox" checked={propose} onChange={(e) => choose(() => setPropose(e.target.checked))} />
            <span>
              <strong>Laisser {name} proposer des changements</strong> : un nouvel élément, un titre, une description, une échéance, un responsable, un état, un autre champ ou un lien entre deux éléments. {name} lit alors aussi les états possibles, et le nom et les choix des champs. Vous acceptez ou refusez chaque changement, dans « Propositions » du projet.
            </span>
          </label>
        </fieldset>
        <label className="checkbox-row reading-consent" htmlFor={`${uid}-ok`}>
          <input id={`${uid}-ok`} type="checkbox" checked={ok} disabled={busy} onChange={(e) => setOk(e.target.checked)} />
          <span>
            J’accepte que {name} lise ces projets{propose ? ' et me propose des changements' : ''}. Ce que {name} lit quitte cet ordinateur et part chez {app === 'claude' ? 'Anthropic' : 'OpenAI'}, avec mon compte.
          </span>
        </label>
        <ErrorBanner error={error} />
      </div>
    </Modal>
  );
}

/** Geste d'un pas : occupé pendant l'appel, erreur montrée dessous. */
function useStep(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (gesture: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await gesture();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      onDone();
    }
  };
  return { busy, error, run };
}

/** Un nouveau code éteint l'ancien : demandé seulement s'il y en a un. */
const replaceCode = (access: ReaderAccess): Promise<boolean> =>
  access.hasCode
    ? askConfirm({ title: 'Remplacer le code ?', message: `L’ancien code de ${READER_LABELS[access.app]} ne vaudra plus rien.`, confirmLabel: 'Remplacer le code', cancelLabel: 'Garder l’ancien', danger: false })
    : Promise.resolve(true);

function ClaudeSteps({ access, onDone }: { access: ReaderAccess; onDone: () => void }) {
  const toast = useToast();
  const { busy, error, run } = useStep(onDone);
  const save = () =>
    run(async () => {
      const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer le fichier pour Claude', defaultPath: 'Project OS.mcpb', filters: [{ name: 'Extension pour Claude', extensions: ['mcpb'] }] });
      if (!target) return;
      const { path } = await call('assistantReading.saveClaudeFile', { targetPath: target.path, overwrite: target.replaceConfirmed });
      toast.success(`Fichier enregistré : ${path}`);
    });
  const copy = () =>
    run(async () => {
      if (!(await replaceCode(access))) return;
      const { code } = await call('assistantReading.newCode', { app: 'claude' });
      const { clearAfterSeconds } = await call('shell.copySecret', { secret: code });
      toast.success(`Code copié. Collez-le dans Claude sous ${clearAfterSeconds} secondes : il sera ensuite effacé.`);
    });
  return (
    <>
      <ol className="reading-steps">
        <li>
          Enregistrez le fichier à ajouter dans Claude.{' '}
          <Button size="sm" disabled={busy} onClick={() => void save()}>
            Enregistrer le fichier…
          </Button>
        </li>
        <li>Dans l’application Claude, ouvrez « Settings », puis « Extensions ». Glissez-y le fichier et installez-le.</li>
        <li>
          Claude demande un code. Copiez-le ici, puis collez-le.{' '}
          <Button size="sm" disabled={busy} onClick={() => void copy()}>
            {access.hasCode ? 'Copier un nouveau code' : 'Copier le code'}
          </Button>
        </li>
      </ol>
      <ErrorBanner error={error} />
    </>
  );
}

function ChatGptSteps({ access, found, onDone }: { access: ReaderAccess; found: boolean; onDone: () => void }) {
  const toast = useToast();
  const { busy, error, run } = useStep(onDone);
  const add = () =>
    run(async () => {
      if (!(await replaceCode(access))) return;
      const { file } = await call('assistantReading.connectChatGpt');
      toast.success(`Accès ajouté aux réglages de ChatGPT : ${file}`);
    });
  const copy = () =>
    run(async () => {
      if (!(await replaceCode(access))) return;
      const { text } = await call('assistantReading.chatGptText');
      const { clearAfterSeconds } = await call('shell.copySecret', { secret: text });
      toast.success(`Texte copié. Collez-le sous ${clearAfterSeconds} secondes : il sera ensuite effacé.`);
    });
  return (
    <>
      <ol className="reading-steps">
        <li>
          Ajoutez l’accès aux réglages de l’application ChatGPT de cet ordinateur.{' '}
          <Button size="sm" disabled={busy || !found} onClick={() => void add()}>
            {access.hasCode ? 'Ajouter de nouveau' : 'Ajouter à ChatGPT'}
          </Button>
          {!found && <span className="hint"> Application ChatGPT non trouvée : installez-la et ouvrez-la une fois.</span>}
        </li>
        <li>Fermez ChatGPT et rouvrez-le, avec Project OS déjà ouvert. Faites-le chaque fois que Project OS a été rouvert : le code de ChatGPT change alors.</li>
      </ol>
      <MoreHelp label="L’ajouter soi-même">
        <p>
          Copiez ce texte, puis collez-le à la fin du fichier « config.toml », dans le dossier « .codex » de votre dossier personnel. S’il y a déjà un passage « project_os », remplacez-le. Ce texte contient le code : ne l’envoyez à personne.{' '}
          <Button size="sm" disabled={busy} onClick={() => void copy()}>
            Copier le texte
          </Button>
        </p>
      </MoreHelp>
      <ErrorBanner error={error} />
    </>
  );
}

const LEADS: Readonly<Record<ReaderApp, string>> = {
  claude: 'Pour l’application Claude installée sur cet ordinateur. Le site claude.ai ne peut pas lire Project OS.',
  chatgpt: 'Pour l’application ChatGPT installée sur cet ordinateur. Le site chatgpt.com ne peut pas lire Project OS.',
};

function AppCard({ state, app, onChoose, onCut, onDone }: { state: ReadingState; app: ReaderApp; onChoose: () => void; onCut: () => void; onDone: () => void }) {
  const uid = useId();
  const access = accessOf(state, app);
  const names = access.projectIds.map((id) => state.projects.find((p) => p.id === id)?.name).filter((n) => n !== undefined);
  return (
    <section className="card reading-app" aria-labelledby={`${uid}-title`} data-reader={app}>
      <h2 id={`${uid}-title`}>
        {READER_LABELS[app]} <Badge tone={access.on ? 'info' : 'neutral'}>{!access.on ? 'Coupé' : access.hasCode ? 'Ouvert' : 'À terminer'}</Badge>
      </h2>
      <p className="muted small">{LEADS[app]}</p>
      {!access.on ? (
        <Button onClick={onChoose}>Ouvrir la lecture à {READER_LABELS[app]}…</Button>
      ) : (
        <>
          <p>
            <strong>{plural(names.length, 'projet ouvert', 'projets ouverts')}</strong>
            {names.length > 0 && ` : ${names.join(', ')}`}. {access.classes.length ? `En plus : ${classNouns(access.classes)}.` : 'Sans texte long, personne ni montant.'}{' '}
            <span className="muted">
              Accord donné par {access.by} le {formatDateTime(access.at!)}.
            </span>
          </p>
          <p data-testid="reading-propose">
            {access.propose ? `${READER_LABELS[app]} peut proposer des changements. Vous acceptez ou refusez chacun.` : `${READER_LABELS[app]} ne peut que lire.`}
          </p>
          {access.propose && !access.fields && (
            <p className="small muted">Pour que {READER_LABELS[app]} propose aussi de remplir les autres champs, ouvrez « Changer ce choix… » et redonnez votre accord : il lira leur nom et leurs choix.</p>
          )}
          {access.propose && app === 'claude' && access.hasCode && (
            <p className="small muted">Claude lit, mais dit qu’il ne peut pas proposer, relier ou remplir un champ ? Son fichier est plus ancien : enregistrez-le de nouveau et réinstallez-le.</p>
          )}
          {app === 'claude' ? <ClaudeSteps access={access} onDone={onDone} /> : <ChatGptSteps access={access} found={state.chatGptFound} onDone={onDone} />}
          <div className="providers-actions">
            <Button onClick={onChoose}>Changer ce choix…</Button>
            <Button variant="danger" onClick={onCut}>
              Couper {READER_LABELS[app]}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** Propositions déposées qui attendent la personne : rien d'autre ne les annonce ici. */
function Waiting({ state }: { state: ReadingState }) {
  const { navigate } = useNavigation();
  const uid = useId();
  const rows = state.waiting.flatMap((w) => {
    const project = state.projects.find((p) => p.id === w.projectId);
    return project ? [{ ...w, name: project.name }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <section className="card" aria-labelledby={`${uid}-waiting`} data-testid="reading-waiting">
      <h2 id={`${uid}-waiting`}>Propositions à valider</h2>
      <ul className="cockpit-list">
        {rows.map((r) => (
          <li key={r.projectId} className="cockpit-entry">
            <button type="button" className="link-button" onClick={() => navigate({ kind: 'project', projectId: r.projectId, tab: 'proposals' })}>
              {r.name}
            </button>
            <span className="small muted">{plural(r.count, 'proposition en attente', 'propositions en attente')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function projectsText(r: ReadRecord): string {
  const gone = r.gone ? plural(r.gone, 'projet effacé', 'projets effacés') : '';
  return [r.projects.map((p) => p.name).join(', '), gone].filter(Boolean).join(' et ') || '—';
}

function Reads({ rows }: { rows: ReadRecord[] }) {
  if (rows.length === 0) return <p className="muted">Aucune lecture pour l’instant.</p>;
  return (
    <div className="reading-log">
      <table className="table" aria-label="Dernières lectures">
        <thead>
          <tr>
            <th>Quand</th>
            <th>Application</th>
            <th>Lecture</th>
            <th>Projets</th>
            <th>Éléments</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{formatDateTime(r.at)}</td>
              <td>{READER_LABELS[r.app]}</td>
              <td>
                {TOOL_TEXTS[r.tool] ?? r.tool}
                {r.outcome === 'refused' && <span className="muted"> (refusée)</span>}
              </td>
              <td>{projectsText(r)}</td>
              <td>{r.items}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReadingPage() {
  const state = useQuery(() => call('assistantReading.state'), [], (n) => n.some((x) => x.entityKind === 'provider' || x.entityKind === 'project' || x.entityKind === 'proposal'));
  const reads = useQuery(() => call('assistantReading.reads'), [], (n) => n.some((x) => x.entityKind === 'provider' || x.entityKind === 'project'));
  const toast = useToast();
  const [dialog, setDialog] = useState<ReaderApp | null>(null);
  const [error, setError] = useState<ApiError | { message: string } | null>(null);
  const reload = () => {
    state.reload();
    reads.reload();
  };
  // Sans question : couper ne perd rien, et doit rester immédiat.
  const cut = async (app?: ReaderApp) => {
    setError(null);
    try {
      const { leftInChatGpt } = await call('assistantReading.close', app ? { app } : {});
      toast.success(app ? `Lecture par ${READER_LABELS[app]} coupée` : 'Lecture coupée pour toutes les applications');
      if (leftInChatGpt) setError({ message: 'L’accès est coupé. Le passage de Project OS est peut-être resté dans les réglages de ChatGPT. Il n’ouvre plus rien : vous pouvez l’effacer.' });
    } catch (e) {
      setError(toApiError(e));
    }
    reload();
  };
  const s = state.data;
  const anyOn = s?.access.some((a) => a.on) === true;
  return (
    <div className="page reading-page" data-testid="reading-page">
      <header className="page-header">
        <div>
          <h1>Lecture par une IA</h1>
          <p className="muted">Posez vos questions dans Claude ou ChatGPT : ils lisent les projets que vous ouvrez ici. Ils ne modifient rien : si vous le permettez, ils proposent, et vous décidez.</p>
        </div>
        {anyOn && (
          <Button variant="danger" onClick={() => void cut()}>
            Tout couper
          </Button>
        )}
      </header>
      <ErrorBanner error={error ?? state.error} />
      {s?.door === 'blocked' && <ErrorBanner error={{ message: 'Un autre programme occupe l’adresse de Project OS sur cet ordinateur : rien ne peut être lu. Coupez tout, puis ouvrez de nouveau la lecture.' }} />}
      {!s ? (
        !state.error && <Spinner />
      ) : (
        <>
          <Waiting state={s} />
          {APPS.map((app) => (
            <AppCard key={app} state={s} app={app} onChoose={() => setDialog(app)} onCut={() => void cut(app)} onDone={reload} />
          ))}
          <MoreHelp lead="La lecture ne marche que si Project OS et cet Espace de travail sont ouverts sur cet ordinateur.">
            <p>Jamais lus : vos notes privées, les réunions, les commentaires, le contenu des documents, les clés et les mots de passe, la corbeille et le Journal.</p>
            <p>Courriels, téléphones, adresses, comptes bancaires, numéros de personne, données de santé et mots de passe reconnus sont toujours masqués. La reconnaissance peut en manquer : n’ouvrez pas un projet sensible.</p>
            <p>Une proposition reste sur cet ordinateur tant que vous ne l’avez pas acceptée : ni l’équipe ni le dossier du projet ne la reçoivent avant.</p>
            <p>Un seul Espace de travail à la fois : l’ajouter à Claude ou à ChatGPT remplace celui qui y était.</p>
            <p>Rien ne passe par Internet entre ces applications et Project OS. Ce qu’elles ont lu part ensuite chez leur éditeur : couper l’accès ne le reprend pas.</p>
          </MoreHelp>
          <section className="card" aria-labelledby="reading-log-title">
            <h2 id="reading-log-title">Dernières lectures</h2>
            <p className="small muted">Sans aucun contenu. Les ouvertures et les coupures sont aussi au Journal.</p>
            <ErrorBanner error={reads.error} />
            {reads.data && <Reads rows={reads.data} />}
          </section>
        </>
      )}
      {dialog && s && (
        <AccessDialog
          state={s}
          app={dialog}
          onClose={() => setDialog(null)}
          onDone={(text) => {
            setDialog(null);
            toast.success(text);
            reload();
          }}
        />
      )}
    </div>
  );
}
