/** Document sélectionné : statut, ouverture, versions, compte rendu de génération, divergences. */
import { useState, type FormEvent } from 'react';
import type { Divergence, DocumentDetail, DocumentVersion } from '../../../core/contracts/api/documents';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { plural } from '../../components/text';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { acknowledgeMacros, concernsDocuments, DIVERGENCE_LABELS, formatSize, MACRO_FILE, macroAcknowledged, SOURCE_LABELS, useRunner } from './common';
import { ExportCopyAction, ExportOfficeAction } from './ExportOfficeAction';
import { ExportPdfAction } from './ExportPdfAction';
import { ExportPlanningPdfAction, ExportProjectXmlAction, isPlanningFile } from './ExportProjectXmlAction';
import { PreviewFileAction } from './PreviewFileAction';
import { GenerateDialog } from './GenerateDialog';
import { DocumentViewerPanel } from './DocumentViewerPanel';
// SCHEMAS (ajout) : un schéma s'ouvre dans l'onglet « Schémas », pas dans un programme du poste.
import { isDiagramFileName } from '../../../core/diagrams';
import { requestOpenDiagram } from '../../components/diagram/open-request';
// D-288 (Doc-A, ajout) : point d'entrée de l'éditeur natif d'un document Word (le reste est dans NativeEditor.tsx).
import { NativeEditor } from './NativeEditor';
// D-288 (Doc-I, relance 1, R5) : commentaires et révisions de la version montrée, lus à l'ouverture de la section (.docx seulement).
import { NativeReviewSection } from './NativeReviewNotes';
/** D-288 (Doc-A, Doc-G) : fichiers lus et modifiés dans Project OS (document Word, présentation, classeur). */
const NATIVE_EDITABLE = /\.(docx|pptx|xlsx)$/i;
import { isRedactionMissing } from '../../../core/documents/sources';
// D-288 (Doc-C, ajout) : fil de commentaires de la fiche, affiché sur la page du document (même stockage).
import { CardComments, versionTopic } from '../projects/CardComments';
// D-288 (Doc-F, ajout) : relevé de préservation sur la ligne d'une version, original gardé d'un ancien format converti.
import { ExportOriginalAction, VersionChangesAction } from './VersionPreservation';
import { packageFormatOf } from '../../../core/documents/package-diff';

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
        <FormField label="Fichier" htmlFor="documents-version-path" required hint="Le fichier est copié dans l’espace ; les versions existantes sont conservées.">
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
          Aucun écart : le document correspond aux données de référence (comparaison avec la génération v{r.baseVersion}).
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
            <table className="table documents-divergences">
              <thead>
                <tr>
                  <th scope="col">Emplacement</th>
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

/**
 * `openNative` (Doc-B3, facultative) : l'éditeur natif de la page est ouvert d'office au montage (livrable tout juste généré
 * par « Créer ce livrable »), avec la même garde que « Modifier dans Project OS » ; toujours le seul `NativeEditor`.
 */
