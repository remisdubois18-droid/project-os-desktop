/**
 * Comparer et fusionner (D-288, tranche Doc-H ; S15-b) : quand l'enregistrement d'un brouillon de l'éditeur natif est refusé parce
 * qu'une autre version est arrivée, la personne compare son brouillon et cette version **bloc par bloc** (puis ligne par ligne et
 * cellule par cellule dans un tableau), à partir de la version d'où part son brouillon. Identique ou changé d'un seul côté : repris ;
 * changé des deux côtés : conflit, **choix explicite** de la personne (jamais deviné) ; passage verrouillé : gardé tel quel, jamais
 * proposé au choix. Le résultat s'enregistre comme **nouvelle version** par `documents.saveNativeVersion` (version de départ : la
 * version arrivée, qui reste intacte). Règle : `core/documents/native-merge.ts`.
 *
 * D-288, tranche doc-h2 (S15-b, reste) : le même écran fusionne aussi **deux versions déjà enregistrées** (`saved`), choisies sur la
 * page du document avec leur version commune : l'une est gardée à l'octet (`theirs`), l'autre reprise bloc par bloc (`mine`) ;
 * l'enregistrement porte la provenance (`merge`). La comparaison en lecture seule de deux versions quelconques est
 * `NativeVersionsCompare` (`NativeCompare.tsx`, partagée avec l'éditeur : tranche natif-vues).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { DocumentDetail, NativeBlock, NativeDocument, NativeEditBlock, NativePictures } from '../../../core/contracts/api/documents';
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
import { NativeBlockView } from './NativeCompare';
import { PagePictures } from '../../components/page-picture';
import { newPictures } from '../../components/rich-editor/page/picture';
import { useRunner } from '../../components/use-runner';

// D-288, tranche natif-vues (CH-389) : la lecture d'un bloc et la comparaison de deux versions sont celles de l'éditeur
// (`NativeCompare.tsx`, une seule vue) ; la page du document (`DocumentView.tsx`) les lit encore ici.
export { NativeBlockView, NativeVersionsCompare } from './NativeCompare';

/** Version lue à l'écran : son identifiant la désigne, son numéro la nomme (il peut changer quand la version d'un collègue arrive). */
export type VersionRead = Pick<NativeDocument, 'version' | 'versionId'>;

/** Dernière version, dite par le refus d'un enregistrement ; `null` : ce refus n'en nomme pas. */
export function arrivedVersion(e: { code: string; details?: unknown }): VersionRead | null {
  const d = (e.details ?? {}) as { latestVersion?: unknown; latestVersionId?: unknown };
  return e.code === 'CONFLICT' && typeof d.latestVersion === 'number' && typeof d.latestVersionId === 'string' ? { version: d.latestVersion, versionId: d.latestVersionId } : null;
}

export interface NativeMergePanelProps {
  /** Version commune, lue en blocs : celle d'où part le brouillon, ou celle que les deux versions ont en commun. */
  base: NativeDocument;
  /** Version d'où part le brouillon. */
  draftFrom?: VersionRead;
  /** Brouillon, bloc par bloc, avec son rang dans `base`. */
  mine: readonly NativeMergeMine[];
  /** Images que cite `mine`, par repère. */
  pictures?: NativePictures | undefined;
  /** Version arrivée (lue en blocs) : version de départ de l'enregistrement. */
  theirs: NativeDocument;
  /** Demande d'un bloc du brouillon (rang dans `theirs`, ou `null` : réécrit sans rang). */
  mineEdit: (mine: number, from: number | null) => NativeEditBlock;
  /** Note saisie dans l'éditeur (facultative). */
  note: string;
  /** Faux : comparaison seule (aucun enregistrement proposé). */
  writable: boolean;
  /** Rendu en lecture d'un bloc ; par défaut `NativeBlockView`, la vue partagée de l'éditeur et de la page du document. */
  renderBlock?: (block: NativeBlock) => ReactNode;
  onSaved: (detail: DocumentDetail) => void;
  /** L'enregistrement est en cours : le brouillon ne doit plus changer. */
  onBusy?: (busy: boolean) => void;
  /**
   * Une version plus récente est arrivée pendant la fusion : la relire et comparer de nouveau (brouillon) ; deux versions
   * enregistrées : `latest` est la version arrivée, d'où partira l'enregistrement (la fusion elle-même ne change pas).
   */
  onCompareAgain: (latest: VersionRead) => void;
  onCancel: () => void;
  /**
   * doc-h2 : fusion de deux versions enregistrées (sans brouillon). `mine` est alors la version `other`, `base` leur version commune ;
   * `latest` : dernière version connue (l'enregistrement part d'elle, la version `theirs` restant la version de départ du fichier).
   */
  saved?: { other: VersionRead; latest: VersionRead };
}

