/** Une saisie à vérifier : ce qui s'est passé, les valeurs côte à côte, et le geste possible (D-537). La même carte sert à la page Équipe et à la fiche. */
import { Fragment, useContext, useState } from 'react';
import type { TeamReviewEntry, TeamReviewValue, TeamReviewView } from '../../../../core/contracts/api/team-review';
import { call, type ApiError } from '../../../api/client';
import { askConfirm } from '../../../components/confirm-dialog';
import { Button, ErrorBanner } from '../../../components/ui';
import type { Runner } from '../../../components/use-runner';
import { NavigationContext } from '../../../shell/navigation';
import { timerWarning } from '../../projects/time/StopTimer';
import { agoText, ofPerson } from '../team-texts';
import { dropQuestion, joined, saidBy, valueText } from './review-texts';

function Value({ value, tag, action }: { value: TeamReviewValue; tag: string | null; action: React.ReactNode }) {
  return (
    <li className="team-review-value" data-review-value={value.text}>
      <div>
        <p className="team-review-text">{valueText(value.text)}</p>
        <p className="muted small">
          {saidBy(value)}
          {tag && ` · ${tag}`}
        </p>
      </div>
      {action}
    </li>
  );
}

type Settled = { kind: 'shown' } | { kind: 'other'; key: string } | { kind: 'delete' };

