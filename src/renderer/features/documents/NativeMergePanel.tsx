/**
 * Comparer et fusionner (D-288, tranche Doc-H ; S15-b) : quand l'enregistrement d'un brouillon de l'éditeur natif est refusé parce
 * qu'une autre version est arrivée, la personne compare son brouillon et cette version **bloc par bloc** (puis ligne par ligne et
 * cellule par cellule dans un tableau), à partir de la version d'où part son brouillon. Identique ou changé d'un seul côté : repris ;
 * changé des deux côtés : conflit, **choix explicite** de la personne (jamais deviné) ; passage verrouillé : gardé tel quel, jamais
 * proposé au choix. Le résultat s'enregistre comme **nouvelle version** par `documents.saveNativeVersion` (version de départ : la
 * version arrivée, qui reste intacte). Règle : `core/documents/native-merge.ts`.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { DocumentDetail, NativeBlock, NativeDocument, NativeEditBlock } from '../../../core/contracts/api/documents';
import {
  mergeNativeVersions,
  missingChoices,
  nativeMergeEdits,
  type NativeMergeChoices,
  type NativeMergeMine,
  type NativeMergePiece,
  type NativeMergeRow,
  type NativeMergeSide,
  type NativeMergeStatus,
  type NativeMergeTaken,
} from '../../../core/documents/native-merge';
import { call, type ApiError } from '../../api/client';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { useRunner } from './common';

export interface NativeMergePanelProps {
  /** Version d'où part le brouillon (lue en blocs). */
  base: NativeDocument;
  /** Brouillon, bloc par bloc, avec son rang dans `base`. */
  mine: readonly NativeMergeMine[];
  /** Version arrivée (lue en blocs) : version de départ de l'enregistrement. */
  theirs: NativeDocument;
  /** Demande d'un bloc du brouillon (rang dans `theirs`, ou `null` : réécrit sans rang). */
  mineEdit: (mine: number, from: number | null) => NativeEditBlock;
  /** Note saisie dans l'éditeur (facultative). */
  note: string;
  /** Faux : comparaison seule (aucun enregistrement proposé). */
  writable: boolean;
  /** Rendu en lecture d'un bloc (celui de l'éditeur). */
  renderBlock: (block: NativeBlock) => ReactNode;
  onSaved: (detail: DocumentDetail) => void;
  /** Une version plus récente est arrivée pendant la fusion : la relire et comparer de nouveau. */
  onCompareAgain: () => void;
  onCancel: () => void;
}

const STATUS_LABEL = (status: NativeMergeStatus, theirs: number): string =>
  ({ same: 'Identique', mine: 'Repris de mon brouillon', theirs: `Repris de la version ${theirs}`, merged: 'Fusionné (lignes distinctes)', locked: 'Passage verrouillé gardé tel quel' })[status];
const STATUS_TONE: Record<NativeMergeStatus, 'neutral' | 'info' | 'success' | 'warning'> = { same: 'neutral', mine: 'info', theirs: 'info', merged: 'success', locked: 'warning' };

const sideLabel = (side: NativeMergeSide, theirs: number) => (side === 'mine' ? 'Garder mon brouillon' : side === 'theirs' ? `Garder la version ${theirs}` : `Garder les deux (mon ajout puis celui de la version ${theirs})`);