/** Mots de l'écran : « mon brouillon » (Doc-H) ou « la version N » (doc-h2, deux versions enregistrées). */
function wordsOf(saved: NativeMergePanelProps['saved'], v: number) {
  const other = saved?.other.version;
  const mine = saved ? `la version ${other}` : 'mon brouillon';
  return {
    mine,
    status: (status: NativeMergeStatus): string =>
      ({ same: 'Identique', mine: `Repris de ${mine}`, theirs: `Repris de la version ${v}`, merged: 'Fusionné (lignes distinctes)', locked: 'Passage verrouillé gardé tel quel' })[status],
    side: (side: NativeMergeSide): string =>
      side === 'mine' ? `Garder ${mine}` : side === 'theirs' ? `Garder la version ${v}` : saved ? `Garder les deux (l’ajout de la version ${other} puis celui de la version ${v})` : `Garder les deux (mon ajout puis celui de la version ${v})`,
    removed: (side: 'mine' | 'theirs' | 'both', feminine = false): string => {
      const e = feminine ? 'e' : '';
      return side === 'mine' ? `Retiré${e} dans ${mine}` : side === 'theirs' ? `Retiré${e} dans la version ${v}` : `Retiré${e} des deux côtés`;
    },
    /** Motif d'un conflit (texte du noyau, écrit pour un brouillon) dit avec les numéros des deux versions. */
    reason: (text: string): string => (saved ? text.replaceAll('mon brouillon', `la version ${other}`).replaceAll('la version arrivée', `la version ${v}`) : text),
  };
}
type Words = ReturnType<typeof wordsOf>;

/**
 * doc-h2 : refus `CONFLICT` d'un enregistrement de fusion de deux versions enregistrées, dit sans parler de brouillon (le texte du
 * service est écrit pour l'éditeur). Version arrivée (`latestVersion`), copie de travail relevée comme version (`external`), ou copie
 * de travail changée hors de Project OS pendant l'enregistrement (sans numéro). Autre refus : `null` (montré tel quel).
 */
export function savedMergeRefusal(e: { code: string; details?: unknown }): { text: string; latest: VersionRead | null } | null {
  if (e.code !== 'CONFLICT') return null;
  const latest = arrivedVersion(e);
  const after = 'Relisez les versions : la fusion sera enregistrée après elle, sans la reprendre (elle reste une version à part). Vos choix sont gardés.';
  if (latest) {
    return (e.details as { external?: unknown }).external === true
      ? { text: `La copie de travail de ce document avait été modifiée hors de Project OS (éditeur du poste) : elle vient d’être enregistrée comme version ${latest.version}. Rien n’a été enregistré pour la fusion. ${after}`, latest }
      : { text: `La version ${latest.version} est arrivée pendant la fusion : rien n’a été enregistré. ${after}`, latest };
  }
  return { text: 'La copie de travail de ce document vient d’être modifiée hors de Project OS (éditeur du poste) : rien n’a été enregistré. Vos choix de fusion sont gardés à l’écran : enregistrez de nouveau ; la modification faite hors de Project OS sera d’abord enregistrée comme version à part.', latest: null };
}

const defaultBlock = (block: NativeBlock): ReactNode => <NativeBlockView block={block} />;

const STATUS_TONE: Record<NativeMergeStatus, 'neutral' | 'info' | 'success' | 'warning'> = { same: 'neutral', mine: 'info', theirs: 'info', merged: 'success', locked: 'warning' };

