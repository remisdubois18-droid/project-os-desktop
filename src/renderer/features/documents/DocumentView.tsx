/** Document sélectionné : statut, ouverture, versions, compte rendu de génération, divergences. */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { ApartVersionView, Divergence, DocumentDetail, DocumentVersion, NativeDocument, NativeEditBlock } from '../../../core/contracts/api/documents';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { canOpenDirectly } from '../../../core/documents/program-files';
import { activeContentWarning, NOT_OPENABLE_SHOWN } from './open-warning';
import { plural } from '../../components/text';
import { afterLeaveGuards } from '../../components/leave-guard';
import { useQuery } from '../../api/hooks';
import { typingRecord } from '../../components/typing-record';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { concernsDocuments, DIVERGENCE_LABELS, versionOrigin, whileBusy } from './common';
import { VersionGestures } from './VersionGestures';
import { FolderChoice } from './DocumentsTree';
import { DocumentCites } from './DocumentCites';
import { RelatedDocuments } from './RelatedDocuments';
import { GenerateDialog } from './GenerateDialog';
import { DocumentViewerPanel } from './DocumentViewerPanel';
// SCHEMAS (ajout) : un schéma s'ouvre dans l'onglet « Schémas », pas dans un programme du poste.
import { isDiagramFileName } from '../../../core/diagrams';
import { requestOpenDiagram } from '../../components/diagram/open-request';
// D-288 (Doc-A, ajout) : point d'entrée de l'éditeur natif d'un document Word (le reste est dans NativeEditor.tsx).
import { NativeEditor } from './NativeEditor';
import { WaitingDrafts, type DraftCopy } from '../../components/draft-copy';
import { generationBehind } from '../../../core/documents/lineage';
import { draftAgainst, draftEdit, initialDraft } from '../../../core/documents/native-draft';
// D-288 (doc-h2, ajout) : comparer deux versions quelconques, fusionner deux versions enregistrées (règle du noyau, même écran de fusion).
import { mergeSavedVersions, type NativeMergeMine } from '../../../core/documents/native-merge';
import { NativeBlockView, NativeMergePanel, NativeVersionsCompare, type VersionRead } from './NativeMergePanel';
// D-288 (Doc-I, relance 1, R5) : commentaires et révisions de la version montrée, lus à l'ouverture de la section (.docx seulement).
import { NativeReviewSection } from './NativeReviewNotes';
/** D-288 (Doc-A, Doc-G) : fichiers lus et modifiés dans Project OS (document Word, présentation, classeur). */
const NATIVE_EDITABLE = /\.(docx|pptx|xlsx)$/i;
import { redactionName } from '../../../core/documents/missing-marker';
import { isRedactionMissing } from '../../../core/documents/sources';
import { MOTS } from './mots-modeles';
// D-288 (Doc-C, ajout) : fil de commentaires de la fiche, affiché sur la page du document (même stockage).
import { useOpenedDocuments } from './opened-documents';
import { openedNotice } from './opened-texts';
import { useOpenSheet } from '../../components/open-sheets';
import { CardComments, versionTopic } from '../projects/CardComments';
import { Sign } from '../../components/icons';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { ConversionWait } from '../../components/viewer/ConversionWait';
import { useRunner } from '../../components/use-runner';
import { formatSize } from '../../../core/domain/text';
import { projectWritable, teamRightNote } from '../../../core/domain/project-writable';
import { AWAITED_LABELS, awaitedSentence } from '../../../core/domain/team-files';

function ImportVersionDialog({ doc, onClose }: { doc: DocumentDetail; onClose: () => void }) {
  const [path, setPath] = useState('');
  const [note, setNote] = useState('');
  const { run, error, busy } = useRunner();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('documents.importVersion', { documentId: doc.item.id, sourcePath: path, note: note || undefined }), (d) => `Version ${d.currentVersion} importée`)) onClose();
  };
  return (
    <Modal
      title="Importer une nouvelle version"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="documents-import-version" disabled={busy || !path}>
            Importer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="documents-import-version" onSubmit={submit}>
        <FormField label="Fichier" htmlFor="documents-version-path" required hint="Le fichier est copié dans l’Espace de travail ; les versions existantes sont conservées.">
          <div className="input-row">
            <input id="documents-version-path" value={path} onChange={(e) => setPath(e.target.value)} />
            <Button
              onClick={async () => {
                const chosen = await run(() => call('shell.chooseFile', { title: 'Nouvelle version du document' }));
                if (chosen) setPath(chosen);
              }}
            >
              Parcourir…
            </Button>
          </div>
        </FormField>
        <FormField label="Note de version" htmlFor="documents-version-note">
          <input id="documents-version-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
        </FormField>
      </form>
    </Modal>
  );
}

function Value({ text }: { text: string | null }) {
  return text === null ? <span className="muted">(absente)</span> : <span className="documents-value">{text}</span>;
}

