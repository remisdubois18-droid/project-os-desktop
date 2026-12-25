/**
 * « Ouvrir le projet d'un dossier » (D-485), depuis l'accueil, la liste des projets ou la Fiche projet : montrer le dossier, prouver qu'on peut
 * l'ouvrir, reconnaître qui a fait la copie, choisir ce qui continue, reprendre. Rien n'est écrit avant « Reprendre ce projet ».
 *
 * Le mot de passe et les mots de la feuille ne vivent que dans l'état de cette fenêtre : effacés à sa fermeture et dès que l'Espace de travail
 * se verrouille.
 */
import { useId, useState, type FormEvent } from 'react';
import type { FolderChoice, FolderContinuation, FolderOpened, FolderProject, FolderProof, FolderTaken } from '../../../core/contracts/project-copy';
import { call, toApiError, type ApiError } from '../../api/client';
import { absenceLines } from '../../components/absence-lines';
import { useLockGuard } from '../../components/leave-guard';
import { emptyRecoveryWords, recoveryWordsComplete, RecoveryWordsInput, unknownWordsOf } from '../../components/recovery/RecoveryWordsInput';
import { Button, ErrorBanner, FormField, formatDateTime, Modal } from '../../components/ui';
import * as T from './open-texts';
import './open-folder.css';

const reasonOf = (e: ApiError | null): string | undefined => (e?.details as { reason?: string } | undefined)?.reason;
const HERE = 'here';

interface OpenFolderDialogProps {
  /** Dossier déjà montré par la personne ; `null` : la fenêtre le demande. */
  initial: FolderProject | null;
  /** Dossier connu, proposé d'office dans le choix du dossier. */
  startAt?: string | undefined;
  onClose: () => void;
  onOpenProject: (projectId: string) => void;
  onTaken?: () => void;
  /** Geste de la carte « Dossier du projet » qui garde le projet, quand la personne n'a ni mot de passe ni feuille ; absent ailleurs. */
  keepWithout?: string | null;
}

