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
 * l'enregistrement porte la provenance (`merge`). `NativeVersionsCompare` compare en lecture seule deux versions quelconques.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { plural } from '../../components/text';
import type { DocumentDetail, NativeBlock, NativeDocument, NativeEditBlock } from '../../../core/contracts/api/documents';
import {
  compareNativeVersions,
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
  type NativeCompareRow,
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
  /**
   * Une version plus récente est arrivée pendant la fusion : la relire et comparer de nouveau (brouillon) ; deux versions
   * enregistrées : `latest` est la version arrivée, d'où partira l'enregistrement (la fusion elle-même ne change pas).
   */
  onCompareAgain: (latest: number) => void;
  onCancel: () => void;
  /**
   * doc-h2 : fusion de deux versions enregistrées (sans brouillon). `mine` est alors la version `other`, `base` leur version commune ;
   * `latest` : dernière version connue (l'enregistrement part d'elle, la version `theirs` restant la version de départ du fichier).
   */
  saved?: { other: number; latest: number };
}

/** Mots de l'écran : « mon brouillon » (Doc-H) ou « la version N » (doc-h2, deux versions enregistrées). */
function wordsOf(saved: NativeMergePanelProps['saved'], v: number) {
  const mine = saved ? `la version ${saved.other}` : 'mon brouillon';
  return {
    mine,
    status: (status: NativeMergeStatus): string =>
      ({ same: 'Identique', mine: `Repris de ${mine}`, theirs: `Repris de la version ${v}`, merged: 'Fusionné (lignes distinctes)', locked: 'Passage verrouillé gardé tel quel' })[status],
    side: (side: NativeMergeSide): string =>
      side === 'mine' ? `Garder ${mine}` : side === 'theirs' ? `Garder la version ${v}` : saved ? `Garder les deux (l’ajout de la version ${saved.other} puis celui de la version ${v})` : `Garder les deux (mon ajout puis celui de la version ${v})`,
    removed: (side: 'mine' | 'theirs' | 'both', feminine = false): string => {
      const e = feminine ? 'e' : '';
      return side === 'mine' ? `Retiré${e} dans ${mine}` : side === 'theirs' ? `Retiré${e} dans la version ${v}` : `Retiré${e} des deux côtés`;
    },
    /** Motif d'un conflit (texte du noyau, écrit pour un brouillon) dit avec les numéros des deux versions. */
    reason: (text: string): string => (saved ? text.replaceAll('mon brouillon', `la version ${saved.other}`).replaceAll('la version arrivée', `la version ${v}`) : text),
  };
}
type Words = ReturnType<typeof wordsOf>;

/**
 * doc-h2 : refus `CONFLICT` d'un enregistrement de fusion de deux versions enregistrées, dit sans parler de brouillon (le texte du
 * service est écrit pour l'éditeur). Version arrivée (`latestVersion`), copie de travail relevée comme version (`external`), ou copie
 * de travail changée hors de Project OS pendant l'enregistrement (sans numéro). Autre refus : `null` (montré tel quel).
 */
export function savedMergeRefusal(e: { code: string; details?: unknown }): { text: string; latest: number | null } | null {
  if (e.code !== 'CONFLICT') return null;
  const d = (e.details ?? {}) as { latestVersion?: unknown; external?: unknown };
  const after = 'Relisez les versions : la fusion sera enregistrée après elle, sans la reprendre (elle reste une version à part). Vos choix sont gardés.';
  if (typeof d.latestVersion === 'number') {
    return d.external === true
      ? { text: `La copie de travail de ce document avait été modifiée hors de Project OS (éditeur du poste) : elle vient d’être enregistrée comme version ${d.latestVersion}. Rien n’a été enregistré pour la fusion. ${after}`, latest: d.latestVersion }
      : { text: `La version ${d.latestVersion} est arrivée pendant la fusion : rien n’a été enregistré. ${after}`, latest: d.latestVersion };
  }
  return { text: 'La copie de travail de ce document vient d’être modifiée hors de Project OS (éditeur du poste) : rien n’a été enregistré. Vos choix de fusion sont gardés à l’écran : enregistrez de nouveau ; la modification faite hors de Project OS sera d’abord enregistrée comme version à part.', latest: null };
}

const STATUS_TONE: Record<NativeMergeStatus, 'neutral' | 'info' | 'success' | 'warning'> = { same: 'neutral', mine: 'info', theirs: 'info', merged: 'success', locked: 'warning' };