function DivergencesPanel({ doc, version, ctx }: { doc: DocumentDetail; version: DocumentVersion; ctx: ProjectContext }) {
  const report = useQuery(() => call('documents.divergences', { documentId: doc.item.id, versionId: version.id }), [doc.item.id, version.id], concernsDocuments(ctx.project.id));
  const { run, error, busy } = useRunner();
  const [confirm, setConfirm] = useState<Divergence | null>(null);
  const r = report.data;
  return (
    <section className="documents-block" aria-labelledby="documents-divergences-title">
      <h3 id="documents-divergences-title">Écarts avec les données de référence (version {version.version})</h3>
      <ErrorBanner error={report.error ?? error} />
      {!r && <Spinner />}
      {r?.unavailable && (
        <p className="muted" role="status">
          {r.unavailable}
        </p>
      )}
      {r && !r.unavailable && r.divergences.length === 0 && (
        <p className="documents-ok" role="status">
          <Sign kind="yes" /> Aucun écart : le document correspond aux données de référence (comparaison avec la génération v{r.baseVersion}).
        </p>
      )}
      {r && r.divergences.length > 0 && (
        <>
          <p className="small">
            {plural(r.divergences.length, 'écart détecté', 'écarts détectés')} par rapport à la génération v{r.baseVersion}. Aucune correction n’est faite
            automatiquement : reportez une valeur du document dans la donnée de référence, ou régénérez le document pour reprendre les
            données.
          </p>
          <div className="table-wrap">
            <table aria-label="Écarts avec les données de référence" className="table documents-divergences">
              <thead>
                <tr>
                  <th scope="col">Champ</th>
                  <th scope="col">Nature de l’écart</th>
                  <th scope="col">Dans le document</th>
                  <th scope="col">Donnée de référence</th>
                  <th scope="col">À la génération</th>
                  <th scope="col">Provenance</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.divergences.map((d) => (
                  <tr key={d.key} data-divergence={d.key}>
                    <td>{d.label}</td>
                    <td>
                      <Badge tone={d.kind === 'document_changed' ? 'warning' : d.kind === 'data_changed' ? 'info' : 'neutral'}>{DIVERGENCE_LABELS[d.kind]}</Badge>
                    </td>
                    <td>
                      <Value text={d.documentValue} />
                    </td>
                    <td>
                      <Value text={d.referenceValue} />
                    </td>
                    <td>
                      <Value text={d.generatedValue} />
                    </td>
                    <td className="small">{d.provenance}</td>
                    <td className="documents-divergence-actions">
                      {d.applicable ? (
                        <Button size="sm" disabled={busy} onClick={() => setConfirm(d)} aria-label={`Reporter dans la donnée : ${d.label}`}>
                          Reporter dans la donnée
                        </Button>
                      ) : (
                        <span className="muted small">{d.notApplicableReason}</span>
                      )}
                      {d.itemId && d.itemId !== doc.item.id && (
                        <Button size="sm" variant="ghost" onClick={() => ctx.openItem(d.itemId!)} aria-label={`Ouvrir la fiche liée à ${d.label}`}>
                          Ouvrir la fiche
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {confirm && (
        <Modal
          title="Reporter la valeur du document"
          onClose={() => setConfirm(null)}
          footer={
            <>
              <Button onClick={() => setConfirm(null)}>Annuler</Button>
              <Button
                variant="primary"
                disabled={busy}
                onClick={async () => {
                  const done = await run(() => call('documents.applyDivergence', { documentId: doc.item.id, versionId: version.id, key: confirm.key }), 'Donnée de référence mise à jour');
                  setConfirm(null);
                  if (done) report.reload();
                }}
              >
                Confirmer le report
              </Button>
            </>
          }
        >
          <p>
            <strong>{confirm.provenance}</strong>
          </p>
          <p>
            Valeur actuelle : <Value text={confirm.referenceValue} />
            <br />
            Nouvelle valeur (lue dans le document) : <Value text={confirm.documentValue} />
          </p>
          <p className="muted small">La modification passe par les contrôles de la méthode et est tracée dans l’historique.</p>
        </Modal>
      )}
    </section>
  );
}

/** Message de la copie de travail modifiée : d'où elle part quand une version est arrivée d'un autre poste depuis. */
export function workingCopyNotice(d: Pick<DocumentDetail, 'workingCopyBase' | 'currentVersion'>): string {
  return d.workingCopyBase
    ? `Votre copie part de la version ${d.workingCopyBase.version} ; la version ${d.workingCopyBase.latestVersion} est arrivée.`
    : `Le fichier a été modifié hors de l’application depuis la version ${d.currentVersion}.`;
}

/** Versions faites en même temps que la version en cours (D-538) : ce qui s'est passé, sans juger laquelle est la bonne. */
export function apartNotice(d: Pick<DocumentDetail, 'apart' | 'currentVersion'>): string | null {
  const [first, ...others] = d.apart ?? [];
  if (!first) return null;
  if (others.length === 0) return `La version ${first.version}, de ${first.createdBy}, a été faite en même temps que la version ${d.currentVersion}. La version en cours ne la reprend pas.`;
  const each = d.apart!.map((a) => `version ${a.version} (${a.createdBy})`).join(', ');
  return `Des versions ont été faites en même temps que la version ${d.currentVersion} : ${each}. La version en cours ne les reprend pas.`;
}

/** Garder la version en cours dit avoir vu les autres : impossible tant qu'un de ces fichiers est en chemin. `null` : possible. */
export function keepWaits(d: Pick<DocumentDetail, 'apart' | 'versions'>): string | null {
  const asked = new Set([d.versions.at(-1)?.id, ...(d.apart ?? []).map((a) => a.versionId)]);
  const toCome = d.versions.find((v) => asked.has(v.id) && v.awaited === 'coming');
  return toCome ? `Le fichier de la version ${toCome.version} est en chemin : vous pourrez choisir quand il sera arrivé sur cet ordinateur.` : null;
}

/** Version d'un document Word lisible dans Project OS (candidate à la comparaison et à la fusion, doc-h2). */
const isNativeWord = (v: DocumentVersion) => v.intact && /\.docx$/i.test(v.fileName);

/**
 * D-288, tranche doc-h2 (S15-b, reste) : sur la page d'un livrable, choisir **deux versions quelconques** (pas seulement une version
 * et la précédente) pour voir leurs différences, ou les **fusionner** en une nouvelle version à partir d'une version commune choisie
 * (par défaut celle qui précède la plus ancienne des deux). Les versions sont relues en blocs (`documents.readNative`) ; règle :
 * `mergeSavedVersions` du noyau ; écran de fusion : `NativeMergePanel` (mêmes choix que la fusion d'un brouillon) ; enregistrement
 * par `documents.saveNativeVersion` avec la provenance (`merge`).
 */
function VersionsCompareMerge({ d, writable, onSaved, start }: { d: DocumentDetail; writable: boolean; onSaved: (versionId: string | undefined) => void; /** Version à part à fusionner avec la version en cours. */ start: ApartVersionView | null }) {
  const candidates = d.versions.filter(isNativeWord);
  const [firstId, setFirstId] = useState<string>(start?.versionId ?? candidates.at(-2)?.id ?? '');
  const [secondId, setSecondId] = useState<string>(candidates.at(-1)?.id ?? '');
  const [commonChoice, setCommonChoice] = useState<string | null>(null);
  const place = useRef<HTMLElement>(null);
  useEffect(() => {
    if (start === null) return;
    place.current?.scrollIntoView({ block: 'start' });
    place.current?.focus();
  }, [start]);
  const [shown, setShown] = useState<{ kind: 'compare'; before: NativeDocument; after: NativeDocument } | { kind: 'merge'; common: NativeDocument; first: NativeDocument; second: NativeDocument; latest: VersionRead } | null>(null);
  const { run, error, busy } = useRunner();
  const canSave = writable;
  const first = candidates.find((v) => v.id === firstId);
  const second = candidates.find((v) => v.id === secondId);
  const older = first && second ? Math.min(first.version, second.version) : 0;
  // Version commune : une version plus ancienne que les deux, lisible en blocs ; par défaut celle dont une version à part est partie, sinon
  // celle qui précède la plus ancienne.
  const commons = candidates.filter((v) => v.version < older);
  const known = d.apart?.find((a) => a.versionId === firstId || a.versionId === secondId)?.commonId;
  const common = commons.find((v) => v.id === (commonChoice ?? known)) ?? commons.at(-1);
  /** Une version lue avant l'arrivée d'une autre garde ses blocs ; elle se nomme par son numéro d'aujourd'hui, celui de la liste. */
  const named = <T extends VersionRead>(read: T): T => ({ ...read, version: d.versions.find((v) => v.id === read.versionId)?.version ?? read.version });
  // Dernière version vue à l'ouverture de la fusion : épinglée (une version arrivée entre-temps fait refuser l'enregistrement, jamais
  // reprise en silence), mise à jour seulement par « Relire les versions ».
  const latest = d.versions.at(-1);
  const read = (v: DocumentVersion) => call('documents.readNative', { documentId: d.item.id, versionId: v.id });

  const plan = useMemo(() => {
    if (shown?.kind !== 'merge') return null;
    // Une version illisible en blocs (autre format, trop grosse) : motif dit, aucune fusion calculée sur des blocs absents.
    const unreadable = [shown.common, shown.first, shown.second].find((x) => !x.editable);
    if (unreadable) return { refusal: `La version ${unreadable.version} ne peut pas être lue en blocs : ${unreadable.refusal ?? 'format non pris en charge.'} Aucune fusion n’est possible ici ; fusionnez ces versions dans l’éditeur du poste.` };
    const r = mergeSavedVersions(shown.common, shown.first, shown.second);
    if ('refusal' in r) return r;
    const kept = r.kept === 'first' ? shown.first : shown.second;
    const other = r.kept === 'first' ? shown.second : shown.first;
    return { ...r, kept, other, mineEdit: savedMergeEdit(other, r.mine) };
  }, [shown]);

  if (candidates.length < 2) return null;
  const same = !first || !second || first.id === second.id;
  const option = (v: DocumentVersion) => (
    <option key={v.id} value={v.id}>
      Version {v.version} — {formatDateTime(v.createdAt)} · {v.createdBy}
    </option>
  );
  return (
    <section ref={place} tabIndex={-1} className="documents-block" aria-labelledby="documents-two-versions" data-testid="documents-two-versions">
      <h3 id="documents-two-versions">Comparer ou fusionner deux versions</h3>
      <p className="small muted">Choisissez deux versions du document Word, consécutives ou non. La comparaison ne change rien ; la fusion crée une nouvelle version, les versions existantes restent telles quelles.</p>
      <div className="documents-two">
        <label>
          Première version{' '}
          <select value={firstId} onChange={(e) => { setFirstId(e.target.value); setShown(null); }} data-testid="two-versions-first" disabled={busy}>
            {candidates.map(option)}
          </select>
        </label>
        <label>
          Seconde version{' '}
          <select value={secondId} onChange={(e) => { setSecondId(e.target.value); setShown(null); }} data-testid="two-versions-second" disabled={busy}>
            {candidates.map(option)}
          </select>
        </label>
        <Button
          disabled={busy || same}
          data-testid="two-versions-compare"
          onClick={async () => {
            const [a, b] = [first!, second!].sort((x, y) => x.version - y.version);
            const docs = await run(() => Promise.all([read(a!), read(b!)]));
            if (docs) setShown({ kind: 'compare', before: docs[0], after: docs[1] });
          }}
        >
          Comparer
        </Button>
      </div>
      {same && <p className="small muted" role="note">Choisissez deux versions différentes.</p>}
      {canSave && !same && (
        <div className="documents-two">
          <label>
            Version commune{' '}
            <select value={common?.version ?? ''} onChange={(e) => { setCommonChoice(commons.find((v) => v.version === Number(e.target.value))?.id ?? null); setShown(null); }} data-testid="two-versions-common" disabled={busy || commons.length === 0}>
              {commons.map((v) => (
                <option key={v.id} value={v.version}>
                  Version {v.version}
                </option>
              ))}
            </select>
          </label>
          <Button
            disabled={busy || !common || !latest}
            data-testid="two-versions-merge"
            onClick={async () => {
              const docs = await run(() => Promise.all([read(common!), read(first!), read(second!)]));
              if (docs) setShown({ kind: 'merge', common: docs[0], first: docs[1], second: docs[2], latest: { version: latest!.version, versionId: latest!.id } });
            }}
          >
            Fusionner ces deux versions…
          </Button>
          {commons.length === 0 && <span className="small muted">Aucune version plus ancienne que les deux : rien à fusionner depuis une version commune (comparez-les).</span>}
        </div>
      )}
      <ErrorBanner error={error} />
      {shown?.kind === 'compare' && <NativeVersionsCompare before={shown.before} after={shown.after} onClose={() => setShown(null)} />}
      {plan && 'refusal' in plan && (
        <p className="banner banner-warning" role="alert" data-testid="two-versions-refusal">
          {plan.refusal}
        </p>
      )}
      {plan && !('refusal' in plan) && shown?.kind === 'merge' && (
        <NativeMergePanel
          key={`${shown.common.versionId}:${plan.kept.versionId}:${plan.other.versionId}`}
          base={named(shown.common)}
          mine={plan.mine}
          pictures={plan.other.pictures}
          theirs={named(plan.kept)}
          mineEdit={plan.mineEdit}
          note=""
          writable={canSave}
          renderBlock={(b) => <NativeBlockView block={b} />}
          saved={{ other: named(plan.other), latest: named(shown.latest) }}
          onSaved={(saved) => {
            setShown(null);
            onSaved(saved.versions.at(-1)?.id);
          }}
          onCompareAgain={(arrived) => {
            setShown((x) => (x?.kind === 'merge' ? { ...x, latest: arrived } : x));
            onSaved(undefined);
          }}
          onCancel={() => setShown(null)}
        />
      )}
    </section>
  );
}

/**
 * Demande d'un bloc de la version reprise (doc-h2), par le même passage que la fusion d'un brouillon (`initialDraft` puis `draftEdit`
 * de l'éditeur : marques d'un paragraphe mis en forme comprises) : chaque bloc à son rang dans la version commune, chaque ligne de
 * tableau à son rang dans le tableau commun (lien des valeurs reliées gardé quand la version gardée a ce bloc inchangé). Un passage
 * verrouillé n'est jamais réécrit depuis la version reprise (`mergeSavedVersions` garde la version qui en touche un) : erreur.
 */
export function savedMergeEdit(doc: NativeDocument, mine: readonly NativeMergeMine[]): (i: number, at: number | null) => NativeEditBlock {
  const drafts = draftAgainst(initialDraft(doc), mine);
  return (i, at) => {
    const d = drafts[i]!;
    if (d.block.kind === 'locked') throw new Error(`Passage verrouillé de la version ${doc.version} : jamais recopié d’un fichier à l’autre.`);
    return draftEdit(d, at);
  };
}

/**
 * `openNative` (Doc-B3, facultative) : l'éditeur natif de la page est ouvert d'office au montage (livrable tout juste généré
 * par « Créer ce livrable »), avec la même garde que « Modifier dans Project OS » ; toujours le seul `NativeEditor`.
 */
export function DocumentView({ documentId, ctx, openNative, startInEdit, initialVersionId, onOpenDocument }: { documentId: string; ctx: ProjectContext; /** Ouvre un document lié ; absent : sa fiche. */ onOpenDocument?: (documentId: string) => void; openNative?: boolean; /** D-590 : page tout juste créée, ouverte en écriture. */ startInEdit?: boolean; initialVersionId?: string | undefined }) {
  const detail = useQuery(() => call('documents.get', { documentId }), [documentId], concernsDocuments(ctx.project.id));
  // `initialVersionId` (mandat D-288, X-S, passage PI-3) : version trouvée par la recherche globale, choisie et ouverte dans la
  // visionneuse à l'arrivée ; une version qui n'existe plus retombe sur la dernière (rien n'est restauré).
  const [selectedVersion, setSelectedVersion] = useState<string | null>(initialVersionId ?? null);
  const [regenerate, setRegenerate] = useState(false);
  const [importing, setImporting] = useState(false);
  const [viewing, setViewing] = useState<{ documentId: string; versionId: string } | null>(initialVersionId ? { documentId, versionId: initialVersionId } : null);
  const [native, setNative] = useState<{ documentId: string; versionId?: string; auto?: true; write?: true; resume?: DraftCopy; /** Une ouverture de plus : l'éditeur repart de la version demandée, même s'il la montrait au départ. */ turn?: number } | null>(openNative ? { documentId, auto: true } : null);
  /** Commentaire à montrer à son endroit (D-727), dans la version ouverte. */
  const [shownComment, setShownComment] = useState<{ commentId: string; turn: number } | null>(null);
  const leaveViewer = useRef<(() => Promise<boolean>) | null>(null);
  /** Change ou ferme la visionneuse ; un commentaire commencé sur la page se garde ou s'abandonne d'abord. */
  const showVersion = (versionId: string | null, commentId?: string) => {
    const go = () => {
      setViewing(versionId === null ? null : { documentId, versionId });
      setShownComment((c) => (commentId ? { commentId, turn: (c?.turn ?? 0) + 1 } : null));
    };
    if (versionId !== null && viewing?.versionId === versionId) return go();
    void (leaveViewer.current?.() ?? Promise.resolve(true)).then((ok) => {
      if (ok) go();
    });
  };
  /** Un texte en cours dans l'éditeur se garde ou s'abandonne d'abord, par la question commune. */
  const openEditor = (what: { versionId?: string; write?: true }) => afterLeaveGuards(() => setNative((n) => ({ documentId, ...what, turn: (n?.turn ?? 0) + 1 })));
  const [merging, setMerging] = useState<ApartVersionView | null>(null);
  const [writing, setWriting] = useState(false);
  useOpenSheet(ctx.project.id, documentId, native !== null && writing);
  const opened = useOpenedDocuments(ctx.project).get(documentId);
  /** L'ouverture d'office se juge une fois, à la première lecture : une version qui arrive ensuite ne ferme jamais ce qui s'écrit. */
  const openedAtFirst = useRef<boolean | null>(null);
  const runner = useRunner();
  const { run, error, busy } = runner;
  const [converting, setConverting] = useState<string | null>(null);

  const d = detail.data;
  const editing = (native?.documentId === documentId || viewing?.documentId === documentId) && d?.item.id === documentId;
  // Une relecture en échec ne ferme pas non plus un éditeur ni une visionneuse ouverts, où un texte peut être commencé : elle se dit au-dessus.
  if (detail.error && !editing) return <ErrorBanner error={detail.error} />;
  if (!d) return <Spinner />;
  const wf = findWorkflow(ctx.method.definition, d.item.typeKey);
  const writable = projectWritable(ctx.project, 'documents') && !d.archived && !d.item.deletedAt;
  const archiveNote = teamRightNote(ctx.project, 'documents', 'delete');
  const latest = d.versions.at(-1);
  const version = d.versions.find((v) => v.id === selectedVersion) ?? latest;
  const lastGenerated = version && generationBehind(d.versions, version, (v) => v.report != null, (v) => v.resumedFrom);
  // Garde de l'éditeur natif : celle du bouton, et celle de l'ouverture d'office (Doc-B3).
  // D-288 (Doc-G) : aussi une présentation (.pptx) ou un classeur (.xlsx) reçus, modifiés par réécriture ciblée.
  // L'ouverture d'office (Doc-B3, livrable tout juste généré) reste réservée au document Word (relecture de Doc-G).
  const nativeAllowed = !!latest?.intact && NATIVE_EDITABLE.test(latest.fileName);
  // Un schéma se lit, se modifie et s'exporte dans « Schémas » : ni visionneuse, ni texte, ni PDF ici.
  const isDiagram = !!latest && isDiagramFileName(latest.fileName);
  openedAtFirst.current ??= nativeAllowed && /\.docx$/i.test(latest!.fileName);
  // Un seul bouton principal à l'écran : ouvert dans Project OS, le document porte le sien dans la barre du lecteur.
  const nativeShown = native?.documentId === documentId && (!native.auto || openedAtFirst.current) ? native : null;
  // D-538 : sans le fichier de la dernière version, seule une copie de travail modifiée ici s'ouvre encore.
  const openRefusal = latest?.awaited && d.workingCopy !== 'modified' && d.workingCopy !== 'damaged' ? awaitedSentence(`Le fichier de la version ${latest.version}`, latest.awaited) : null;
  const keepRefusal = keepWaits(d);
  // Colonne « Absentes » : seulement quand une version a été générée depuis un modèle.
  const withMissing = d.versions.some((v) => v.report);

  const open = async (versionId?: string) => {
    const target = await run(() => call('documents.pathToOpen', { documentId, ...(versionId ? { versionId } : {}) }));
    if (!target) return;
    // SEC-N18 (D-377) : un type hors de la liste autorisée n'est jamais confié au système ; il est montré dans son dossier.
    if (!canOpenDirectly(target.path)) {
      await run(() => call('shell.showItemInFolder', { path: target.path }), NOT_OPENABLE_SHOWN);
      return;
    }
    // SEC-N17 (D-377) : macros, liaisons ou ressources chargées à l'ouverture : avis avant de confier le fichier au système.
    if (target.activeContent.length > 0 && !(await askConfirm(activeContentWarning(target.activeContent, target.protectedView)))) return;
    await run(() => call('shell.openPath', { path: target.path }), target.readOnly ? 'Version ouverte en consultation (lecture seule)' : 'Document ouvert dans l’éditeur du poste');
  };

  /** Reprend une version comme version en cours (D-881) : une version nouvelle, les autres restent. Un texte ouvert ici se garde ou s'abandonne d'abord. */
  const resumeVersion = (v: DocumentVersion) =>
    afterLeaveGuards(async () => {
      const saved = await run(() => call('documents.resumeVersion', { documentId, versionId: v.id, currentId: latest!.id }), (done) => `Version ${v.version} reprise : c’est maintenant la version ${done.currentVersion}`);
      if (!saved) return;
      setSelectedVersion(null);
      setNative(null);
    }, false);

  /** Remet le fichier abîmé (D-880). Un texte ouvert ici reste ouvert : son enregistrement proposera de le reprendre sur la version remise. */
  const restoreFile = (v: DocumentVersion) => run(() => call('documents.resumeVersion', { documentId, versionId: v.id, currentId: v.id }), (done) => `Fichier rétabli : c’est maintenant la version ${done.currentVersion}`);

  const findFile = () =>
    run(
      async () => {
        const filePath = await call('shell.chooseFile', { title: 'Où est le fichier de ce document ?' });
        return filePath === null ? null : call('projectfolder.findFile', { fileId: documentId, filePath });
      },
      (found) => (found === null ? '' : `Fichier retrouvé : ${found.fileName}`),
    );

  const wait = whileBusy(busy);
  const gestures: MenuEntry[] = writable
    ? [
        ...(d.templateId ? [{ key: 'regenerate', label: 'Régénérer depuis le modèle', onSelect: () => setRegenerate(true), ...wait }] : []),
        { key: 'import', label: 'Importer une version…', onSelect: () => setImporting(true), ...wait },
        ...(d.archived || d.currentVersion === null
          ? []
          : [
              {
                key: 'common',
                label: d.common ? 'Montrer dans ce projet seulement' : 'Montrer dans tous les projets',
                onSelect: () => void run(() => call('documents.setCommon', { documentId, common: !d.common }), d.common ? 'Document montré dans ce projet seulement' : 'Document montré dans tous les projets'),
                ...wait,
              },
            ]),
        {
          key: 'archive',
          label: 'Archiver',
          separatorBefore: true,
          onSelect: () => void run(() => call('documents.setArchived', { documentId, archived: true }), 'Document archivé'),
          ...wait,
          ...(archiveNote !== null ? { disabled: archiveNote } : {}),
        },
      ]
    : [];

  return (
    <article className="documents-document" data-document-ref={d.item.ref} {...typingRecord('document', documentId)}>
      <header className="documents-header">
        <div>
          <h2>
            <span className="ref">{d.item.ref}</span> {d.item.title}
          </h2>
          <div className="project-meta">
            <StateBadge workflow={wf} state={d.item.state} />
            <span>{d.typeLabel}</span>
            {d.currentVersion !== null && <Badge tone="info">Version {d.currentVersion}</Badge>}
            {d.lastValidatedVersion !== null && (
              <Badge tone="success">
                Version validée : v{d.lastValidatedVersion}
                {d.lastValidatedStateLabel ? ` (état « ${d.lastValidatedStateLabel} »)` : ''}
              </Badge>
            )}
            {d.awaitingReview && <Badge tone="warning">Version {d.currentVersion} à examiner</Badge>}
            {d.common && <Badge tone="info">Dans tous les projets</Badge>}
            {d.archived && <Badge tone="muted">Archivé le {formatDateTime(d.archivedAt!)}</Badge>}
            {d.templateName && <span className="muted small">Modèle « {d.templateName} »</span>}
            <FolderChoice documentId={documentId} projectId={ctx.project.id} writable={writable} />
          </div>
        </div>
        <div className="documents-actions">
          {isDiagram && (
            <Button
              variant="primary"
              onClick={() => {
                requestOpenDiagram(ctx.project.id, d.item.id);
                ctx.showTab('diagrams');
              }}
              title="Ce document est un schéma : il se dessine et se lit dans la rubrique « Schémas »"
              data-testid="document-open-diagram"
            >
              Ouvrir dans Schémas
            </Button>
          )}
          {d.currentVersion !== null && (
            <Button variant={isDiagram || nativeShown ? 'secondary' : 'primary'} disabled={busy || openRefusal !== null} onClick={() => void open()} title={openRefusal ?? (writable && /\.one$/i.test(latest?.fileName ?? '') ? 'Ouvre la copie de travail dans l’application du poste associée aux fichiers OneNote, si elle existe. Project OS ne modifie pas le contenu OneNote : il en lit seulement le texte.' : undefined)}>
              {!canOpenDirectly(latest?.fileName ?? '') ? 'Afficher dans le dossier' : writable ? 'Ouvrir pour modifier' : 'Ouvrir dans l’éditeur du poste'}
            </Button>
          )}
          {latest?.intact && !isDiagram && (
            <Button disabled={busy} onClick={() => showVersion(latest.id)} aria-label="Voir ici">
              Voir ici
            </Button>
          )}
          {/* L'éditeur ouvert sur la dernière version porte son propre « Modifier dans Project OS » : jamais deux boutons du même
              nom. Une ouverture d'office ne vaut que pour une page Word : un autre fichier garde ce bouton. Une page Word s'ouvre en
              écriture ; une présentation ou un classeur montre d'abord ce qui ne se modifie pas ici. */}
          {nativeAllowed && !(nativeShown && (!nativeShown.versionId || nativeShown.versionId === latest?.id)) && (
            <Button disabled={busy} onClick={() => openEditor(writable && /\.docx$/i.test(latest?.fileName ?? '') ? { write: true } : {})} data-testid="document-native">
              {writable ? 'Modifier dans Project OS' : 'Lire dans Project OS'}
            </Button>
          )}
          <Button onClick={() => ctx.openItem(d.item.id)} title="Champs, statut documentaire et historique">
            Fiche et statut
          </Button>
          {d.archived && projectWritable(ctx.project, 'documents', 'delete') && (
            <Button disabled={busy} onClick={() => void run(() => call('documents.setArchived', { documentId, archived: false }), 'Document désarchivé')}>
              Désarchiver
            </Button>
          )}
          {gestures.length > 0 && <MenuButton bare floating label={<Sign kind="more" />} ariaLabel="Autres gestes du document" testId="document-menu" entries={gestures} />}
        </div>
      </header>
      {converting && <ConversionWait what={converting} />}
      <ErrorBanner error={error} title={error ? 'L’opération n’a pas abouti' : undefined} />
      <ErrorBanner error={detail.error} />

      {opened && (
        <p className="banner banner-info" role="status" data-testid="document-opened">
          {openedNotice(opened)}
        </p>
      )}
      {d.workingCopy === 'modified' && writable && (
        <div className="banner banner-warning documents-banner" role="status">
          {workingCopyNotice(d)}
          <Button size="sm" disabled={busy} onClick={() => void run(() => call('documents.syncExternal', { documentId }), (r) => (r.length ? `Version ${r[0]!.version} enregistrée` : 'Aucune modification'))}>
            Enregistrer comme version {(d.currentVersion ?? 0) + 1}
          </Button>
        </div>
      )}
      {d.workingCopy === 'damaged' && latest && (
        <div className="banner banner-error documents-banner" role="alert" data-testid="document-damaged">
          <span>
            Le fichier de ce document est abîmé : il ne se lit plus. La version {latest.version} reste la version en cours, rien n’est perdu.
            {writable && ' Si le fichier se copie encore, attendez la fin ; sinon, rétablissez-le.'}
          </span>
          {writable && (
            <>
              <Button size="sm" disabled={busy || !latest.intact} onClick={() => void restoreFile(latest)}>
                Rétablir depuis la version {latest.version}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} title="Le fichier devient la version en cours, tel qu’il est" onClick={() => void run(() => call('documents.syncExternal', { documentId, keepDamaged: true }), (r) => (r.length ? `Version ${r[0]!.version} enregistrée` : 'Aucune modification'))}>
                Enregistrer quand même
              </Button>
            </>
          )}
        </div>
      )}
      {d.apart && latest && (
        <div className="banner banner-warning documents-banner" role="status" data-testid="document-apart">
          <span>{apartNotice(d)}</span>
          {d.apart.map((a) => {
            const other = d.versions.find((v) => v.id === a.versionId);
            return writable && other && isNativeWord(other) && isNativeWord(latest) && a.common !== null ? (
              <Button key={a.versionId} size="sm" onClick={() => setMerging(a)}>
                Comparer et fusionner la version {a.version}
              </Button>
            ) : isDiagramFileName(other?.fileName ?? '') ? null : (
              <Button key={a.versionId} size="sm" disabled={busy || !other?.intact} onClick={() => void open(a.versionId)}>
                Ouvrir la version {a.version} dans l’éditeur du poste
              </Button>
            );
          })}
          {writable && (
            <Button
              size="sm"
              disabled={busy || keepRefusal !== null}
              title={keepRefusal ?? 'Les autres versions restent dans la liste des versions.'}
              onClick={() => void run(() => call('documents.keepCurrentVersion', { documentId, versionId: latest.id, seen: d.apart!.map((a) => a.versionId) }), `Version ${latest.version} gardée comme version en cours`)}
            >
              Garder la version {latest.version}
            </Button>
          )}
          {writable && keepRefusal && <span className="small">{keepRefusal}</span>}
        </div>
      )}
      {openRefusal && (
        <div className="banner banner-info" role="status" data-testid="document-awaited">
          {openRefusal}
        </div>
      )}
      {d.workingCopy === 'unreachable' && (
        <div className="banner banner-warning" role="status">
          {d.inProjectFolder === true
            ? 'Le fichier de ce document ne peut pas être lu : le dossier du projet est absent, ou un autre logiciel tient le fichier. La carte « Dossier du projet » de la Fiche projet dit si le dossier répond.'
            : 'Le dossier des documents ne répond pas : ce fichier ne peut pas être lu pour l’instant. Paramètres > Dossier des documents dit si le dossier répond.'}
        </div>
      )}
      {d.workingCopy === 'missing' && d.inProjectFolder === true && (
        <div className="banner banner-warning documents-banner" role="status">
          Le fichier de ce document est introuvable dans le dossier du projet. Il a pu être renommé, déplacé ou effacé.
          {writable && (
            <>
              <Button size="sm" disabled={busy} onClick={() => void findFile()}>
                Retrouver le fichier…
              </Button>
              <Button size="sm" disabled={busy || openRefusal !== null} title={openRefusal ?? undefined} onClick={() => void run(() => call('documents.recreateWorkingCopy', { documentId }), 'Fichier recréé')}>
                Le recréer depuis la version {d.currentVersion}
              </Button>
            </>
          )}
        </div>
      )}
      {d.workingCopy === 'missing' && d.inProjectFolder !== true && d.currentVersion !== null && !openRefusal && !d.workingCopyNeverMade && (
        <div className="banner banner-warning" role="status">
          La copie de travail a été supprimée du disque : elle sera recréée à partir de la version {d.currentVersion} à la prochaine ouverture.
        </div>
      )}
      {d.workingCopyNeverMade && writable && !openRefusal && (
        <p className="documents-note small" role="note">
          La copie de travail n’est pas encore sur cet ordinateur : elle sera faite à partir de la version {d.currentVersion} à l’ouverture.
        </p>
      )}
      {d.awaitingReview ? (
        <div className="banner banner-warning" role="status" data-awaiting-review="true">
          Le statut « {d.stateLabel} » a été donné à la version v{d.lastValidatedVersion}, qui {isDiagram ? 'est gardée' : 'reste consultable'} ci-dessous. La version{' '}
          {d.currentVersion} est plus récente et n’a pas été examinée : utilisez la fiche et les statuts de la méthode pour la faire valider.
        </div>
      ) : (
        d.lastValidatedVersion !== null &&
        d.currentVersion !== null &&
        d.currentVersion > d.lastValidatedVersion && (
          <p className="documents-note small" role="note">
            La version {d.currentVersion} est plus récente que la version validée v{d.lastValidatedVersion}, qui {isDiagram ? 'est gardée' : 'reste consultable'} ci-dessous.
          </p>
        )
      )}

      {isDiagram && (
        <WaitingDrafts
          closed={writable ? undefined : 'Ce document ne se modifie plus : rouvrez le projet ou désarchivez le document pour reprendre ce texte.'}
          kind="document"
          subjectId={documentId}
          latestVersion={latest?.version}
          resumeLabel="Ouvrir dans Schémas"
          onResume={() => {
            requestOpenDiagram(ctx.project.id, d.item.id);
            ctx.showTab('diagrams');
          }}
        />
      )}
      {/* Un seul éditeur à la fois : la reprise se propose quand aucun n'est ouvert. */}
      {nativeAllowed && !nativeShown && (
        <WaitingDrafts closed={writable ? undefined : 'Ce document ne se modifie plus : rouvrez le projet ou désarchivez le document pour reprendre ce texte.'} kind="document" subjectId={documentId} latestVersion={latest?.version} onResume={(resume) => setNative({ documentId, resume })} />
      )}
      {/* Clé propre à l'éditeur : partagée avec un autre bloc de la page, elle laisserait l'ancien éditeur à l'écran. */}
      {nativeShown && (
        <DocumentCites ctx={ctx} documentId={documentId}>
          <NativeEditor key={`editeur:${nativeShown.resume?.id ?? nativeShown.versionId ?? 'derniere'}:${nativeShown.turn ?? 0}`} documentId={documentId} versionId={nativeShown.versionId} projectId={ctx.project.id} definition={ctx.method.definition} title={d.item.title} writable={writable} onClose={() => setNative(null)} onDamaged={detail.reload} onOpenExternal={() => void open(nativeShown.versionId)} startInEdit={!!startInEdit && !!nativeShown.auto} write={!!nativeShown.write} resume={nativeShown.resume} onWriting={setWriting} />
        </DocumentCites>
      )}
      {viewing && viewing.documentId === documentId && (() => {
        const shown = d.versions.find((v) => v.id === viewing.versionId);
        return shown && !isDiagramFileName(shown.fileName) ? (
          <DocumentViewerPanel
            key={`${documentId}:${shown.id}`}
            documentId={documentId}
            versionId={shown.id}
            version={shown.version}
            fileName={shown.fileName}
            title={d.item.title}
            savedOnly={(d.workingCopy === 'modified' || d.workingCopy === 'damaged') && shown.id === latest?.id}
            comments={{ projectId: ctx.project.id, typeKey: d.item.typeKey, deleted: !!d.item.deletedAt, show: shownComment }}
            leave={leaveViewer}
            onClose={() => showVersion(null)}
            onOpenInEditor={() => void open(shown.id)}
          />
        ) : null;
      })()}

      <section className="documents-block" aria-labelledby="documents-doc-versions">
        <h3 id="documents-doc-versions">Versions</h3>
        {isDiagram && <p className="small muted">Ce document est un schéma : lisez-le, modifiez-le et exportez-le en PDF dans la rubrique « Schémas ».</p>}
        {d.versions.length === 0 ? (
          <p className="muted">Aucune version : générez ce document depuis un modèle ou importez un fichier.</p>
        ) : (
          <div className="table-wrap">
            <table aria-label="Versions du document" className="table documents-versions">
              <thead>
                <tr>
                  <th scope="col">Version</th>
                  <th scope="col">Origine</th>
                  <th scope="col">Créée</th>
                  <th scope="col">Statut</th>
                  {withMissing && <th scope="col" title="Valeurs absentes signalées à la génération">Absentes</th>}
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...d.versions].reverse().map((v) => (
                  <tr key={v.id} data-version={v.version} aria-current={v.id === version?.id ? 'true' : undefined}>
                    <td>
                      v{v.version}
                      {v.version === d.lastValidatedVersion && (
                        <>
                          {' '}
                          <Badge tone="success">validée</Badge>
                        </>
                      )}
                      {d.apart?.some((a) => a.versionId === v.id) && (
                        <>
                          {' '}
                          <Badge tone="warning" title="Faite en même temps que la version en cours, qui ne la reprend pas">
                            à part
                          </Badge>
                        </>
                      )}
                      {v.awaited && (
                        <>
                          {' '}
                          <Badge tone="info" title={awaitedSentence('Le fichier', v.awaited)}>
                            {AWAITED_LABELS[v.awaited].toLowerCase()}
                          </Badge>
                        </>
                      )}
                      {!v.intact && !v.awaited && (
                        <>
                          {' '}
                          <Badge tone="warning" title="Le fichier ne correspond plus à son empreinte">
                            fichier altéré
                          </Badge>
                        </>
                      )}
                    </td>
                    <td>
                      {versionOrigin(v)}
                      {v.note && <div className="muted small">{v.note}</div>}
                      {v.merged && (
                        <div className="small" data-testid="version-merged">
                          <Badge tone="info" title={`Née de la fusion des versions ${v.merged.versions[0]} et ${v.merged.versions[1]}, comparées à partir de la version ${v.merged.common}`}>
                            Fusion des versions {v.merged.versions[0]} et {v.merged.versions[1]}
                          </Badge>
                        </div>
                      )}
                      {v.original && <div className="muted small" data-testid="version-original">Fichier d’origine gardé : « {v.original.fileName} » ({formatSize(v.original.size)})</div>}
                    </td>
                    <td className="small">
                      <span className="documents-when">{formatDateTime(v.createdAt)}</span>
                      <div className="muted">
                        {v.createdBy} · {formatSize(v.size)}
                      </div>
                    </td>
                    <td>{v.stateAtCreation ? (findState(wf, v.stateAtCreation)?.label ?? v.stateAtCreation) : '—'}</td>
                    {withMissing && (
                      <td>
                        {v.report ? v.report.missing.filter((m) => !isRedactionMissing(m)).length : '—'}
                        {v.report?.missing.some(isRedactionMissing) && <span className="muted small"> (+{v.report.missing.filter(isRedactionMissing).length} à rédiger)</span>}
                      </td>
                    )}
                    <td className="documents-version-actions">
                      <VersionGestures
                        target={{ documentId, versionId: v.id, version: v.version, fileName: v.fileName, title: d.item.title, runner, onConverting: setConverting }}
                        v={v}
                        shown={v.id === version?.id}
                        native={NATIVE_EDITABLE.test(v.fileName)}
                        onView={() => showVersion(v.id)}
                        onConsult={() => void open(v.id)}
                        onReadNative={() => openEditor({ versionId: v.id })}
                        onShowGaps={() => setSelectedVersion(v.id)}
                        onResume={writable && !isDiagram && v.id !== latest?.id ? () => resumeVersion(v) : undefined}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {d.versions.filter(isNativeWord).length > 1 && (
        <VersionsCompareMerge
          key={`${d.item.id}:${merging?.versionId ?? ''}`}
          start={merging}
          d={d}
          writable={writable}
          onSaved={(versionId) => {
            detail.reload();
            if (versionId) setNative((n) => ({ documentId, versionId, turn: (n?.turn ?? 0) + 1 }));
          }}
        />
      )}

      {version && version.intact && /\.docx$/i.test(version.fileName) && <NativeReviewSection documentId={documentId} versionId={version.id} version={version.version} projectId={ctx.project.id} />}

      <RelatedDocuments doc={d} projectId={ctx.project.id} writable={writable} onOpen={onOpenDocument ?? ctx.openItem} />
      <CardComments itemId={d.item.id} projectId={ctx.project.id} typeKey={d.item.typeKey} deleted={!!d.item.deletedAt} idScope="document" onShowPlace={(c) => c.place && showVersion(c.place.versionId, c.id)} topics={[...d.versions].reverse().map((v) => versionTopic(v.version))} />

      {lastGenerated?.report && (
        <section className="documents-block" aria-labelledby="documents-report-title">
          <h3 id="documents-report-title">Compte rendu de génération (version {lastGenerated.version})</h3>
          <p className="small">
            Modèle v{lastGenerated.report.templateVersion}, méthode « {ctx.method.name} » {lastGenerated.report.methodVersion} ·{' '}
            {plural(lastGenerated.report.filled.length, 'champ rempli', 'champs remplis')}
            {lastGenerated.report.lists.map((l) => ` · ${l.label} : ${plural(l.rows, 'ligne', 'lignes')}`).join('')}
          </p>
          {(() => {
            // Relecture R2 (Doc-B3) : les sections « à rédiger » sont nommées à part, jamais comptées comme données manquantes.
            const toWrite = lastGenerated.report.missing.filter(isRedactionMissing);
            const absent = lastGenerated.report.missing.filter((m) => !isRedactionMissing(m));
            return (
              <>
                {toWrite.length > 0 && (
                  <p data-testid="documents-to-write">
                    {plural(toWrite.length, 'section à rédiger', 'sections à rédiger')} dans le document (marqueur surligné « À rédiger ») : {toWrite.map((m) => redactionName(m.label)).join(', ')}.
                  </p>
                )}
                {absent.length === 0 ? (
                  <p className="documents-ok"><Sign kind="yes" /> {toWrite.length > 0 ? 'Toutes les valeurs reliées à une donnée étaient renseignées.' : 'Toutes les valeurs étaient renseignées.'}</p>
                ) : (
                  <>
                    <p>{plural(absent.length, 'valeur absente signalée', 'valeurs absentes signalées')} dans le document par un marqueur surligné :</p>
                    <ul className="documents-missing">
                      {absent.map((m, i) => (
                        <li key={i}>
                          <strong>{m.label}</strong> — {m.reason}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            );
          })()}
          {MOTS.partiesCachees(lastGenerated.report.parts ?? []) && <p className="small" data-hidden-parts>{MOTS.partiesCachees(lastGenerated.report.parts ?? [])}</p>}
          {(lastGenerated.report.notices ?? []).map((n, i) => (
            <p key={`notice-${i}`} className="banner banner-info small" role="note" data-generation-notice="true">
              {n}
            </p>
          ))}
          {lastGenerated.report.issues.length > 0 && (
            <div className="banner banner-warning" role="status">
              Champs à revoir dans le modèle :
              <ul>
                {lastGenerated.report.issues.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {version && <DivergencesPanel key={`ecarts:${version.id}`} doc={d} version={version} ctx={ctx} />}

      {regenerate && <GenerateDialog ctx={ctx} documentId={d.item.id} templateId={d.templateId} onClose={() => setRegenerate(false)} onDone={() => setRegenerate(false)} />}
      {importing && <ImportVersionDialog doc={d} onClose={() => setImporting(false)} />}
    </article>
  );
}