export function NativeMergePanel({ base, draftFrom = base, mine, pictures, theirs, mineEdit, note, writable, renderBlock = defaultBlock, onSaved, onBusy, onCompareAgain, onCancel, saved }: NativeMergePanelProps) {
  const { run, busy, error } = useRunner();
  useEffect(() => {
    onBusy?.(busy);
    return () => onBusy?.(false);
  }, [busy, onBusy]);
  const [choices, setChoices] = useState<NativeMergeChoices>({});
  const [newer, setNewer] = useState<{ message: string; latest: VersionRead } | null>(null);
  // doc-h2 : refus d'une copie de travail changée hors de Project OS pendant l'enregistrement d'une fusion (sans numéro de version).
  const [copyRefusal, setCopyRefusal] = useState<string | null>(null);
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
  const words = wordsOf(saved, v);
  // doc-h2 : note saisie sur l'écran de fusion (aucun éditeur autour) ; une relecture des versions efface le refus affiché.
  const [savedNote, setSavedNote] = useState('');
  const latest: VersionRead = saved ? saved.latest : theirs;
  useEffect(() => setNewer(null), [latest.versionId]);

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
    if (!merge || missing.length > 0) return;
    setNewer(null);
    setCopyRefusal(null);
    const fullNote = `Fusion d’un brouillon (à partir de la version ${draftFrom.version}) et de la version ${v}${note.trim() ? ` — ${note.trim()}` : ''}`.slice(0, 2000);
    // doc-h2 : la note de provenance est écrite par le service (« Fusion dans Project OS des versions A et B… ») ; seule la note
    // saisie est envoyée.
    const done = await run(
      () => {
        // natif-vues (CH-389) : la demande est construite dans `run` ; un bloc refusé par la demande (passage verrouillé sans rang,
        // `draftEdit` ou `savedMergeEdit`) est dit à l'écran au lieu d'un rejet muet, et rien n'est écrit.
        const result = nativeMergeEdits(merge, choices, mineEdit);
        if ('missing' in result) throw new Error(`Reste ${result.missing.length} choix à faire : rien n’est choisi à votre place.`);
        const added = newPictures(result.edits, pictures ?? {});
        const sent = added.length ? { pictures: added } : {};
        const request = { documentId: theirs.documentId, baseVersion: latest.version, baseVersionId: latest.versionId, sourceVersion: v, sourceVersionId: theirs.versionId, blocks: result.edits };
        return call(
          'documents.saveNativeVersion',
          saved
            ? { ...request, merge: { other: saved.other.version, otherId: saved.other.versionId, common: base.version, commonId: base.versionId }, ...(savedNote.trim() ? { note: savedNote.trim() } : {}) }
            : { ...request, draftVersionId: draftFrom.versionId, ...sent, note: fullNote },
        );
      },
      (r) =>
        saved
          ? `Version ${r.currentVersion} enregistrée : fusion des versions ${Math.min(v, saved.other.version)} et ${Math.max(v, saved.other.version)} (les versions précédentes sont conservées)`
          : `Version ${r.currentVersion} enregistrée : fusion de votre brouillon et de la version ${v} (les versions précédentes sont conservées)`,
      (e: ApiError) => {
        if (saved) {
          const r = savedMergeRefusal(e);
          if (r?.latest) setNewer({ message: r.text, latest: r.latest });
          else if (r) setCopyRefusal(r.text);
          return;
        }
        const arrived = arrivedVersion(e);
        if (arrived) setNewer({ message: e.message, latest: arrived });
      },
    );
    if (done) onSaved(done);
  };

  const headingId = `native-merge-${theirs.documentId}`;
  const images = useMemo(() => ({ ...base.pictures, ...theirs.pictures, ...pictures }), [base, theirs, pictures]);
  return (
    <PagePictures pictures={images}>
      <section className="documents-block" aria-labelledby={headingId} data-testid="native-merge" data-merge-base={base.version} data-merge-theirs={v}>
        <h4 id={headingId}>
          {saved ? (
            <>
              Fusionner la version {Math.min(v, saved.other.version)} et la version {Math.max(v, saved.other.version)} (version commune {base.version})
            </>
          ) : (
            <>Comparer et fusionner — mon brouillon (à partir de la version {draftFrom.version}) et la version {v}</>
          )}
        </h4>
        {saved && (
          <p className="small muted">
            Les deux versions sont comparées à partir de la version {base.version}. La version {v} est gardée telle quelle là où elle seule a changé ; ce que seule la version {saved.other.version} a changé est repris ; ce que les deux ont changé est à trancher par vous. Les versions existantes ne sont jamais modifiées.
          </p>
        )}
        {computed.failure && <p className="banner banner-warning" role="alert">{computed.failure}</p>}
        {!theirs.editable && (
          <p className="banner banner-warning" role="alert">
            La version {v} ne peut pas être lue en blocs : {theirs.refusal} Aucune fusion n’est possible ;{' '}
            {saved ? 'fusionnez ces versions dans l’éditeur du poste.' : 'enregistrez votre brouillon comme version suivante ou ouvrez le document dans l’éditeur du poste.'}
          </p>
        )}
        <ErrorBanner error={newer || copyRefusal ? null : error} />
        {copyRefusal && (
          <p className="banner banner-warning" role="alert" data-native-merge-copy="true">
            {copyRefusal}
          </p>
        )}
        {newer && (
          <div className="banner banner-warning" role="alert" data-native-merge-newer={newer.latest.version}>
            <p>{newer.message}</p>
            {saved ? (
              <Button size="sm" disabled={busy} onClick={() => onCompareAgain(newer.latest)}>Relire les versions (vos choix sont gardés)</Button>
            ) : (
              <Button size="sm" disabled={busy} onClick={() => onCompareAgain(newer.latest)}>Comparer de nouveau avec la version {newer.latest.version}</Button>
            )}
          </div>
        )}
        {saved && latest.versionId !== theirs.versionId && latest.versionId !== saved.other.versionId && (
          <p className="banner banner-info small" role="note" data-native-merge-later={latest.version}>
            La version {latest.version} est plus récente que les deux versions fusionnées : elle n’est pas reprise dans cette fusion et reste une version à part. La fusion sera enregistrée comme version {latest.version + 1}.
          </p>
        )}
        {merge && theirs.editable && (
          <>
            <p className="small" role="status" data-testid="native-merge-summary">
              {counts.same} identique{counts.same > 1 ? 's' : ''} · {counts.mine} repris de {words.mine} · {counts.theirs} repris de la version {v} · {counts.merged} fusionné{counts.merged > 1 ? 's' : ''} · {counts.locked} verrouillé{counts.locked > 1 ? 's' : ''} gardé{counts.locked > 1 ? 's' : ''} tel{counts.locked > 1 ? 's' : ''} quel{counts.locked > 1 ? 's' : ''} · {counts.removed} retiré{counts.removed > 1 ? 's' : ''} ·{' '}
              <strong>{merge.conflicts.length} conflit{merge.conflicts.length > 1 ? 's' : ''} à trancher</strong>
            </p>
            <ol className="native-merge-list" style={{ listStyle: 'none', padding: 0 }}>
              {merge.pieces.map((p, i) => (
                <li key={i} className="native-merge-piece" data-merge-kind={p.kind} data-merge-status={'status' in p ? p.status : undefined} style={{ margin: '0 0 12px' }}>
                  <Piece p={p} words={words} base={base} theirs={theirs} blockOf={blockOf} renderBlock={renderBlock} choices={choices} choose={choose} />
                </li>
              ))}
            </ol>
            {saved && writable && (
              <label className="small" style={{ display: 'block', margin: '0 0 8px' }}>
                Note de version (facultative){' '}
                <input value={savedNote} onChange={(e) => setSavedNote(e.target.value)} maxLength={1800} data-testid="native-merge-note" />
              </label>
            )}
            <div className="documents-actions">
              {writable && (
                <Button variant="primary" disabled={busy || missing.length > 0} onClick={() => void save()} data-testid="native-merge-save">
                  Enregistrer la fusion comme version {latest.version + 1}
                </Button>
              )}
              {missing.length > 0 && <span className="small muted" data-testid="native-merge-missing">Reste {missing.length} choix à faire : rien n’est choisi à votre place.</span>}
            </div>
          </>
        )}
        <div className="documents-actions">
          <Button variant="ghost" disabled={busy} onClick={onCancel}>
            {saved ? 'Fermer la fusion' : 'Revenir à mon brouillon'}
          </Button>
        </div>
      </section>
    </PagePictures>
  );
}