export function NativeMergePanel({ base, mine, theirs, mineEdit, note, writable, renderBlock, onSaved, onCompareAgain, onCancel }: NativeMergePanelProps) {
  const { run, busy, error } = useRunner();
  const [choices, setChoices] = useState<NativeMergeChoices>({});
  const [newer, setNewer] = useState<{ message: string; latest: number } | null>(null);
  const computed = useMemo(() => {
    try {
      return { merge: mergeNativeVersions(base.blocks, mine, theirs.blocks), failure: null };
    } catch (e) {
      return { merge: null, failure: e instanceof Error ? e.message : String(e) };
    }
  }, [base.blocks, mine, theirs.blocks]);
  const merge = computed.merge;
  // Brouillon modifié pendant la comparaison : les conflits sont recalculés et chaque choix est redemandé (jamais reporté sur un
  // autre conflit). Une simple relecture des mêmes versions (rafraîchissement de la page) garde les choix.
  const mergeKey = useMemo(() => (merge ? JSON.stringify(merge) : ''), [merge]);
  useEffect(() => setChoices({}), [mergeKey]);
  const missing = merge ? missingChoices(merge, choices) : [];
  const choose = (id: string, side: NativeMergeSide) => setChoices((c) => ({ ...c, [id]: side }));
  const v = theirs.version;

  const blockOf = (p: NativeMergeTaken): NativeBlock => (p.kind === 'theirs' ? theirs.blocks[p.theirs]! : mine[p.mine]!.block);
  const counts = useMemo(() => {
    const c = { same: 0, mine: 0, theirs: 0, merged: 0, locked: 0, removed: 0 };
    for (const p of merge?.pieces ?? []) {
      if (p.kind === 'theirs' || p.kind === 'mine') c[p.status]++;
      else if (p.kind === 'merged' || p.kind === 'table') c.merged++;
      else if (p.kind === 'removed') c.removed++;
    }
    return c;
  }, [merge]);

  const save = async () => {
    if (!merge) return;
    const result = nativeMergeEdits(merge, choices, mineEdit);
    if ('missing' in result) return;
    setNewer(null);
    const fullNote = `Fusion de mon brouillon (à partir de la version ${base.version}) et de la version ${v}${note.trim() ? ` — ${note.trim()}` : ''}`.slice(0, 2000);
    const saved = await run(
      () => call('documents.saveNativeVersion', { documentId: theirs.documentId, baseVersion: v, blocks: result.edits, note: fullNote }),
      (r) => `Version ${r.currentVersion} enregistrée : fusion de votre brouillon et de la version ${v} (les versions précédentes sont conservées)`,
      (e: ApiError) => {
        const latest = (e.details as { latestVersion?: unknown } | undefined)?.latestVersion;
        if (e.code === 'CONFLICT' && typeof latest === 'number') setNewer({ message: e.message, latest });
      },
    );
    if (saved) onSaved(saved);
  };

  const headingId = `native-merge-${theirs.documentId}`;
  return (
    <section className="documents-block" aria-labelledby={headingId} data-testid="native-merge" data-merge-base={base.version} data-merge-theirs={v}>
      <h4 id={headingId}>
        Comparer et fusionner — mon brouillon (à partir de la version {base.version}) et la version {v}
      </h4>
      {computed.failure && <p className="banner banner-warning" role="alert">{computed.failure}</p>}
      {!theirs.editable && <p className="banner banner-warning" role="alert">La version {v} ne peut pas être lue en blocs : {theirs.refusal} Aucune fusion n’est possible ; enregistrez votre brouillon comme version suivante ou ouvrez le document dans l’éditeur du poste.</p>}
      <ErrorBanner error={newer ? null : error} />
      {newer && (
        <div className="banner banner-warning" role="alert" data-native-merge-newer={newer.latest}>
          <p>{newer.message}</p>
          <Button size="sm" disabled={busy} onClick={onCompareAgain}>Comparer de nouveau avec la version {newer.latest}</Button>
        </div>
      )}
      {merge && theirs.editable && (
        <>
          <p className="small" role="status" data-testid="native-merge-summary">
            {counts.same} identique{counts.same > 1 ? 's' : ''} · {counts.mine} repris de mon brouillon · {counts.theirs} repris de la version {v} · {counts.merged} fusionné{counts.merged > 1 ? 's' : ''} · {counts.locked} verrouillé{counts.locked > 1 ? 's' : ''} gardé{counts.locked > 1 ? 's' : ''} tel{counts.locked > 1 ? 's' : ''} quel{counts.locked > 1 ? 's' : ''} · {counts.removed} retiré{counts.removed > 1 ? 's' : ''} ·{' '}
            <strong>{merge.conflicts.length} conflit{merge.conflicts.length > 1 ? 's' : ''} à trancher</strong>
          </p>
          <ol className="native-merge-list" style={{ listStyle: 'none', padding: 0 }}>
            {merge.pieces.map((p, i) => (
              <li key={i} className="native-merge-piece" data-merge-kind={p.kind} data-merge-status={'status' in p ? p.status : undefined} style={{ margin: '0 0 12px' }}>
                <Piece p={p} v={v} base={base} theirs={theirs} blockOf={blockOf} renderBlock={renderBlock} choices={choices} choose={choose} />
              </li>
            ))}
          </ol>
          <div className="documents-actions">
            {writable && (
              <Button variant="primary" disabled={busy || missing.length > 0} onClick={() => void save()} data-testid="native-merge-save">
                Enregistrer la fusion comme version {v + 1}
              </Button>
            )}
            {missing.length > 0 && <span className="small muted" data-testid="native-merge-missing">Reste {missing.length} choix à faire : rien n’est choisi à votre place.</span>}
          </div>
        </>
      )}
      <div className="documents-actions">
        <Button variant="ghost" disabled={busy} onClick={onCancel}>
          Revenir à mon brouillon
        </Button>
      </div>
    </section>
  );
}

