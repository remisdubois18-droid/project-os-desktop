/**
 * Section « Répartition des cartes du tableau » du tableau de bord (T8, UC-15 partiel ; D-66, D-69) : lecture seule, sous les encarts,
 * un bloc par vue Kanban de la méthode (aucun titre pour une méthode sans tableau). Les nombres sont propres au tableau : ils
 * n'entrent dans aucun nombre du projet, ne changent ni l'étape, ni l'avancement, ni les rappels. Les colonnes viennent de
 * l'assemblage commun avec le Planning (`board-columns-view.ts`), le rangement de `card-groups.ts`, le responsable de la règle du
 * filtre ; aucune lecture n'est faite ici (crochets existants, droit lu sans trace). Un compte ne voit jamais un nom ni un nombre
 * qui vient de ce qu'il ne lit pas.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { groupCards, type CardGroup } from '../../../core/domain/card-groups';
import { sortLabels } from '../../../core/domain/labels';
import { onAppEvent } from '../../api/client';
import { findType } from '../../../core/domain/method-model';
import type { ProjectContext } from '../types';
import { isCopy } from './copy-text';
import { makeFilterEnv, peopleIn } from './views/kanban-filter';
import { useBoardColumnsView } from './views/board-columns-view';
import { useLabelsState } from './views/use-labels-state';
import { SPREAD_DEFAULT, useDisplay, type SpreadDisplay } from './views/view-display-memory';
import {
  ARCHIVE_UNREAD_NOTE, BY_ASSIGNEE, BY_COLUMN, BY_LABEL, COLUMNS_UNREAD, LABELS_UNREAD, MANY_LABELS_NOTE, NONE_ASSIGNEE, NONE_COLUMN, NONE_LABEL, NO_ASSIGNEE, NO_CARDS,
  NO_EFFECT_NOTE, SPREAD_TOGGLE_CLOSED, SPREAD_TOGGLE_OPEN, VISIBLE_LINES, cardsCount, moreLines, spreadTitle,
} from './board-spread-messages';
import './board-spread.css';

export interface Line {
  key: string;
  name: string;
  count: number;
}

function Lines({ title, lines, total, note }: { title: string; lines: Line[]; total: number; note?: string }) {
  const shown = lines.slice(0, VISIBLE_LINES);
  const rest = lines.slice(VISIBLE_LINES);
  const row = (l: Line) => (
    <tr key={l.key}>
      <th scope="row">{l.name}</th>
      <td>{cardsCount(l.count)}</td>
      <td>
        <span className="board-spread-bar" aria-hidden="true">
          <span style={{ width: `${total > 0 ? Math.min(100, Math.round((l.count / total) * 100)) : 0}%` }} />
        </span>
      </td>
    </tr>
  );
  return (
    <div>
      <table className="board-spread-table" data-testid="board-spread-table">
        <caption>{title}</caption>
        <tbody>{shown.map(row)}</tbody>
      </table>
      {rest.length > 0 && (
        <details className="board-spread-more">
          <summary>{moreLines(rest.length)}</summary>
          <table className="board-spread-table">
            <caption className="sr-only">{title}</caption>
            <tbody>{rest.map(row)}</tbody>
          </table>
        </details>
      )}
      {note && <p className="muted small">{note}</p>}
    </div>
  );
}

const withNone = (groups: CardGroup[], none: string): Line[] => groups.map((g) => ({ key: g.key, name: g.none ? none : g.label, count: g.ids.length }));

export interface SpreadTables {
  assignee: Line[] | null;
  label: Line[] | null;
  column: Line[] | null;
}

export interface SpreadInput {
  def: MethodDefinition;
  typeKeys: readonly string[];
  /** Cartes du tableau (archivées retirées pour un compte qui lit l'archive). */
  cards: readonly Item[];
  /** Étiquettes : `null` quand le compte ne les lit pas (ou en copie partielle). */
  labels: { labels: readonly { id: string; name: string; color: string }[]; labelsOf: (id: string) => readonly { id: string; name: string }[] } | null;
  /** Colonnes du tableau ; `null` quand elles ne sont pas lisibles (et que la méthode n'a pas d'étapes fixes). */
  columns: readonly { id: string; label: string; cardIds: string[] }[] | null;
}

/** Les trois répartitions d'un tableau : un tableau de lignes par critère, `null` quand le critère n'est pas lisible. Fonction pure. */
export function buildSpreadTables(a: SpreadInput): SpreadTables {
  const out: SpreadTables = { assignee: null, label: null, column: null };
  const cards = [...a.cards];
  if (a.typeKeys.some((k) => findType(a.def, k)?.roles?.assignee !== undefined)) {
    const personOf = makeFilterEnv({ def: a.def, items: cards, assignments: [], late: new Set(), today: '1970-01-01' }).personOf;
    out.assignee = withNone(groupCards({ cards, by: 'assignee', personOf: (id) => personOf({ id } as never), people: peopleIn(cards, personOf) }), NONE_ASSIGNEE);
  }
  if (a.labels) out.label = withNone(groupCards({ cards, by: 'label', labelsOf: a.labels.labelsOf, labels: sortLabels(a.labels.labels) }), NONE_LABEL);
  if (a.columns) {
    const groups = groupCards({ cards, by: 'column', columns: a.columns });
    const counts = new Map(groups.map((g) => [g.key, g]));
    // Une colonne vide est une colonne : toutes sont listées, dans l'ordre du tableau.
    out.column = [
      ...a.columns.map((c) => ({ key: c.id, name: counts.get(c.id)?.label ?? c.label, count: counts.get(c.id)?.ids.length ?? 0 })),
      ...groups.filter((g) => g.none).map((g) => ({ key: g.key, name: NONE_COLUMN, count: g.ids.length })),
    ];
  }
  return out;
}