function Piece({ p, words, base, theirs, blockOf, renderBlock, choices, choose }: { p: NativeMergePiece; words: Words; base: NativeDocument; theirs: NativeDocument; blockOf: (p: NativeMergeTaken) => NativeBlock; renderBlock: (b: NativeBlock) => ReactNode; choices: NativeMergeChoices; choose: (id: string, side: NativeMergeSide) => void }) {
  if (p.kind === 'theirs' || p.kind === 'mine') {
    return (
      <>
        <Badge tone={STATUS_TONE[p.status]}>{words.status(p.status)}</Badge>
        {renderBlock(blockOf(p))}
      </>
    );
  }
  if (p.kind === 'merged') {
    return (
      <>
        <Badge tone={STATUS_TONE.merged}>{words.status('merged')}</Badge>
        {renderBlock(p.block)}
      </>
    );
  }
  if (p.kind === 'removed') {
    return (
      <>
        <Badge tone="neutral">{words.removed(p.side)}</Badge>
        <div className="muted" style={{ textDecoration: 'line-through' }}>{renderBlock(base.blocks[p.base]!)}</div>
      </>
    );
  }
  if (p.kind === 'table') return <MergedTable p={p} words={words} theirs={theirs} choices={choices} choose={choose} />;
  return (
    <fieldset className="native-merge-conflict" data-merge-conflict={p.id} style={{ border: '1px solid var(--warning)', padding: 8 }}>
      <legend>
        <Badge tone="warning">Conflit</Badge> {words.reason(p.reason)} — à vous de choisir
      </legend>
      {p.options.map((o) => (
        <div key={o.side} style={{ margin: '0 0 8px' }}>
          <label>
            <input type="radio" name={`merge-${p.id}`} checked={choices[p.id] === o.side} onChange={() => choose(p.id, o.side)} /> {words.side(o.side)}
          </label>
          <div style={{ marginLeft: 24 }}>{o.pieces.length ? o.pieces.map((x, n) => <div key={n}>{renderBlock(blockOf(x))}</div>) : <span className="muted small">(supprimé)</span>}</div>
        </div>
      ))}
    </fieldset>
  );
}

