/**
 * « Ce qui change » (SM-16, §25-§26) : la différence entre une version de méthode et la précédente, en mots simples, à la
 * publication et sur la page d'une version. `ChangesView` ne fait que montrer (aucune lecture) ; `ChangesAgainstPrevious` lit la
 * version précédente par les deux lectures déjà offertes (`methods.list`, `methods.get`) et calcule par `compareWithPrevious` :
 * aucun appel neuf, aucune écriture. Une lecture qui échoue ne bloque rien (la publication reste possible).
 *
 * Au clavier : le détail est un `<details>` natif (Tab, Entrée). Un signe (+, −, ~) est toujours suivi de ses mots.
 */
import { useEffect, useId, useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { MethodChanges } from '../../../core/domain/method-diff';
import { CHANGES, changeLines, compareWithPrevious, limitNote, summaryLine } from '../../../core/studio/diff';
import { call } from '../../api/client';

export type ChangesState = { kind: 'loading' } | { kind: 'failed' } | { kind: 'first' } | { kind: 'ready'; previous: string; changes: MethodChanges };

export function ChangesView({ state, level }: { state: ChangesState; level: 2 | 3 }) {
  const id = useId();
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <section className="studio-changes" aria-labelledby={id} data-changes={state.kind}>
      <Heading id={id}>{CHANGES.title}</Heading>
      {state.kind === 'loading' && (
        <p className="muted" role="status">
          {CHANGES.loading}
        </p>
      )}
      {state.kind === 'failed' && <p className="banner banner-info">{CHANGES.failed}</p>}
      {state.kind === 'first' && <p>{CHANGES.first}</p>}
      {state.kind === 'ready' && <Ready previous={state.previous} changes={state.changes} />}
    </section>
  );
}

function Ready({ previous, changes }: { previous: string; changes: MethodChanges }) {
  const lines = changeLines(changes);
  const note = limitNote(changes);
  return (
    <>
      <p className="muted small">{CHANGES.against(previous)}</p>
      <p data-changes-summary>{summaryLine(changes)}</p>
      {lines.length > 0 && (
        <details data-changes-detail>
          <summary>{CHANGES.detail}</summary>
          <ul>
            {lines.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </details>
      )}
      {note && <p className="muted small">{note}</p>}
    </>
  );
}

/**
 * Lit la version précédente de la méthode et montre ce qui change. `versions` : les versions que l'écran connaît déjà (la page
 * d'une version) ; absentes, la liste de la méthode est lue (la fenêtre de publication).
 */
export function ChangesAgainstPrevious({
  methodKey,
  version,
  definition,
  versions,
  level,
}: {
  methodKey: string;
  version: string;
  definition: MethodDefinition;
  versions?: readonly { version: string; status: string }[];
  level: 2 | 3;
}) {
  const [state, setState] = useState<ChangesState>({ kind: 'loading' });
  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'loading' });
    compareWithPrevious(
      {
        list: async () => (await call('methods.list', { includeDrafts: false })).filter((m) => m.key === methodKey),
        get: async (v) => (await call('methods.get', { key: methodKey, version: v })).definition,
      },
      version,
      definition,
      versions,
    )
      .then((r) => {
        if (!cancelled) setState(r.previous === null || r.changes === null ? { kind: 'first' } : { kind: 'ready', previous: r.previous, changes: r.changes });
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'failed' });
      });
    return () => {
      cancelled = true;
    };
    // `versions` change d'identité à chaque rendu de la page : la liste des numéros suffit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [methodKey, version, definition, (versions ?? []).map((v) => `${v.version}:${v.status}`).join('|')]);
  return <ChangesView state={state} level={level} />;
}