export function DocumentView({ documentId, ctx, openNative, initialVersionId }: { documentId: string; ctx: ProjectContext; openNative?: boolean; initialVersionId?: string | undefined }) {
  const detail = useQuery(() => call('documents.get', { documentId }), [documentId], concernsDocuments(ctx.project.id));
  const access = useQuery(() => call('access.status'), [], () => false);
  const [macroAsk, setMacroAsk] = useState<{ version: DocumentVersion; versionId?: string } | null>(null);
  // `initialVersionId` (mandat D-288, X-S, passage PI-3) : version trouvée par la recherche globale, choisie et ouverte dans la
  // visionneuse à l'arrivée ; une version qui n'existe plus retombe sur la dernière (rien n'est restauré).
  const [selectedVersion, setSelectedVersion] = useState<string | null>(initialVersionId ?? null);
  const [regenerate, setRegenerate] = useState(false);
  const [importing, setImporting] = useState(false);
  const [viewing, setViewing] = useState<{ documentId: string; versionId: string } | null>(initialVersionId ? { documentId, versionId: initialVersionId } : null);
  const [native, setNative] = useState<{ documentId: string; versionId?: string; auto?: true } | null>(openNative ? { documentId, auto: true } : null);
  const runner = useRunner();
  const { run, error, busy } = runner;

  if (detail.error) return <ErrorBanner error={detail.error} />;
  const d = detail.data;
  if (!d) return <Spinner />;
  const wf = findWorkflow(ctx.method.definition, d.item.typeKey);
  const writable = ctx.project.status === 'active' && !d.archived && !d.item.deletedAt;
  const latest = d.versions.at(-1);
  const version = d.versions.find((v) => v.id === selectedVersion) ?? latest;
  const lastGenerated = [...d.versions].reverse().find((v) => v.report && v.version <= (version?.version ?? 0));
  // Garde de l'éditeur natif : celle du bouton, et celle de l'ouverture d'office (Doc-B3).
  // D-288 (Doc-G) : aussi une présentation (.pptx) ou un classeur (.xlsx) reçus, modifiés par réécriture ciblée.
  // L'ouverture d'office (Doc-B3, livrable tout juste généré) reste réservée au document Word (relecture de Doc-G).
  const nativeAllowed = !!latest?.intact && NATIVE_EDITABLE.test(latest.fileName);

  const openNow = async (versionId?: string) => {
    const target = await run(() => call('documents.pathToOpen', { documentId, ...(versionId ? { versionId } : {}) }));
    if (target) await run(() => call('shell.openPath', { path: target.path }), target.readOnly ? 'Version ouverte en consultation (lecture seule)' : 'Document ouvert dans l’éditeur du poste');
  };
  // D-SD-6 A : une version à macros reçue d'un autre membre de l'équipe est ouverte après un avertissement, la première fois
  // sur ce poste (Project OS n'exécute jamais les macros ; l'éditeur du poste le peut). La copie de travail modifiée sur ce
  // poste est celle de la personne : aucun avertissement.
  const open = async (versionId?: string) => {
    const me = access.data?.team ? access.data.currentAccount?.name : undefined;
    const shown = versionId ? d.versions.find((v) => v.id === versionId) : d.workingCopy === 'modified' ? undefined : latest;
    if (me && shown && MACRO_FILE.test(shown.fileName) && shown.createdBy !== me && !macroAcknowledged(shown.id)) {
      setMacroAsk({ version: shown, ...(versionId ? { versionId } : {}) });
      return;
    }
    await openNow(versionId);
  };

  return (
    <article className="documents-document" data-document-ref={d.item.ref}>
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
            {d.archived && <Badge tone="muted">Archivé le {formatDateTime(d.archivedAt!)}</Badge>}
            {d.templateName && <span className="muted small">Modèle « {d.templateName} »</span>}
          </div>
        </div>
        <div className="documents-actions">
          {d.currentVersion !== null && (
            <Button variant="primary" disabled={busy} onClick={() => void open()} title={writable && /\.one$/i.test(latest?.fileName ?? '') ? 'Ouvre la copie de travail dans l’application du poste associée aux fichiers OneNote, si elle existe. Project OS ne modifie pas le contenu OneNote : il en lit seulement le texte.' : undefined}>
              {writable ? 'Ouvrir pour modifier' : 'Consulter'}
            </Button>
          )}
          {latest?.intact && (
            <Button disabled={busy} onClick={() => setViewing({ documentId, versionId: latest.id })}>
              Voir dans l’application
            </Button>
          )}
          {/* Relecture R3 (Doc-B3) : pendant l'ouverture d'office, l'éditeur affiche déjà la dernière version ; ce bouton n'y
              ferait rien (même clé, mode lecture gardé) : seul « Modifier dans Project OS » de l'éditeur est proposé. */}
          {nativeAllowed && !(native?.auto && native.documentId === documentId && /\.docx$/i.test(latest?.fileName ?? '')) && (
            <Button disabled={busy} onClick={() => setNative({ documentId })} data-testid="document-native">
              {writable ? 'Modifier dans Project OS' : 'Lire dans Project OS'}
            </Button>
          )}
          <Button onClick={() => ctx.openItem(d.item.id)} title="Champs, statut documentaire et historique">
            Fiche et statut
          </Button>
          {latest && isDiagramFileName(latest.fileName) && (
            <Button
              onClick={() => {
                requestOpenDiagram(ctx.project.id, d.item.id);
                ctx.showTab('diagrams');
              }}
              title="Ce document est un schéma : il se dessine et se lit dans l’onglet « Schémas »"
              data-testid="document-open-diagram"
            >
              Ouvrir dans Schémas
            </Button>
          )}
        </div>
      </header>
      <ErrorBanner error={error} title={error ? 'L’opération n’a pas abouti' : undefined} />
      {macroAsk && (
        <Modal
          title="Cette version contient des macros"
          onClose={() => setMacroAsk(null)}
          footer={
            <>
              <Button onClick={() => setMacroAsk(null)}>Annuler</Button>
              <Button
                variant="primary"
                disabled={busy}
                onClick={async () => {
                  acknowledgeMacros(macroAsk.version.id);
                  const asked = macroAsk;
                  setMacroAsk(null);
                  await openNow(asked.versionId);
                }}
              >
                Ouvrir quand même
              </Button>
            </>
          }
        >
          <p>
            La version {macroAsk.version.version} (« {macroAsk.version.fileName} ») a été ajoutée par {macroAsk.version.createdBy}. Elle contient des macros : Project OS ne les exécute jamais, mais l’éditeur de ce poste peut les exécuter à l’ouverture.
          </p>
          <p className="muted small">N’ouvrez ce fichier que si vous faites confiance à {macroAsk.version.createdBy}. Cet avertissement n’est donné qu’une fois pour cette version, sur ce poste.</p>
        </Modal>
      )}

      {d.workingCopy === 'modified' && writable && (
        <div className="banner banner-warning documents-banner" role="status">
          {workingCopyNotice(d)}
          <Button size="sm" disabled={busy} onClick={() => void run(() => call('documents.syncExternal', { documentId }), (r) => (r.length ? `Version ${r[0]!.version} enregistrée` : 'Aucune modification'))}>
            Enregistrer comme version {(d.currentVersion ?? 0) + 1}
          </Button>
        </div>
      )}
      {d.workingCopy === 'missing' && d.currentVersion !== null && (
        <div className="banner banner-warning" role="status">
          La copie de travail a été supprimée du disque : elle sera recréée à partir de la version {d.currentVersion} à la prochaine ouverture.
        </div>
      )}
      {d.awaitingReview ? (
        <div className="banner banner-warning" role="status" data-awaiting-review="true">
          Le statut « {d.stateLabel} » a été donné à la version v{d.lastValidatedVersion}, qui reste consultable ci-dessous. La version{' '}
          {d.currentVersion} est plus récente et n’a pas été examinée : utilisez la fiche et les statuts de la méthode pour la faire valider.
        </div>
      ) : (
        d.lastValidatedVersion !== null &&
        d.currentVersion !== null &&
        d.currentVersion > d.lastValidatedVersion && (
          <p className="documents-note small" role="note">
            La version {d.currentVersion} est plus récente que la version validée v{d.lastValidatedVersion}, qui reste consultable ci-dessous.
          </p>
        )
      )}

      {writable && (
        <div className="documents-actions documents-toolbar">
          {d.templateId && (
            <Button disabled={busy} onClick={() => setRegenerate(true)}>
              Régénérer depuis le modèle
            </Button>
          )}
          <Button disabled={busy} onClick={() => setImporting(true)}>
            Importer une version…
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => void run(() => call('documents.setArchived', { documentId, archived: true }), 'Document archivé')}>
            Archiver
          </Button>
        </div>
      )}
      {d.archived && ctx.project.status === 'active' && (
        <div className="documents-actions documents-toolbar">
          <Button disabled={busy} onClick={() => void run(() => call('documents.setArchived', { documentId, archived: false }), 'Document désarchivé')}>
            Désarchiver
          </Button>
        </div>
      )}

      {native && native.documentId === documentId && (!native.auto || (nativeAllowed && /\.docx$/i.test(latest?.fileName ?? ''))) && (
        <NativeEditor key={native.versionId ?? 'derniere'} documentId={documentId} versionId={native.versionId} projectId={ctx.project.id} title={d.item.title} writable={writable} onClose={() => setNative(null)} onOpenExternal={() => void open(native.versionId)} />
      )}
      {viewing && viewing.documentId === documentId && (() => {
        const shown = d.versions.find((v) => v.id === viewing.versionId);
        return shown ? (
          <DocumentViewerPanel
            key={`${documentId}:${shown.id}`}
            documentId={documentId}
            versionId={shown.id}
            version={shown.version}
            fileName={shown.fileName}
            title={d.item.title}
            savedOnly={d.workingCopy === 'modified' && shown.id === latest?.id}
            onClose={() => setViewing(null)}
            onOpenInEditor={() => void open(shown.id)}
          />
        ) : null;
      })()}

      <section className="documents-block" aria-labelledby="documents-doc-versions">
        <h3 id="documents-doc-versions">Versions</h3>
        {d.versions.length === 0 ? (
          <p className="muted">Aucune version : générez ce document depuis un modèle ou importez un fichier.</p>
        ) : (
          <div className="table-wrap">
            <table className="table documents-versions">
              <thead>
                <tr>
                  <th scope="col">Version</th>
                  <th scope="col">Origine</th>
                  <th scope="col">Créée</th>
                  <th scope="col">Statut</th>
                  <th scope="col" title="Valeurs absentes signalées à la génération">Absentes</th>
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
                      {!v.intact && (
                        <>
                          {' '}
                          <Badge tone="warning" title="Le fichier ne correspond plus à son empreinte">
                            fichier altéré
                          </Badge>
                        </>
                      )}
                    </td>
                    <td>
                      {SOURCE_LABELS[v.source]}
                      {v.note && <div className="muted small">{v.note}</div>}
                      {v.original && <div className="muted small" data-testid="version-original">Fichier d’origine gardé : « {v.original.fileName} » ({formatSize(v.original.size)})</div>}
                    </td>
                    <td className="small">
                      <span className="documents-when">{formatDateTime(v.createdAt)}</span>
                      <div className="muted">
                        {v.createdBy} · {formatSize(v.size)}
                      </div>
                    </td>
                    <td>{v.stateAtCreation ? (findState(wf, v.stateAtCreation)?.label ?? v.stateAtCreation) : '—'}</td>
                    <td>
                      {v.report ? v.report.missing.filter((m) => !isRedactionMissing(m)).length : '—'}
                      {v.report?.missing.some(isRedactionMissing) && <span className="muted small"> (+{v.report.missing.filter(isRedactionMissing).length} à rédiger)</span>}
                    </td>
                    <td className="documents-version-actions">
                      <Button size="sm" disabled={!v.intact} onClick={() => setViewing({ documentId, versionId: v.id })} aria-label={`Voir la version ${v.version} dans l’application`}>
                        Voir
                      </Button>
                      <Button size="sm" disabled={busy || !v.intact} onClick={() => void open(v.id)} aria-label={`Consulter la version ${v.version}`}>
                        Consulter
                      </Button>
                      <Button size="sm" disabled={v.id === version?.id} onClick={() => setSelectedVersion(v.id)} aria-label={`Voir les écarts avec les données (version ${v.version})`}>
                        Voir les écarts avec les données
                      </Button>
                      {v.intact && NATIVE_EDITABLE.test(v.fileName) && (
                        <Button size="sm" onClick={() => setNative({ documentId, versionId: v.id })} aria-label={`Lire la version ${v.version} dans Project OS`}>
                          Lire dans Project OS
                        </Button>
                      )}
                      {v.intact && v.version > 1 && packageFormatOf(v.fileName) && <VersionChangesAction documentId={documentId} versionId={v.id} version={v.version} />}
                      {v.original && <ExportOriginalAction documentId={documentId} versionId={v.id} version={v.version} original={v.original} title={d.item.title} runner={runner} />}
                      {v.intact && <PreviewFileAction documentId={documentId} versionId={v.id} version={v.version} />}
                      {v.intact && <ExportCopyAction documentId={documentId} versionId={v.id} version={v.version} fileName={v.fileName} title={d.item.title} runner={runner} />}
                      {v.intact && <ExportOfficeAction documentId={documentId} versionId={v.id} version={v.version} fileName={v.fileName} title={d.item.title} runner={runner} />}
                      {v.intact && <ExportPdfAction documentId={documentId} versionId={v.id} version={v.version} fileName={v.fileName} title={d.item.title} runner={runner} />}
                      {v.intact && isPlanningFile(v.fileName) && <ExportProjectXmlAction documentId={documentId} versionId={v.id} version={v.version} title={d.item.title} runner={runner} />}
                      {v.intact && isPlanningFile(v.fileName) && <ExportPlanningPdfAction documentId={documentId} versionId={v.id} version={v.version} title={d.item.title} runner={runner} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {version && version.intact && /\.docx$/i.test(version.fileName) && <NativeReviewSection documentId={documentId} versionId={version.id} version={version.version} projectId={ctx.project.id} />}

      <CardComments itemId={d.item.id} projectId={ctx.project.id} deleted={!!d.item.deletedAt} idScope="document" topics={[...d.versions].reverse().map((v) => versionTopic(v.version))} />

      {lastGenerated?.report && (
        <section className="documents-block" aria-labelledby="documents-report-title">
          <h3 id="documents-report-title">Compte rendu de génération (version {lastGenerated.version})</h3>
          <p className="small">
            Modèle v{lastGenerated.report.templateVersion}, méthode « {ctx.method.name} » {lastGenerated.report.methodVersion} ·{' '}
            {plural(lastGenerated.report.filled.length, 'emplacement rempli', 'emplacements remplis')}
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
                    {plural(toWrite.length, 'section à rédiger', 'sections à rédiger')} dans le document (marqueur surligné « À rédiger ») : {toWrite.map((m) => m.slot).join(', ')}.
                  </p>
                )}
                {absent.length === 0 ? (
                  <p className="documents-ok">{toWrite.length > 0 ? 'Toutes les valeurs reliées à une donnée étaient renseignées.' : 'Toutes les valeurs étaient renseignées.'}</p>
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
          {(lastGenerated.report.notices ?? []).map((n, i) => (
            <p key={`notice-${i}`} className="banner banner-info small" role="note" data-generation-notice="true">
              {n}
            </p>
          ))}
          {lastGenerated.report.issues.length > 0 && (
            <div className="banner banner-warning" role="status">
              Correspondances à revoir dans le modèle :
              <ul>
                {lastGenerated.report.issues.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {version && <DivergencesPanel key={version.id} doc={d} version={version} ctx={ctx} />}

      {regenerate && <GenerateDialog ctx={ctx} documentId={d.item.id} templateId={d.templateId} onClose={() => setRegenerate(false)} onDone={() => setRegenerate(false)} />}
      {importing && <ImportVersionDialog doc={d} onClose={() => setImporting(false)} />}
    </article>
  );
}