/** Un avis dans sa carte. `message` : `null` quand la carte l'a déjà dit pour tous ses champs. `locked` : la fiche a une saisie pas encore enregistrée. */
function Entry({ entry: e, message, runner, locked }: { entry: TeamReviewEntry; message: string | null; runner: Runner; locked: boolean }) {
  /** Le refus d'un geste se lit ici, sous les yeux, et pas en tête d'une longue liste. */
  const [failed, setFailed] = useState<ApiError | null>(null);
  const at = { id: e.id, mark: e.mark };
  const can = (a: TeamReviewEntry['actions'][number]) => e.actions.includes(a);
  const about = `${e.subject}${e.field === null ? '' : `, ${e.field}`}`;
  const off = runner.busy || locked;
  const act = (fn: () => Promise<TeamReviewView>, done: string) => {
    setFailed(null);
    return runner.run(fn, done, setFailed);
  };
  const settle = (choice: Settled, done: string) => act(() => call('team.settleReview', { ...at, choice }), done);
  const remove = async () => {
    const ok = await askConfirm({ title: 'Supprimer quand même ?', message: `${e.subject} ira à la corbeille pour toute l’équipe, avec les dernières modifications.${await timerWarning({ itemIds: e.itemId ? [e.itemId] : [] }, 'l’élément supprimé')}`, confirmLabel: 'Supprimer', cancelLabel: 'Garder' });
    if (ok) await settle({ kind: 'delete' }, 'Élément supprimé');
  };
  // Temps d'un autre membre : les mêmes gestes, dits pour ce qu'ils font.
  const late = e.kind === 'late';
  const drop = dropQuestion(e);
  const [againLabel, seenLabel] = [late ? 'Ajouter au projet' : 'Proposer à nouveau', drop ? 'Écarter' : 'C’est vu'];
  const read = async () => {
    if (drop && !(await askConfirm({ ...drop, confirmLabel: 'Écarter', cancelLabel: 'Garder' }))) return;
    await act(() => call('team.readReview', { entries: [at] }), drop ? (late ? 'Temps écartés' : 'Saisie écartée') : '');
  };
  return (
    <div className="team-review-entry" data-review={e.kind} role="group" aria-label={about}>
      {message && <p>{joined(message)}</p>}
      {e.shown && (
        <ul className="team-review-values">
          <Value
            value={e.shown}
            tag={e.kind === 'decisions' ? 'Celle qui compte' : 'Affichée'}
            action={
              can('shown') ? (
                <Button size="sm" disabled={off} aria-label={`Garder la valeur affichée : ${about}`} onClick={() => void settle({ kind: 'shown' }, `${about} : ${valueText(e.shown!.text).slice(0, 60)}`)}>
                  Garder
                </Button>
              ) : can('recompute') ? (
                <Button size="sm" disabled={off} aria-label={`Recalculer : ${about}`} onClick={() => void settle({ kind: 'shown' }, 'Valeur recalculée')}>
                  Recalculer
                </Button>
              ) : null
            }
          />
          {e.others.map((o) => (
            <Value
              key={o.key}
              value={o}
              tag={null}
              action={
                can('other') && (
                  <Button size="sm" disabled={off} aria-label={`Prendre ${o.mine ? 'votre valeur' : `la valeur ${o.memberName ? ofPerson(o.memberName) : 'de l’autre personne'}`} : ${about}`} onClick={() => void settle({ kind: 'other', key: o.key }, `${about} : ${valueText(o.text).slice(0, 60)}`)}>
                    Prendre celle-ci
                  </Button>
                )
              }
            />
          ))}
        </ul>
      )}
      {e.lines.length > 0 && (
        <dl className="team-review-lines">
          {e.lines.map((l, i) => (
            <div key={i}>
              <dt>{joined(l.label)}</dt>
              <dd>
                <span className="team-review-text">{valueText(l.text)}</span>
                {l.now !== null && <span className="muted small">Dans le projet : {valueText(l.now)}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {e.more && <p className="muted small">{late ? 'Seuls les plus grands temps sont montrés ici.' : 'Cette saisie a d’autres modifications, non montrées ici.'}{can('again') && ` « ${againLabel} » les reprend toutes.`}</p>}
      {(can('again') || can('seen') || can('delete')) && (
        <div className="team-review-actions">
          {can('again') && (
            <Button size="sm" disabled={off} aria-label={`${againLabel} : ${about}`} onClick={() => void act(() => call('team.proposeAgain', at), late ? 'Temps ajoutés au projet' : 'Saisie refaite')}>
              {againLabel}
            </Button>
          )}
          {can('seen') && (
            <Button size="sm" variant={can('again') ? 'ghost' : 'secondary'} disabled={runner.busy} aria-label={`${seenLabel} : ${about}`} onClick={() => void read()}>
              {drop ? `${seenLabel}…` : seenLabel}
            </Button>
          )}
          {can('delete') && (
            <Button size="sm" variant="ghost" disabled={off} aria-label={`Supprimer quand même : ${about}`} onClick={() => void remove()}>
              Supprimer quand même…
            </Button>
          )}
        </div>
      )}
      <ErrorBanner error={failed} />
    </div>
  );
}

/** `inItem` : dans la fiche elle-même, son nom ne se répète pas. Plusieurs avis : les champs d'une même fiche. */
export function ReviewCard({ entries, runner, inItem = false, locked = false }: { entries: readonly TeamReviewEntry[]; runner: Runner; inItem?: boolean; locked?: boolean }) {
  const nav = useContext(NavigationContext);
  const first = entries[0]!;
  const { itemId, projectId } = first;
  const several = entries.length > 1;
  const said = several && entries.every((e) => e.message === first.message) ? first.message : null;
  const latest = entries.reduce((a, e) => (e.at > a ? e.at : a), '');
  // Un avis sur le projet lui-même porte déjà son nom.
  const place = first.projectName !== null && (first.subject === first.projectName || first.subject.includes(`« ${first.projectName} »`)) ? null : first.projectName;
  const title = inItem ? (several ? null : first.field) : joined(first.subject);
  return (
    <article className="card team-review-card" aria-label={inItem ? (first.field ?? first.subject) : first.subject}>
      {title !== null && (
        <header>
          <h3 tabIndex={-1}>
            {!inItem && nav && itemId !== null && projectId !== null ? (
              <button type="button" className="link-button" onClick={() => nav.navigate({ kind: 'project', projectId, itemId, returnTo: 'team-review' })}>
                {title}
              </button>
            ) : (
              title
            )}
          </h3>
          {!inItem && <p className="muted small">{[several ? null : first.field, place, latest === '' ? null : agoText(latest)].filter(Boolean).join(' · ')}</p>}
        </header>
      )}
      {said !== null && <p>{joined(said)}</p>}
      {entries.map((e) => (
        <Fragment key={e.id}>
          {several && <h4>{e.field}</h4>}
          <Entry entry={e} message={said === null ? e.message : null} runner={runner} locked={locked} />
        </Fragment>
      ))}
    </article>
  );
}
