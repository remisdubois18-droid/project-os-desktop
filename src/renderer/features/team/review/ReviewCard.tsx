/** Une saisie à vérifier : ce qui s'est passé, les valeurs côte à côte, et le geste possible (D-537). La même carte sert à la page Équipe et à la fiche. */
import { useContext } from 'react';
import type { TeamReviewEntry, TeamReviewValue } from '../../../../core/contracts/api/team-review';
import { call } from '../../../api/client';
import { askConfirm } from '../../../components/confirm-dialog';
import { Button } from '../../../components/ui';
import type { Runner } from '../../../components/use-runner';
import { NavigationContext } from '../../../shell/navigation';
import { timerWarning } from '../../projects/time/StopTimer';
import { agoText } from '../team-texts';
import { saidBy, valueText } from './review-texts';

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

/** `inItem` : dans la fiche elle-même, son nom ne se répète pas. `locked` : la fiche a des modifications pas encore enregistrées. */
export function ReviewCard({ entry: e, runner, inItem = false, locked = false }: { entry: TeamReviewEntry; runner: Runner; inItem?: boolean; locked?: boolean }) {
  const nav = useContext(NavigationContext);
  const at = { id: e.id, mark: e.mark };
  const can = (a: TeamReviewEntry['actions'][number]) => e.actions.includes(a);
  const about = `${e.subject}${e.field === null ? '' : `, ${e.field}`}`;
  const off = runner.busy || locked;
  const settle = (choice: { kind: 'shown' } | { kind: 'other'; key: string } | { kind: 'delete' }, done: string) => runner.run(() => call('team.settleReview', { ...at, choice }), done);
  const remove = async () => {
    const ok = await askConfirm({ title: 'Supprimer quand même ?', message: `${e.subject} ira à la corbeille pour toute l’équipe, avec les dernières modifications.${await timerWarning({ itemIds: e.itemId ? [e.itemId] : [] }, 'l’élément supprimé')}`, confirmLabel: 'Supprimer', cancelLabel: 'Garder' });
    if (ok) await settle({ kind: 'delete' }, 'Élément supprimé');
  };
  // Temps d'un autre membre : les mêmes gestes, dits pour ce qu'ils font.
  const late = e.kind === 'late';
  const [againLabel, seenLabel] = late ? ['Ajouter au projet', 'Écarter'] : ['Proposer à nouveau', 'C’est vu'];
  const title = inItem ? (e.field ?? '') : e.subject;
  return (
    <article className="card team-review-card" data-review={e.kind} aria-label={about}>
      <header>
        {title !== '' && (
          <h3>
            {!inItem && nav && e.itemId !== null && e.projectId !== null ? (
              <button type="button" className="link-button" onClick={() => nav.navigate({ kind: 'project', projectId: e.projectId!, itemId: e.itemId! })}>
                {title}
              </button>
            ) : (
              title
            )}
          </h3>
        )}
        {!inItem && (
          <p className="muted small">
            {[e.field, e.projectName, e.at === '' ? null : agoText(e.at)].filter(Boolean).join(' · ')}
          </p>
        )}
      </header>
      <p>{e.message}</p>
      {e.shown && (
        <ul className="team-review-values">
          <Value
            value={e.shown}
            tag={e.kind === 'decisions' ? 'Celle qui compte' : 'Affichée'}
            action={
              can('shown') ? (
                <Button size="sm" disabled={off} aria-label={`Garder la valeur affichée : ${about}`} onClick={() => void settle({ kind: 'shown' }, 'Valeur gardée')}>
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
                  <Button size="sm" disabled={off} aria-label={`Prendre ${o.mine ? 'votre valeur' : `la valeur de ${o.memberName ?? 'l’autre personne'}`} : ${about}`} onClick={() => void settle({ kind: 'other', key: o.key }, 'Valeur changée')}>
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
              <dt>{l.label}</dt>
              <dd>
                <span className="team-review-text">{valueText(l.text)}</span>
                {l.now !== null && <span className="muted small">Aujourd’hui : {valueText(l.now)}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {e.more && <p className="muted small">{late ? 'Seuls les plus grands temps sont montrés ici.' : 'Cette saisie a d’autres modifications, non montrées ici.'}{can('again') && ` « ${againLabel} » les reprend toutes.`}</p>}
      {(can('again') || can('seen') || can('delete')) && (
        <div className="team-review-actions">
          {can('again') && (
            <Button size="sm" disabled={off} aria-label={`${againLabel} : ${about}`} onClick={() => void runner.run(() => call('team.proposeAgain', at), late ? 'Temps ajoutés au projet' : 'Saisie refaite')}>
              {againLabel}
            </Button>
          )}
          {can('seen') && (
            <Button size="sm" variant={can('again') ? 'ghost' : 'secondary'} disabled={runner.busy} aria-label={`${seenLabel} : ${about}`} onClick={() => void runner.run(() => call('team.readReview', { entries: [at] }))}>
              {seenLabel}
            </Button>
          )}
          {can('delete') && (
            <Button size="sm" variant="ghost" disabled={off} aria-label={`Supprimer quand même : ${about}`} onClick={() => void remove()}>
              Supprimer quand même…
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
