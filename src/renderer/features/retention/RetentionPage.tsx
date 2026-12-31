/**
 * Rubrique « Durées de conservation » (FDP-09, options A et B, D-469) : la durée des projets clos, ce qu'elle concerne, et les trois gestes
 * devant un effacement annoncé (exporter, geler, effacer maintenant). Aucune durée par défaut ; tout réglage montre d'abord ce qu'il
 * effacerait aujourd'hui, et l'effacement s'active par un second geste, jamais au premier réglage.
 */
import { useContext, useId, useState } from 'react';
import type { RetentionProject, RetentionState } from '../../../core/contracts/api/retention';
import { formatDateFr } from '../../../core/domain/dates';
import { copiesOutliveRule, RETENTION_RULES, years as yearsText, type RetentionMode } from '../../../core/retention';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { ErasedCopiesNotice } from '../../components/erased-copies';
import { MoreHelp } from '../../components/MoreHelp';
import { useRetentionState } from '../../components/RetentionReminder';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { Badge, Button, EmptyState, ErrorBanner, formatDateTime, Modal, Spinner } from '../../components/ui';
import { requestGuideChapter } from '../../shell/menu/help-request';
import { NavigationContext } from '../../shell/navigation';
import { PROJECT_ARCHIVE_ANCHOR } from '../../components/anchor-focus';
import { OldDataCard } from './OldDataCard';
import { PhotoPlaceCard } from './PhotoPlaceCard';
import { RegisterCard } from './RegisterCard';
import './retention.css';

const contents = (p: RetentionProject) => `${plural(p.items, 'élément', 'éléments')}, ${plural(p.meetings, 'réunion', 'réunions')}, ${plural(p.files, 'fichier', 'fichiers')}`;

function stateText(p: RetentionProject, state: RetentionState): string {
  if (p.block === 'held') return `Gelé par ${p.hold!.by} le ${formatDateTime(p.hold!.at)} : ${p.hold!.reason}`;
  if (p.block === 'lent') return 'Prêté, donné ou rendu : jamais effacé par cette règle';
  if (p.block === 'shared') return 'Partagé avec votre équipe : jamais effacé par cette règle tant que le partage dure';
  if (p.block === 'no_access') return 'Partagé par votre équipe, sans accès pour vous : jamais effacé par cette règle';
  if (p.block === 'no_date') return 'Date de clôture inconnue : jamais effacé par cette règle';
  if (state.rule === null) return 'Gardé sans limite';
  if (p.eraseOn !== null) return `Sera effacé le ${formatDateFr(p.eraseOn)}`;
  return p.due ? `Durée dépassée depuis le ${formatDateFr(p.dueOn)}` : `Gardé jusqu’au ${formatDateFr(p.dueOn)}`;
}