export function OpenFolderDialog({ initial, startAt, onClose, onOpenProject, onTaken, keepWithout = null }: OpenFolderDialogProps) {
  const id = useId();
  const [project, setProject] = useState(initial);
  const [password, setPassword] = useState('');
  /** Mots de la feuille ; `null` : on saisit le mot de passe du projet. */
  const [words, setWords] = useState<string[] | null>(initial && !initial.proofs.password ? emptyRecoveryWords() : null);
  const [accepted, setAccepted] = useState<string[]>([]);
  const [opened, setOpened] = useState<FolderOpened | null>(null);
  /** Copie choisie, ou `HERE`. */
  const [picked, setPicked] = useState<string | null>(null);
  const [motive, setMotive] = useState('');
  const [taken, setTaken] = useState<FolderTaken | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const forget = () => {
    setPassword('');
    setWords((w) => w && emptyRecoveryWords());
  };
  // Verrouillage : le mot de passe et les mots quittent l'écran avant tout, et rien ne retient le verrouillage.
  useLockGuard(password !== '' || (words?.some((w) => w !== '') ?? false), 'save', () => {
    forget();
    return Promise.resolve(true);
  });

  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const close = () => {
    if (!busy) onClose();
  };

  const show = (found: FolderProject | null) => {
    setProject(found);
    setPassword('');
    setWords(found && !found.proofs.password ? emptyRecoveryWords() : null);
    setAccepted([]);
    setOpened(null);
    setPicked(null);
    setError(null);
  };
  const choose = () =>
    run(async () => {
      const folderPath = await call('shell.chooseDirectory', { title: 'Dossier du projet à ouvrir', purpose: 'projectFolder', ...(startAt ? { defaultPath: startAt } : {}) });
      if (folderPath !== null) show(await call('projectcopy.look', { folderPath }));
    });

  const proof = (): FolderProof => (project!.opens ? {} : words ? { passphrase: words.join(' ') } : { password });
  const open = (known: string[]) =>
    run(async () => {
      const found = await call('projectcopy.open', { folderPath: project!.folder, ...proof(), accepted: known });
      setAccepted(known);
      setOpened(found);
      const usable = found.continuations.filter((c) => c.problems.length === 0);
      // Une seule réponse possible : elle est déjà choisie. Deux suites, ou une copie pas encore reconnue : la personne choisit.
      setPicked(found.strangers.length > 0 ? null : usable.length === 1 && usable[0]!.relation !== 'split' ? usable[0]!.fileId : usable.length === 0 && found.hereAt !== null && found.continuations.length === 0 ? HERE : null);
    });

  const take = () =>
    run(async () => {
      const copy = opened!.continuations.find((c) => c.fileId === picked);
      const choice: FolderChoice = copy ? { kind: 'copy', fileId: copy.fileId, bodySha256: copy.bodySha256, relation: copy.relation } : { kind: 'here', without: opened!.strangers.map((s) => s.fingerprint) };
      const seen = opened!.continuations.map((c) => c.fileId);
      const done = await call('projectcopy.take', { folderPath: project!.folder, ...proof(), accepted, choice, seen, ...(opened!.motiveRequired ? { motive } : {}) });
      forget();
      setTaken(done);
      onTaken?.();
    });

  if (taken) {
    return (
      <Modal
        title={T.OPEN_TITLE}
        onClose={close}
        footer={
          <>
            <Button onClick={close}>Fermer</Button>
            <Button variant="primary" data-autofocus onClick={() => onOpenProject(taken.projectId)}>
              {T.OPEN_PROJECT}
            </Button>
          </>
        }
      >
        <div role="status" data-testid="open-folder-taken">
          {T.takenLines(taken).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <Lines lines={taken.missing.slice(0, 20)} />
          <Lines lines={taken.notCarried} />
          <StaysHere lines={taken.staysHere} />
        </div>
      </Modal>
    );
  }

  if (!project) {
    return (
      <Modal
        title={T.OPEN_TITLE}
        onClose={close}
        footer={
          <>
            <Button onClick={close} disabled={busy}>
              Annuler
            </Button>
            <Button variant="primary" data-autofocus disabled={busy} onClick={() => void choose()}>
              Choisir le dossier…
            </Button>
          </>
        }
      >
        <ErrorBanner error={error} />
        {T.CHOOSE_LINES.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </Modal>
    );
  }

  const other = (
    <Button disabled={busy} onClick={() => void choose()}>
      Choisir un autre dossier…
    </Button>
  );
  const head = (
    <p>
      <strong>{project.projectName}</strong>
      <br />
      <span className="small muted open-folder-path">{project.folder}</span>
    </p>
  );

  if (!opened) {
    const provable = project.opens || project.proofs.password || project.proofs.recovery;
    const possible = project.keyProblem === null && project.here !== 'trash' && project.here !== 'erased' && provable;
    const ready = project.opens || (words ? recoveryWordsComplete(words) : password !== '');
    const proofError = reasonOf(error) === 'proof' ? error!.message : undefined;
    const submit = (e: FormEvent) => {
      e.preventDefault();
      if (ready) void open([]);
    };
    return (
      <Modal
        title={T.OPEN_TITLE}
        onClose={close}
        footer={
          <>
            {other}
            {possible && (
              <Button variant="primary" type="submit" form={`${id}-proof`} disabled={busy || !ready}>
                Ouvrir
              </Button>
            )}
          </>
        }
      >
        {head}
        {project.holder && <p className="small muted">{T.holderSeen(project.holder, formatDateTime)}</p>}
        <p>{T.hereLine(project)}</p>
        {project.keyChanged && <p>{T.KEY_CHANGED}</p>}
        {project.opensFromBefore && (
          <p className="banner banner-warning" role="status">
            {T.OPENS_FROM_BEFORE}
          </p>
        )}
        {project.keyProblem !== null && (
          <p className="banner banner-warning" role="status">
            {project.keyProblem}
          </p>
        )}
        {project.keyProblem === null && !provable && (
          <div className="banner banner-warning" role="status">
            {T.NO_PROOF.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
        {keepWithout !== null && !project.opens && <p>{T.noProofHere(keepWithout)}</p>}
        <ErrorBanner error={proofError && !words ? null : error} />
        {possible && (
          <form id={`${id}-proof`} onSubmit={submit} data-typing-ignored>
            {project.opens ? (
              <p>{T.OPENS_ALONE}</p>
            ) : (
              <>
                <p>{T.PROOF_LEAD}</p>
                {words ? (
                  <>
                    <p>{T.RECOVERY_HINT}</p>
                    <RecoveryWordsInput words={words} onChange={setWords} unknown={unknownWordsOf(error)} disabled={busy} />
                  </>
                ) : (
                  <FormField label={T.PASSWORD_LABEL} htmlFor={`${id}-password`} required hint={T.PASSWORD_HINT} error={proofError}>
                    <input id={`${id}-password`} type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  </FormField>
                )}
                {project.proofs.password && project.proofs.recovery && (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setPassword('');
                      setError(null);
                      setWords(words ? null : emptyRecoveryWords());
                    }}
                  >
                    {words ? T.USE_PASSWORD : T.USE_SHEET}
                  </Button>
                )}
              </>
            )}
          </form>
        )}
      </Modal>
    );
  }

  const { sides, toChoose, choosesHere } = T.sidesOf(opened);
  const canTake = picked !== null && !opened.settled && (!opened.motiveRequired || T.motiveLongEnough(motive));
  const side = (value: string, title: string, label: string, body: React.ReactNode, usable = true) => (
    <section key={value} className="open-folder-side" aria-label={title}>
      <h3>{title}</h3>
      {body}
      {usable && toChoose && (
        <label className="checkbox">
          <input type="radio" name={`${id}-side`} checked={picked === value} disabled={busy} onChange={() => setPicked(value)} /> {label}
        </label>
      )}
    </section>
  );

  return (
    <Modal
      title={T.OPEN_TITLE}
      onClose={close}
      wide={sides > 1}
      footer={
        <>
          {opened.settled ? <Button onClick={close}>Fermer</Button> : other}
          {opened.settled ? (
            <Button variant="primary" onClick={() => onOpenProject(project.projectId)}>
              {T.OPEN_PROJECT}
            </Button>
          ) : (
            <Button variant="primary" disabled={busy || !canTake} aria-busy={busy} onClick={() => void take()}>
              {T.TAKE}
            </Button>
          )}
        </>
      }
    >
      {head}
      <ErrorBanner error={error} />
      {reasonOf(error) === 'changed' && (
        <p>
          <Button size="sm" disabled={busy} onClick={() => void open(accepted)}>
            Ouvrir de nouveau
          </Button>
        </p>
      )}
      {T.openedLines(opened).map((line) => (
        <p key={line}>{line}</p>
      ))}
      {opened.strangers.map((s) => (
        <div key={s.fingerprint} className="banner banner-warning" role="status" data-testid="open-folder-stranger">
          {T.strangerLines(s, formatDateTime).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>
            Repère de cet ordinateur : <strong className="open-folder-mark">{s.short}</strong>
          </p>
          <Button size="sm" disabled={busy} aria-label={`${T.RECOGNIZE} : ${s.name}`} onClick={() => void open([...accepted, s.fingerprint])}>
            {T.RECOGNIZE}
          </Button>
        </div>
      ))}
      {(opened.continuations.length > 0 || choosesHere) && (
        <div className="open-folder-sides" {...(sides > 1 ? { role: 'group', 'aria-label': 'Ce qui peut continuer' } : {})}>
          {choosesHere && side(HERE, T.hereTitle(opened.hereAt, formatDateTime), T.TAKE_HERE, <Lines lines={opened.continuations.length === 1 && opened.continuations[0]!.lacks ? absenceLines(opened.continuations[0]!.lacks) : []} />)}
          {opened.continuations.map((c) => side(c.fileId, T.continuationTitle(c, formatDateTime), T.TAKE_COPY, <Continuation c={c} />, c.problems.length === 0))}
        </div>
      )}
      {opened.otherKey > 0 && (
        <div className="banner banner-warning" role="status" data-testid="open-folder-other-key">
          {T.otherKeyLines(opened.otherKey, opened.settled).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      {opened.newer > 0 && (
        <div className="banner banner-warning" role="status" data-testid="open-folder-newer">
          <p>{T.newerLine(opened.newer)}</p>
        </div>
      )}
      {opened.unreadable > 0 && <p className="small muted">{T.unreadableLine(opened.unreadable)}</p>}
      {opened.more && <p className="small muted">{T.MORE}</p>}
      {picked !== null && picked !== HERE && (
        <div data-testid="open-folder-never-back">
          <p>{T.neverBackLead(opened.hereAt !== null)}</p>
          <Lines lines={T.NEVER_BACK} />
        </div>
      )}
      {picked !== null && opened.motiveRequired && (
        <>
          <p>{project.begun ? T.BEGUN_LEAD : T.MOTIVE_LEAD}</p>
          <FormField label={T.MOTIVE_LABEL} htmlFor={`${id}-motive`} required hint={T.MOTIVE_HINT}>
            <textarea id={`${id}-motive`} value={motive} maxLength={500} rows={2} onChange={(e) => setMotive(e.target.value)} />
          </FormField>
        </>
      )}
      {busy && picked !== null && <p role="status">{T.TAKING}</p>}
    </Modal>
  );
}

function Continuation({ c }: { c: FolderContinuation }) {
  return (
    <>
      {c.problems.map((line) => (
        <p key={line} className="banner banner-warning">
          {line}
        </p>
      ))}
      {c.brings && <Lines lines={absenceLines(c.brings)} />}
      <Lines lines={c.warnings} />
      <Lines lines={c.notCarried} />
      <StaysHere lines={c.staysHere} />
    </>
  );
}

function StaysHere({ lines }: { lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <>
      <p>{T.STAYS_HERE}</p>
      <Lines lines={lines} />
    </>
  );
}

function Lines({ lines }: { lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <ul>
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}