/** Un bloc, prêt à dessiner (les lectures sont faites par `SpreadBlock`). */
export function SpreadBlockView({ viewKey, title, tables, total, readsArchive }: { viewKey: string; title: string; tables: SpreadTables; total: number; readsArchive: boolean }) {
  return (
    <section className="board-spread-block" aria-labelledby={`board-spread-${viewKey}`} data-testid="board-spread-block" data-view={viewKey}>
      <h3 id={`board-spread-${viewKey}`}>{title}</h3>
      <p className="muted small">{NO_EFFECT_NOTE}</p>
      {!readsArchive && <p className="muted small">{ARCHIVE_UNREAD_NOTE}</p>}
      {total === 0 ? (
        <p className="muted">{NO_CARDS}</p>
      ) : (
        <div className="board-spread-tables">
          {tables.column ? <Lines title={BY_COLUMN} lines={tables.column} total={total} /> : <p className="muted small">{COLUMNS_UNREAD}</p>}
          {tables.assignee ? <Lines title={BY_ASSIGNEE} lines={tables.assignee} total={total} /> : <p className="muted small">{NO_ASSIGNEE}</p>}
          {tables.label ? <Lines title={BY_LABEL} lines={tables.label} total={total} note={MANY_LABELS_NOTE} /> : <p className="muted small">{LABELS_UNREAD}</p>}
        </div>
      )}
    </section>
  );
}

/** Délai sans changement de compte ni de droits avant de lire (ms). */
const QUIET_MS = 700;

/**
 * Faux pendant un changement de compte ou de droits, et un court instant après. Cette section est montée sur la page d'arrivée du
 * projet : une lecture lancée sous le compte précédent peut aboutir après le changement et serait alors refusée (et inscrite au Journal)
 * pour le nouveau compte. Aucune lecture ne part donc tant que les droits bougent ; celles qui sont déjà parties sont des lectures
 * faites à l'arrivée, bien avant.
 */
function useQuietRights(): boolean {
  const [quiet, setQuiet] = useState(true);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = onAppEvent('data.changed', (notices) => {
      if (!notices.some((n) => n.entityKind.startsWith('access'))) return;
      setQuiet(false);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setQuiet(true), QUIET_MS);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, []);
  return quiet;
}

/** Un bloc par tableau : ses propres lectures (un composant par bloc, jamais de crochet dans une boucle de blocs). */
function SpreadBlock({ ctx, view }: { ctx: ProjectContext; view: ViewDef }) {
  const quiet = useQuietRights();
  return quiet ? <SpreadBlockReads ctx={ctx} view={view} /> : null;
}

function SpreadBlockReads({ ctx, view }: { ctx: ProjectContext; view: ViewDef }) {
  const board = useBoardColumnsView(ctx, view);
  const labels = useLabelsState(ctx, true);
  const labelsRead = !labels.limited && !labels.copy && labels.state !== null;
  const tables = useMemo(
    () =>
      board.available && board.ready && labels.ready
        ? buildSpreadTables({
            def: ctx.method.definition,
            typeKeys: view.typeKeys,
            cards: board.items,
            labels: labelsRead ? { labels: labels.state!.labels, labelsOf: labels.labelsOf } : null,
            columns: board.columnsRead || board.mode === 'fixed' ? board.columns : null,
          })
        : null,
    [board.available, board.ready, board.items, board.columns, board.columnsRead, board.mode, labels.ready, labels.state, labels.labelsOf, labelsRead, ctx.method.definition, view.typeKeys],
  );
  if (!board.available || !tables) return null;
  return <SpreadBlockView viewKey={view.key} title={spreadTitle(view.label)} tables={tables} total={board.items.length} readsArchive={board.readsArchive} />;
}

export function BoardSpreadSection({ ctx }: { ctx: ProjectContext }) {
  const [display, setDisplay] = useDisplay<SpreadDisplay>('spread', ctx.project.id, 'cockpit', SPREAD_DEFAULT);
  const boards = ctx.method.definition.views.filter((v) => v.kind === 'kanban');
  // Copie partielle ou méthode sans tableau : aucune section, aucun titre, aucune phrase.
  if (isCopy(ctx.project) || boards.length === 0) return null;
  return (
    <div className="board-spread" data-testid="board-spread">
      <div>
        <button type="button" className="btn btn-secondary btn-sm" aria-expanded={!display.folded} aria-controls="board-spread-blocks" data-testid="board-spread-toggle" onClick={() => setDisplay({ folded: !display.folded })}>
          {display.folded ? SPREAD_TOGGLE_CLOSED : SPREAD_TOGGLE_OPEN}
        </button>
      </div>
      <div id="board-spread-blocks" hidden={display.folded}>
        {/* Aucune lecture tant que la section est repliée (D-113). */}
        {!display.folded &&
          boards.map((v) => (
            <SpreadBlock key={v.key} ctx={ctx} view={v} />
          ))}
      </div>
    </div>
  );
}