/** Fenêtre de réglage : la durée, l'aperçu de ce qui partirait aujourd'hui, puis la confirmation. */
function RuleDialog({ state, mode, onClose, onDone }: { state: RetentionState; mode: RetentionMode; onClose: () => void; onDone: (text: string) => void }) {
  const id = useId();
  const [value, setValue] = useState(String(state.rule?.years ?? ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const n = /^\d{1,3}$/.test(value.trim()) ? Number(value) : 0;
  const valid = n >= RETENTION_RULES.minYears && n <= RETENTION_RULES.maxYears;
  const preview = useQuery(() => (valid ? call('retention.preview', { years: n, mode }) : Promise.resolve(null)), [n, valid, mode]);
  const p = valid ? preview.data : null;
  const activating = mode === 'erase' && state.rule?.mode !== 'erase';
  const save = async () => {
    if (!p) return;
    setBusy(true);
    setError(null);
    try {
      await call('retention.setRule', { years: n, mode, fingerprint: p.fingerprint });
      onDone(mode === 'erase' ? `Effacement à l’échéance activé : ${yearsText(n)} après la clôture` : `Durée enregistrée : ${yearsText(n)}. Rien ne sera effacé tout seul.`);
    } catch (e) {
      setError(toApiError(e));
      preview.reload();
      setBusy(false);
    }
  };
  return (
    <Modal
      title={activating ? 'Activer l’effacement à l’échéance ?' : 'Durée de conservation des projets clos'}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant={mode === 'erase' ? 'danger' : 'primary'} disabled={busy || !p || preview.loading} onClick={() => void save()}>
            {activating ? 'Activer l’effacement' : 'Enregistrer la durée'}
          </Button>
        </>
      }
    >
      <div data-testid="retention-rule-dialog">
        <div className="form-field">
          <label htmlFor={id}>Nombre d’années après la clôture</label>
          <input id={id} type="number" min={RETENTION_RULES.minYears} max={RETENTION_RULES.maxYears} step={1} value={value} onChange={(e) => setValue(e.target.value)} disabled={busy} />
          <p className="hint">Au moins {yearsText(RETENTION_RULES.minYears)}. Project OS n’en conseille aucune : votre délégué à la protection des données ou le service des archives peut vous la donner.</p>
        </div>
        {valid && !p && !preview.error && <Spinner />}
        {p && (
          <div role="status" data-testid="retention-preview">
            <p>
              <strong>
                {p.projects.length === 0
                  ? 'Aujourd’hui, aucun projet clos ne dépasse cette durée.'
                  : `Aujourd’hui, ${plural(p.projects.length, 'projet clos dépasse', 'projets clos dépassent')} cette durée :`}
              </strong>
            </p>
            {p.projects.length > 0 && (
              <ul>
                {p.projects.map((x) => (
                  <li key={x.id}>
                    {x.name} <span className="muted">(clôturé le {formatDateFr(x.closedOn)} ; {contents(x)})</span>
                  </li>
                ))}
              </ul>
            )}
            {mode === 'announce' ? (
              <p>Project OS vous les signalera. Il n’effacera rien tout seul.</p>
            ) : (
              <>
                <p>
                  {p.firstEraseOn ? `Premier effacement possible : le ${formatDateFr(p.firstEraseOn)}. ` : ''}
                  Chaque projet est annoncé {RETENTION_RULES.noticeDays} jours à l’avance, puis rappelé {RETENTION_RULES.reminderDays} jours avant.
                  {p.restartsNotice && ' Ce délai recommence entier pour tous les projets.'}
                </p>
                <p>
                  L’effacement est définitif : le projet, ses éléments, ses réunions, ses documents et ses fichiers. Une copie de sécurité chiffrée est faite juste avant et gardée {RETENTION_RULES.safetyCopyDays} jours.
                </p>
              </>
            )}
          </div>
        )}
        <ErrorBanner error={error ?? (valid ? preview.error : null)} />
      </div>
    </Modal>
  );
}

/** Gel d'un projet de la liste, ou d'un projet en cours choisi ici (`project` absent, D-1440). */
function HoldDialog({ project, held, onClose, onDone }: { project: RetentionProject | null; held: readonly string[]; onClose: () => void; onDone: (name: string) => void }) {
  const id = useId();
  const [reason, setReason] = useState('');
  const [chosen, setChosen] = useState('');
  const active = useQuery(() => (project ? Promise.resolve([]) : call('projects.list', { status: ['active'] })), [project]);
  const choices = (active.data ?? []).filter((p) => !held.includes(p.id));
  const target = project ?? choices.find((p) => p.id === chosen) ?? null;
  const team = useQuery(() => (chosen ? call('team.project', { projectId: chosen }) : Promise.resolve(null)), [chosen]).data;
  const shared = project ? project.block === 'shared' : team?.projectId === chosen && team.shared;
  const [error, setError] = useState<ApiError | null>(null);
  return (
    <Modal
      title={project ? `Geler « ${project.name} » ?` : 'Geler un projet en cours'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            disabled={!target || reason.trim().length < 3}
            onClick={() =>
              target &&
              void call('retention.hold', { projectId: target.id, reason })
                .then(() => onDone(target.name))
                .catch((e: unknown) => setError(toApiError(e)))
            }
          >
            Geler le projet
          </Button>
        </>
      }
    >
      <p>
        {project ? 'Un projet gelé n’est ni annoncé ni effacé. Ses sons, ses transcriptions et sa corbeille non plus.' : 'Vous continuez à travailler dans ce projet, mais ses sons et ses transcriptions ne s’effacent plus, et sa corbeille ne se vide plus.'} Cela dure
        tant que vous ne le dégelez pas. Par exemple : un contentieux, une demande en cours.
      </p>
      {!project && (
        <div className="form-field">
          <label htmlFor={`${id}-project`}>Projet</label>
          <select id={`${id}-project`} value={chosen} onChange={(e) => setChosen(e.target.value)}>
            <option value="">Choisir…</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {shared && (
        <p data-retention-shared>
          Ce projet est partagé : le gel ne vaut que sur cet ordinateur. Un responsable peut encore l’effacer chez tout le monde. Une réunion que quelqu’un supprime puis retire de la corbeille part aussi d’ici, avec ses sons. Pour garder votre copie, faites d’abord arrêter le partage.
        </p>
      )}
      <div className="form-field">
        <label htmlFor={id}>Motif (obligatoire)</label>
        <input id={id} type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        <p className="hint">Le motif est inscrit au Journal.</p>
      </div>
      <ErrorBanner error={error ?? active.error} />
    </Modal>
  );
}

function EraseDialog({ project, onClose, onDone }: { project: RetentionProject; onClose: () => void; onDone: () => void }) {
  const id = useId();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const matches = typed.trim() === project.name.trim();
  const erase = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('retention.eraseNow', { projectId: project.id, confirmName: typed });
      onDone();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Effacer « ${project.name} » maintenant ?`}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="danger" disabled={!matches || busy} onClick={() => void erase()}>
            {busy ? 'Copie de sécurité, puis effacement…' : 'Effacer définitivement'}
          </Button>
        </>
      }
    >
      <p>
        {contents(project)}. L’effacement est définitif. Une copie de sécurité chiffrée de l’Espace de travail est faite juste avant et gardée {RETENTION_RULES.safetyCopyDays} jours.
      </p>
      <div className="form-field">
        <label htmlFor={id}>Tapez le nom du projet pour confirmer</label>
        <input id={id} data-typing-ignored type="text" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} />
      </div>
      <ErrorBanner error={error} />
    </Modal>
  );
}

type Dialog = { kind: 'rule'; mode: RetentionMode } | { kind: 'hold' | 'erase'; project: RetentionProject } | { kind: 'hold-active' } | null;

export function RetentionPage() {
  const { data, error, reload } = useRetentionState();
  const schedule = useQuery(() => call('backup.scheduleGet'), []);
  const nav = useContext(NavigationContext);
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const done = (text: string) => {
    setDialog(null);
    toast.success(text);
    reload();
  };
  const act = (work: Promise<unknown>, text: string) => {
    setFailure(null);
    void work.then(() => done(text)).catch((e: unknown) => setFailure(toApiError(e)));
  };
  const clear = async () => {
    const ok = await askConfirm({
      title: 'Retirer la durée de conservation ?',
      message: 'Plus aucun projet ne sera signalé ni effacé. Les projets gelés le restent. Vous pourrez régler une durée plus tard.',
      confirmLabel: 'Retirer la durée',
      cancelLabel: 'Garder',
      danger: false,
    });
    if (ok) act(call('retention.clearRule'), 'Durée de conservation retirée');
  };

  if (!data) return <div className="page">{error ? <ErrorBanner error={error} /> : <Spinner />}</div>;
  const rule = data.rule;
  const s = schedule.data?.settings;
  const longCopies = rule !== null && !!s && copiesOutliveRule({ keep: s.keep, rhythm: s.rhythm.kind }, rule.years);
  return (
    <div className="page retention-page" data-testid="retention-page">
      <header className="page-header">
        <div>
          <h1>Durées de conservation</h1>
          <p className="muted">Combien de temps garder un projet après sa clôture. Sans durée choisie, tout est gardé.</p>
        </div>
      </header>
      <ErrorBanner error={failure} />
      {data.report && <ErasedCopiesNotice at={data.report.at} />}

      <section className="card" aria-labelledby="retention-rule-title">
        <h2 id="retention-rule-title">Projets clôturés ou archivés</h2>
        {rule === null ? (
          <>
            <p data-testid="retention-rule">Aucune durée choisie : rien n’est signalé, rien n’est effacé.</p>
            <Button variant="primary" onClick={() => setDialog({ kind: 'rule', mode: 'announce' })}>
              Choisir une durée…
            </Button>
          </>
        ) : (
          <>
            <p data-testid="retention-rule">
              <strong>{yearsText(rule.years)} après la clôture.</strong>{' '}
              {rule.mode === 'erase' ? 'Les projets sont effacés à l’échéance, après deux rappels.' : 'Les projets sont signalés à l’échéance ; rien n’est effacé tout seul.'}{' '}
              <span className="muted">
                Réglé par {rule.setBy} le {formatDateTime(rule.setAt)}.
              </span>
            </p>
            <div className="input-row">
              <Button onClick={() => setDialog({ kind: 'rule', mode: rule.mode })}>Changer la durée…</Button>
              <Button onClick={() => setDialog({ kind: 'rule', mode: rule.mode === 'erase' ? 'announce' : 'erase' })}>{rule.mode === 'erase' ? 'Ne plus effacer, signaler seulement…' : 'Activer l’effacement à l’échéance…'}</Button>
              <Button onClick={() => void clear()}>Retirer la durée…</Button>
            </div>
          </>
        )}
        <MoreHelp>
          <ul>
            <li>Un projet en cours n’est jamais effacé par cette durée. Un projet rouvert arrête le compte, qui reprend à sa nouvelle clôture. Un projet prêté ou gelé n’est jamais effacé.</li>
            <li>Un projet partagé avec votre équipe n’est jamais effacé non plus : il partirait chez tout le monde. Arrêtez d’abord le partage, chacun garde alors sa copie. Le gel, lui, ne vaut que sur cet ordinateur.</li>
            <li>Avec le projet partent ses éléments, réunions, documents et fichiers, et la fiche d’une personne qui n’est plus citée ailleurs dans l’Espace de travail.</li>
            <li>Le Journal garde la suite des lignes du projet effacé (date, auteur, nature), sans leur contenu.</li>
            <li>Rien n’est effacé si la copie de sécurité ne peut pas être faite, ni si le dernier rappel n’a pas été affiché devant vous.</li>
          </ul>
        </MoreHelp>
      </section>

      <section className="card" aria-labelledby="retention-projects-title">
        <h2 id="retention-projects-title">Vos projets clos ou gelés</h2>
        {data.projects.length === 0 ? (
          <EmptyState title="Aucun projet clôturé ou archivé" />
        ) : (
          <div className="table-scroll">
            <table aria-label="Projets clos ou gelés" className="table">
              <thead>
                <tr>
                  <th scope="col">Projet</th>
                  <th scope="col">Clôture</th>
                  <th scope="col">Conservation</th>
                  <th scope="col">Gestes</th>
                </tr>
              </thead>
              <tbody>
                {data.projects.map((p) => (
                  <tr key={p.id} data-retention-project={p.name}>
                    <td>
                      <strong>{p.name}</strong> {p.trashed && <Badge>Supprimé</Badge>}
                      <div className="small muted">{contents(p)}</div>
                    </td>
                    <td>{p.status === 'active' ? (p.closedOn === null ? 'En cours' : 'Rouvert') : p.closedOn === null ? 'Inconnue' : formatDateFr(p.closedOn)}</td>
                    <td>
                      {p.due && <Badge tone="warning">Échéance dépassée</Badge>} {stateText(p, data)}
                    </td>
                    <td>
                      <div className="input-row">
                        {!p.trashed && (
                          <Button size="sm" onClick={() => nav?.navigate({ kind: 'project', projectId: p.id, tab: 'sheet', anchor: PROJECT_ARCHIVE_ANCHOR })} title="La Fiche projet permet d’exporter l’archive du projet">
                            Ouvrir pour exporter<span className="sr-only"> : {p.name}</span>
                          </Button>
                        )}
                        {p.hold ? (
                          <Button size="sm" onClick={() => act(call('retention.release', { projectId: p.id }), `« ${p.name} » dégelé`)}>
                            Dégeler<span className="sr-only"> : {p.name}</span>
                          </Button>
                        ) : (
                          <Button size="sm" onClick={() => setDialog({ kind: 'hold', project: p })}>
                            Geler…<span className="sr-only"> : {p.name}</span>
                          </Button>
                        )}
                        {p.due && (
                          <Button size="sm" variant="danger" onClick={() => setDialog({ kind: 'erase', project: p })}>
                            Effacer maintenant…<span className="sr-only"> : {p.name}</span>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'hold-active' })}>
          Geler un projet en cours…
        </Button>
      </section>

      <OldDataCard />

      <section className="card" aria-labelledby="retention-others-title">
        <h2 id="retention-others-title">Le reste de l’Espace de travail</h2>
        {longCopies && (
          <div className="banner banner-warning" role="status" data-testid="retention-copies">
            Vos sauvegardes programmées sont gardées plus longtemps que cette durée : un projet effacé y restera. Réglez le nombre de sauvegardes à garder dans « Sauvegarde et restauration ».
          </div>
        )}
        <ul>
          <li>Les sauvegardes déjà faites ne sont jamais modifiées : elles gardent les projets effacés. Une sauvegarde restaurée applique de nouveau la durée, avec un délai de prévenance entier.</li>
          <li>Le son et les transcriptions ont leur propre durée, dans Portefeuille, Réunions, affichage « Enregistrements ». Dans un projet gelé, ils restent.</li>
          <li>Les fichiers que vous avez exportés ou rangés hors de Project OS ne sont pas suivis.</li>
        </ul>
        <div className="input-row">
          <Button size="sm" onClick={() => nav?.navigate({ kind: 'section', key: 'backup' })}>
            Sauvegarde et restauration
          </Button>
          <Button size="sm" onClick={() => nav?.navigate({ kind: 'section', key: 'recordings' })}>
            Enregistrements
          </Button>
        </div>
      </section>

      <PhotoPlaceCard />

      <RegisterCard
        onModels={() => {
          requestGuideChapter('MODELES-RGPD');
          nav?.navigate({ kind: 'help' });
        }}
      />

      {dialog?.kind === 'rule' && <RuleDialog state={data} mode={dialog.mode} onClose={() => setDialog(null)} onDone={done} />}
      {(dialog?.kind === 'hold' || dialog?.kind === 'hold-active') && (
        <HoldDialog project={dialog.kind === 'hold' ? dialog.project : null} held={data.projects.map((p) => p.id)} onClose={() => setDialog(null)} onDone={(name) => done(`« ${name} » gelé`)} />
      )}
      {dialog?.kind === 'erase' && <EraseDialog project={dialog.project} onClose={() => setDialog(null)} onDone={() => done('Projet effacé définitivement')} />}
    </div>
  );
}