function Piece({ p, v, base, theirs, blockOf, renderBlock, choices, choose }: { p: NativeMergePiece; v: number; base: NativeDocument; theirs: NativeDocument; blockOf: (p: NativeMergeTaken) => NativeBlock; renderBlock: (b: NativeBlock) => ReactNode; choices: NativeMergeChoices; choose: (id: string, side: NativeMergeSide) => void }) {
  if (p.kind === 'theirs' || p.kind === 'mine') {
    return (
      <>
        <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL(p.status, v)}</Badge>
        {renderBlock(blockOf(p))}
      </>
    );
  }
  if (p.kind === 'merged') {
    return (
      <>
        <Badge tone={STATUS_TONE.merged}>{STATUS_LABEL('merged', v)}</Badge>
        {renderBlock(p.block)}
      </>
    );
  }
  if (p.kind === 'removed') {
    const who = p.side === 'mine' ? 'Retiré dans mon brouillon' : p.side === 'theirs' ? `Retiré dans la version ${v}` : 'Retiré des deux côtés';
    return (
      <>
        <Badge tone="neutral">{who}</Badge>
        <div className="muted" style={{ textDecoration: 'line-through' }}>{renderBlock(base.blocks[p.base]!)}</div>
      </>
    );
  }
  if (p.kind === 'table') return <MergedTable p={p} v={v} theirs={theirs} choices={choices} choose={choose} />;
  return (
    <fieldset className="native-merge-conflict" data-merge-conflict={p.id} style={{ border: '1px solid var(--color-warning, #b45309)', padding: 8 }}>
      <legend>
        <Badge tone="warning">Conflit</Badge> {p.reason} — à vous de choisir
      </legend>
      {p.options.map((o) => (
        <div key={o.side} style={{ margin: '0 0 8px' }}>
          <label>
            <input type="radio" name={`merge-${p.id}`} checked={choices[p.id] === o.side} onChange={() => choose(p.id, o.side)} /> {sideLabel(o.side, v)}
          </label>
          <div style={{ marginLeft: 24 }}>{o.pieces.length ? o.pieces.map((x, n) => <div key={n}>{renderBlock(blockOf(x))}</div>) : <span className="muted small">(supprimé)</span>}</div>
        </div>
      ))}
    </fieldset>
  );
}

function MergedTable({ p, v, theirs, choices, choose }: { p: Extract<NativeMergePiece, { kind: 'table' }>; v: number; theirs: NativeDocument; choices: NativeMergeChoices; choose: (id: string, side: NativeMergeSide) => void }) {
  const width = p.columns.length;
  const row = (r: NativeMergeRow, n: number) => {
    if (r.kind === 'removed') {
      return (
        <tr key={n} className="muted" style={{ textDecoration: 'line-through' }} data-merge-row="removed">
          {r.cells.map((c, m) => <td key={m}>{c}</td>)}
          <td><Badge tone="neutral">{r.side === 'mine' ? 'Retirée dans mon brouillon' : r.side === 'theirs' ? `Retirée dans la version ${v}` : 'Retirée des deux côtés'}</Badge></td>
        </tr>
      );
    }
    if (r.kind === 'conflict') {
      return (
        <tr key={n} data-merge-conflict={r.id}>
          <td colSpan={width + 1}>
            <fieldset className="native-merge-conflict">
              <legend><Badge tone="warning">Conflit</Badge> {r.reason} — à vous de choisir</legend>
              {r.options.map((o) => (
                <label key={o.side} style={{ display: 'block' }}>
                  <input type="radio" name={`merge-${r.id}`} checked={choices[r.id] === o.side} onChange={() => choose(r.id, o.side)} /> {sideLabel(o.side, v)} :{' '}
                  {o.rows.length ? o.rows.map((x) => x.cells.join(' | ')).join(' ; ') : '(aucune ligne)'}
                </label>
              ))}
            </fieldset>
          </td>
        </tr>
      );
    }
    return (
      <tr key={n} data-merge-row={r.status}>
        {r.cells.map((c, m) =>
          'id' in c ? (
            <td key={m} data-merge-conflict={c.id}>
              <fieldset className="native-merge-conflict">
                <legend><Badge tone="warning">Conflit</Badge> {p.columns[m]} — à vous de choisir</legend>
                {(['mine', 'theirs'] as const).map((side) => (
                  <label key={side} style={{ display: 'block' }}>
                    <input type="radio" name={`merge-${c.id}`} checked={choices[c.id] === side} onChange={() => choose(c.id, side)} /> {sideLabel(side, v)} : {side === 'mine' ? c.mine : c.theirs}
                  </label>
                ))}
              </fieldset>
            </td>
          ) : (
            <td key={m} data-merge-cell={c.status}>{c.text}</td>
          ),
        )}
        <td>{r.status !== 'same' && <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL(r.status, v)}</Badge>}</td>
      </tr>
    );
  };
  return (
    <>
      <Badge tone={STATUS_TONE.merged}>Tableau fusionné ligne par ligne</Badge>
      <div className="table-wrap" data-merge-table={p.theirs} aria-label={`Tableau ${p.theirs + 1} de la version ${theirs.version}, fusionné`}>
        <table className="table">
          <thead>
            <tr>
              {p.columns.map((c, n) => <th key={n} scope="col">{c}</th>)}
              <th scope="col"><span className="sr-only">État</span></th>
            </tr>
          </thead>
          <tbody>{p.rows.map(row)}</tbody>
        </table>
      </div>
    </>
  );
}
