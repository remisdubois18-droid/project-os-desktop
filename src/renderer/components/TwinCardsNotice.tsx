/**
 * « Entré deux fois » (D-1481) : le même fichier de téléphone, importé par deux personnes avant que leurs ordinateurs aient échangé. L'avis n'existe que
 * dans ce cas ; la personne choisit la fiche à garder, ou garde d'un geste la plus ancienne de chaque double qui dit la même chose.
 */
import { useMemo } from 'react';
import type { Item, Project } from '../../core/contracts/entities';
import type { TwinCards, TwinChoice } from '../../core/domain/import-twins';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { askConfirm } from './confirm-dialog';
import { andList, plural } from './text';
import { Button, ErrorBanner } from './ui';
import { useRunner } from './use-runner';
import './twin-cards.css';

type Module = 'guests' | 'visits';
interface Shown {
  twins: TwinCards;
  items: Item[];
}

/** « par Ana et Bo » ; une même personne sur ses deux ordinateurs : son nom seul. */
export function importedBy(items: readonly Pick<Item, 'createdBy'>[]): string {
  const names = [...new Set(items.map((i) => i.createdBy))];
  return `par ${andList(names)} avant que ${names.length > 1 ? 'leurs' : 'ses'} ordinateurs échangent`;
}
/** Doubles réunis d'un geste : ceux qui disent la même chose. */
export const oldestOf = (twins: readonly TwinCards[]): TwinChoice[] => twins.filter((t) => t.same).map(({ ids: [id, ...over] }) => ({ id: id!, over }));

export function TwinCardsNotice({ module, project, items, nameOf, lead, whyNot, openItem }: {
  module: Module;
  project: Project;
  items: readonly Item[];
  nameOf: (item: Item) => string;
  /** Première phrase, d'après le nombre de doubles. */
  lead: (n: number) => string;
  /** Pourquoi la personne ne peut pas mettre cette fiche à la corbeille ; `null` : elle le peut. */
  whyNot: (item: Item) => string | null;
  openItem: (id: string) => void;
}) {
  const projectId = project.id;
  const { data } = useQuery<TwinCards[]>(() => (module === 'guests' ? call('guests.twins', { projectId }) : call('visits.twins', { projectId })), [module, projectId], (notices) => notices.some((n) => n.projectId === projectId));
  const { run, error, busy } = useRunner({ once: true });
  const shown = useMemo((): Shown[] => {
    const byId = new Map(items.map((i) => [i.id, i]));
    return (data ?? []).map((twins) => ({ twins, items: twins.ids.flatMap((id) => byId.get(id) ?? []) })).filter((s) => s.items.length === s.twins.ids.length);
  }, [data, items]);
  if (shown.length === 0) return null;
  const keep = async (choices: TwinChoice[], title: string, gone: string, confirmLabel: string) => {
    const message = `${gone}, avec ses commentaires et ses pièces jointes. Elle s’y retrouve en cas d’erreur.`;
    if (!(await askConfirm({ title, message, confirmLabel, cancelLabel: 'Annuler', danger: false }))) return;
    const params = { projectId, keep: choices };
    await run(
      () => (module === 'guests' ? call('guests.keepTwins', params) : call('visits.keepTwins', params)),
      ({ removed }) => `${plural(removed, 'fiche en double mise', 'fiches en double mises')} à la corbeille.`,
    );
  };
  const mayKeep = (cards: readonly Item[]): boolean => cards.every((i) => whyNot(i) === null);
  const refusal = shown.flatMap((s) => s.items).map(whyNot).find((why) => why !== null);
  const all = oldestOf(shown.filter((s) => mayKeep(s.items)).map((s) => s.twins));
  const lines = (
    <ul>
      {shown.map(({ twins, items: cards }) => (
        <li key={twins.ids.join()} data-testid="twin">
          <span>
            <strong>{nameOf(cards[0]!)}</strong> :{' '}
            {cards.map((i, n) => (
              <span key={i.id}>
                {n > 0 && (n === cards.length - 1 ? ' et ' : ', ')}
                <button type="button" className="link-button" onClick={() => openItem(i.id)}>
                  {i.ref}
                </button>{' '}
                par {i.createdBy}
              </span>
            ))}
            .{!twins.same && ' Elles ne disent plus la même chose : ouvrez-les avant de choisir.'}
          </span>
          {mayKeep(cards) &&
            cards.map((i) => (
              <Button
                key={i.id}
                size="sm"
                disabled={busy}
                aria-label={`Garder ${i.ref}, ${nameOf(i)}`}
                onClick={() => void keep([{ id: i.id, over: twins.ids.filter((id) => id !== i.id) }], `Garder ${i.ref} ?`, `${andList(cards.filter((x) => x !== i).map((x) => x.ref))} ira à la corbeille`, `Garder ${i.ref}`)}
              >
                Garder {i.ref}
              </Button>
            ))}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="banner banner-warning twin-cards" role="status" data-testid="twin-cards">
      <ErrorBanner error={error} title="Rien n’a changé." />
      <p>
        {lead(shown.length)} : le même fichier a été importé {importedBy(shown.flatMap((s) => s.items))}.{' '}
        {refusal && `Pour n’en garder qu’une : ${refusal[0]!.toLowerCase()}${refusal.slice(1)}`}
        {all.length > 1 && (
          <Button size="sm" disabled={busy} onClick={() => void keep(all, 'N’en garder qu’une de chaque ?', `La plus ancienne reste. L’autre va à la corbeille`, 'N’en garder qu’une')}>
            N’en garder qu’une de chaque…
          </Button>
        )}
      </p>
      {shown.length > 3 ? (
        <details>
          <summary>Voir lesquelles</summary>
          {lines}
        </details>
      ) : (
        lines
      )}
    </div>
  );
}