function MergedTable({ p, words, theirs, choices, choose }: { p: Extract<NativeMergePiece, { kind: 'table' }>; words: Words; theirs: NativeDocument; choices: NativeMergeChoices; choose: (id: string, side: NativeMergeSide) => void }) {
  const width = p.columns.length;
  const row = (r: NativeMergeRow, n: number) => {
    if (r.kind === 'removed') {
      return (
        <tr key={n} className="muted" style={{ textDecoration: 'line-through' }} data-merge-row="removed">
          {r.cells.map((c, m) => <td key={m}>{c}</td>)}
          <td><Badge tone="neutral">{words.removed(r.side, true)}</Badge></td>
        </tr>
      );
    }
    if (r.kind === 'conflict') {
      return (
        <tr key={n} data-merge-conflict={r.id}>
          <td colSpan={width + 1}>
            <fieldset className="native-merge-conflict">
              <legend><Badge tone="warning">Conflit</Badge> {words.reason(r.reason)} — à vous de choisir</legend>
              {r.options.map((o) => (
                <label key={o.side} style={{ display: 'block' }}>
                  <input type="radio" name={`merge-${r.id}`} checked={choices[r.id] === o.side} onChange={() => choose(r.id, o.side)} /> {words.side(o.side)} :{' '}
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
                    <input type="radio" name={`merge-${c.id}`} checked={choices[c.id] === side} onChange={() => choose(c.id, side)} /> {words.side(side)} : {side === 'mine' ? c.mine : c.theirs}
                  </label>
                ))}
              </fieldset>
            </td>
          ) : (
            <td key={m} data-merge-cell={c.status}>{c.text}</td>
          ),
        )}
        <td>{r.status !== 'same' && <Badge tone={STATUS_TONE[r.status]}>{words.status(r.status)}</Badge>}</td>
      </tr>
    );
  };
  return (
    <>
      <Badge tone={STATUS_TONE.merged}>Tableau fusionné ligne par ligne</Badge>
      <div className="table-wrap" data-merge-table={p.theirs} aria-label={`Tableau ${p.theirs + 1} de la version ${theirs.version}, fusionné`}>
        <table aria-label={`Tableau ${p.theirs + 1} de la version ${theirs.version}, fusionné`} className="table">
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