export function NativeMergePanel({ base, mine, theirs, mineEdit, note, writable, renderBlock, onSaved, onCompareAgain, onCancel, saved }: NativeMergePanelProps) {
  const { run, busy, error } = useRunner();
  const [choices, setChoices] = useState<NativeMergeChoices>({});
  const [newer, setNewer] = useState<{ message: string; latest: number } | null>(null);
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
  const latest = saved ? saved.latest : v;
  useEffect(() => setNewer(null), [latest]);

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
    setCopyRefusal(null);
    const fullNote = `Fusion d’un brouillon (à partir de la version ${base.version}) et de la version ${v}${note.trim() ? ` — ${note.trim()}` : ''}`.slice(0, 2000);
    // doc-h2 : la note de provenance est écrite par le service (« Fusion dans Project OS des versions A et B… ») ; seule la note
    // saisie est envoyée.
    const request = saved
      ? { documentId: theirs.documentId, baseVersion: saved.latest, sourceVersion: v, blocks: result.edits, merge: { other: saved.other, common: base.version }, ...(savedNote.trim() ? { note: savedNote.trim() } : {}) }
      : { documentId: theirs.documentId, baseVersion: v, blocks: result.edits, note: fullNote };
    const done = await run(
      () => call('documents.saveNativeVersion', request),
      (r) =>
        saved
          ? `Version ${r.currentVersion} enregistrée : fusion des versions ${Math.min(v, saved.other)} et ${Math.max(v, saved.other)} (les versions précédentes sont conservées)`
          : `Version ${r.currentVersion} enregistrée : fusion de votre brouillon et de la version ${v} (les versions précédentes sont conservées)`,
      (e: ApiError) => {
        if (saved) {
          const r = savedMergeRefusal(e);
          if (r?.latest != null) setNewer({ message: r.text, latest: r.latest });
          else if (r) setCopyRefusal(r.text);
          return;
        }
        const latest = (e.details as { latestVersion?: unknown } | undefined)?.latestVersion;
        if (e.code === 'CONFLICT' && typeof latest === 'number') setNewer({ message: e.message, latest });
      },
    );
    if (done) onSaved(done);
  };

  const headingId = `native-merge-${theirs.documentId}`;
  return (
    <section className="documents-block" aria-labelledby={headingId} data-testid="native-merge" data-merge-base={base.version} data-merge-theirs={v}>
      <h4 id={headingId}>
        {saved ? (
          <>
            Fusionner la version {Math.min(v, saved.other)} et la version {Math.max(v, saved.other)} (version commune {base.version})
          </>
        ) : (
          <>Comparer et fusionner — mon brouillon (à partir de la version {base.version}) et la version {v}</>
        )}
      </h4>
      {saved && (
        <p className="small muted">
          Les deux versions sont comparées à partir de la version {base.version}. La version {v} est gardée telle quelle là où elle seule a changé ; ce que seule la version {saved.other} a changé est repris ; ce que les deux ont changé est à trancher par vous. Les versions existantes ne sont jamais modifiées.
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
        <div className="banner banner-warning" role="alert" data-native-merge-newer={newer.latest}>
          <p>{newer.message}</p>
          {saved ? (
            <Button size="sm" disabled={busy} onClick={() => onCompareAgain(newer.latest)}>Relire les versions (vos choix sont gardés)</Button>
          ) : (
            <Button size="sm" disabled={busy} onClick={() => onCompareAgain(newer.latest)}>Comparer de nouveau avec la version {newer.latest}</Button>
          )}
        </div>
      )}
      {saved && latest > Math.max(v, saved.other) && (
        <p className="banner banner-info small" role="note" data-native-merge-later={latest}>
          La version {latest} est plus récente que les deux versions fusionnées : elle n’est pas reprise dans cette fusion et reste une version à part. La fusion sera enregistrée comme version {latest + 1}.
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
                Enregistrer la fusion comme version {latest + 1}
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
    <fieldset className="native-merge-conflict" data-merge-conflict={p.id} style={{ border: '1px solid var(--color-warning, #b45309)', padding: 8 }}>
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

/* ------------------------------------------------------------------ doc-h2 : comparer deux versions quelconques */

const COMPARE_LABEL = { same: 'Identique', changed: 'Modifié', added: 'Ajouté', removed: 'Retiré' } as const;

/** Valeur absente : marqueur encore en place, montré « (à compléter) » (même règle que la lecture de l'éditeur, `NativeEditor.tsx`). */
const isMarker = (b: { text: string; links: readonly { text: string; missing: boolean }[] }) => b.links.length === 1 && b.links[0]!.missing && b.links[0]!.text === b.text;

/** Lecture d'un bloc (comparaison de deux versions de la page du document) : texte, mise en forme, tableau, passage verrouillé. */
export function NativeBlockView({ block: b }: { block: NativeBlock }) {
  // Titre et intertitre en gras, sans balise de titre : le plan des titres de la page reste celui de la page.
  if (b.kind === 'title' || b.kind === 'heading') return <p className={b.kind === 'title' ? 'native-block-title' : 'native-block-heading'}><strong>{b.text}</strong></p>;
  if (b.kind === 'field') return <p><strong>{b.label} :</strong> {isMarker(b) ? <span className="muted">(à compléter)</span> : b.text}</p>;
  if (b.kind === 'text') return <p style={{ whiteSpace: 'pre-wrap' }}>{b.spans.length ? b.spans.map((s, n) => (s.kind === 'strong' ? <strong key={n}>{s.text}</strong> : s.kind === 'em' ? <em key={n}>{s.text}</em> : s.kind === 'u' ? <u key={n}>{s.text}</u> : <span key={n}>{s.text}</span>)) : <span className="muted">(paragraphe vide)</span>}</p>;
  if (b.kind === 'table') {
    return (
      <div className="table-wrap">
        <table className="table">
          <thead><tr>{b.columns.map((c, n) => <th key={n} scope="col">{c}</th>)}</tr></thead>
          <tbody>{b.rows.map((r, n) => <tr key={n}>{r.cells.map((c, m) => <td key={m}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  if (b.kind !== 'locked') return null;
  return (
    <p className="muted small" data-locked="true">
      <Badge tone="warning">Passage verrouillé</Badge> {b.reason} : {b.preview}
    </p>
  );
}

/**
 * doc-h2 : comparaison **en lecture seule** de deux versions quelconques d'un livrable (règle `compareNativeVersions`, la même que
 * « Comparer avec la version N-1 » de l'éditeur) : la plus ancienne est l'« avant ». Seuls les blocs qui diffèrent sont montrés ; un
 * tableau modifié l'est ligne par ligne. Rien n'est fusionné ni écrit.
 */
export function NativeVersionsCompare({ before, after, onClose }: { before: NativeDocument; after: NativeDocument; onClose: () => void }) {
  const unreadable = [before, after].find((d) => !d.editable);
  const cmp = useMemo(() => (unreadable ? null : compareNativeVersions(before.blocks, after.blocks)), [before, after, unreadable]);
  const headingId = `native-versions-compare-${after.documentId}`;
  return (
    <section className="documents-block" aria-labelledby={headingId} data-testid="native-versions-compare" data-compare-before={before.version} data-compare-after={after.version}>
      <h4 id={headingId}>Comparer la version {before.version} et la version {after.version} (lecture seule)</h4>
      {unreadable && (
        <p className="banner banner-warning" role="alert" data-native-compare-refusal="true">
          La version {unreadable.version} ne peut pas être lue en blocs : {unreadable.refusal} Comparez les deux versions dans l’éditeur du poste.
        </p>
      )}
      {cmp && (
        <>
          <p className="small" role="status" data-testid="native-versions-compare-summary">
            {plural(cmp.counts.changed, 'modifié', 'modifiés')} · {plural(cmp.counts.added, 'ajouté', 'ajoutés')} · {plural(cmp.counts.removed, 'retiré', 'retirés')} · {plural(cmp.counts.same, 'identique', 'identiques')} (non montrés)
          </p>
          {cmp.counts.same === cmp.pieces.length && <p className="muted small">Aucune différence entre les deux versions.</p>}
          <ol style={{ listStyle: 'none', padding: 0 }}>
            {cmp.pieces.map((p, i) =>
              p.status === 'same' ? null : (
                <li key={i} data-compare-status={p.status} style={{ margin: '0 0 12px' }}>
                  <strong>{COMPARE_LABEL[p.status]}</strong>
                  <span className="muted small"> {p.status === 'removed' ? `dans la version ${after.version} (était dans la version ${before.version})` : `dans la version ${after.version}`}</span>
                  {p.status === 'changed' && p.rows ? (
                    <VersionsCompareRows columns={(after.blocks[p.after] as Extract<NativeBlock, { kind: 'table' }>).columns} rows={p.rows} beforeVersion={before.version} afterVersion={after.version} />
                  ) : p.status === 'changed' ? (
                    <div className="native-compare-sides">
                      <div data-compare-side="before"><span className="small muted">Version {before.version} (avant)</span><NativeBlockView block={before.blocks[p.before]!} /></div>
                      <div data-compare-side="after"><span className="small muted">Version {after.version} (après)</span><NativeBlockView block={after.blocks[p.after]!} /></div>
                    </div>
                  ) : (
                    <NativeBlockView block={p.status === 'added' ? after.blocks[p.after]! : before.blocks[p.before]!} />
                  )}
                </li>
              ),
            )}
          </ol>
        </>
      )}
      <div className="documents-actions">
        <Button size="sm" variant="ghost" onClick={onClose}>Fermer la comparaison</Button>
      </div>
    </section>
  );
}

function VersionsCompareRows({ columns, rows, beforeVersion, afterVersion }: { columns: readonly string[]; rows: readonly NativeCompareRow[]; beforeVersion: number; afterVersion: number }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">État</th>
            {columns.map((c, n) => <th key={n} scope="col">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={n} data-compare-row={r.status}>
              <td>{COMPARE_LABEL[r.status]}</td>
              {(r.after ?? r.before ?? []).map((_, m) => {
                const was = r.before?.[m];
                const now = r.after?.[m];
                if (r.status !== 'changed' || was === now) return <td key={m}>{now ?? was}</td>;
                return (
                  <td key={m}>
                    <del title={`Version ${beforeVersion}`}>{was}</del> <ins title={`Version ${afterVersion}`}>{now}</ins>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
