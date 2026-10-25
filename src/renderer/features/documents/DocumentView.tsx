/** Document sélectionné : statut, ouverture, versions, compte rendu de génération, divergences. */
import { useState, type FormEvent } from 'react';
import type { Divergence, DocumentDetail, DocumentOpenReason, DocumentVersion } from '../../../core/contracts/api/documents';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { permissionFor, type Permission } from '../../components/permissions';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { concernsDocuments, DIVERGENCE_LABELS, formatSize, SOURCE_LABELS, useRunner } from './common';
import { ExportOfficeAction } from './ExportOfficeAction';
import { ExportPdfAction } from './ExportPdfAction';
import { ExportPlanningPdfAction, ExportProjectXmlAction, isPlanningFile } from './ExportProjectXmlAction';
import { PreviewFileAction } from './PreviewFileAction';
import { GenerateDialog } from './GenerateDialog';

/* ------------------------------------------------------------ PC partagé (tranche sd-FUITE-PC, Q-SD-24, REV-DO-3 (d)) */

/**
 * Le compte choisi change, ou l'espace passe en équipe ou en revient : le droit de modifier et l'auteur d'une copie
 * modifiée (rendus pour le compte qui lit) sont relus.
 */
export const concernsAccount = (n: ChangeNotice[]) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace');

/** Bandeau d'une copie modifiée d'auteur inconnu (Q-SD-24). */
export const UNKNOWN_AUTHOR_TITLE = 'Document modifié hors du logiciel, auteur inconnu';
/** Phrase dite avant le dépôt, à côté du bouton (Q-SD-24 : la mention). */
export const DEPOSIT_MENTION_SENTENCE = 'La version sera enregistrée à votre nom, avec la mention « modification faite hors du logiciel ».';

/**
 * Libellé du bouton d'ouverture : « Consulter » pour qui ne peut pas modifier le document (droit lu sans trace,
 * `permissionFor`, comme `ItemEditor.tsx`) ou tant que ce droit n'est pas connu, et pour un document figé. Droit « selon
 * l'élément » (`partial`, permission limitée à un type ou à un objet) : le noyau décide à l'ouverture.
 */
export function openLabel(writable: boolean, canEdit: Permission | undefined): 'Ouvrir pour modifier' | 'Consulter' {
  return writable && (canEdit === 'yes' || canEdit === 'partial') ? 'Ouvrir pour modifier' : 'Consulter';
}

/** Message après l'ouverture : la raison d'une consultation est dite (`documents.pathToOpen`, `reason`). */
export function openMessage(target: { readOnly: boolean; reason?: DocumentOpenReason | undefined }): string {
  if (target.reason === 'modified-unknown-author') {
    return 'Ce document a été modifié hors du logiciel, auteur inconnu : il s’ouvre en consultation. Pour reprendre la modification, enregistrez d’abord la copie modifiée (« Enregistrer comme nouvelle version », à votre nom, avec la mention « modification faite hors du logiciel »).';
  }
  if (target.reason === 'working-copy-locked') return 'La copie de travail est ouverte ailleurs : le document s’ouvre en consultation. Fermez-la, puis réessayez.';
  if (target.reason === 'cannot-write') return 'Version ouverte en consultation (lecture seule) : votre compte ne peut pas modifier ce document.';
  return target.readOnly ? 'Version ouverte en consultation (lecture seule)' : 'Document ouvert dans l’éditeur du poste';
}

/**
 * Bandeau de la copie de travail modifiée. Auteur inconnu pour le compte qui lit : rien n'est enregistré tout seul ; le
 * bandeau le dit, nomme l'ouverture pour modification s'il y en a une, et, pour qui peut modifier, propose le dépôt avec
 * la phrase de la mention. Auteur connu : bandeau d'avant (enregistrement sans mention).
 */
export function WorkingCopyBanner({ doc, canEdit, busy, onDeposit }: { doc: DocumentDetail; canEdit: Permission | undefined; busy: boolean; onDeposit: () => void }) {
  if (doc.workingCopy !== 'modified') return null;
  const deposit = canEdit === 'yes' || canEdit === 'partial';
  if (doc.workingCopyAuthor === 'unknown') {
    return (
      <div className="banner banner-warning documents-banner" role="status" data-working-copy-author="unknown">
        <strong>{UNKNOWN_AUTHOR_TITLE}</strong> (depuis la version {doc.currentVersion}).
        {doc.openedForEdit ? ` Ouvert pour modification par ${doc.openedForEdit.accountName} le ${formatDateTime(doc.openedForEdit.at)}.` : ''} Rien n’est enregistré
        tout seul.
        {deposit && (
          <>
            {' '}
            {DEPOSIT_MENTION_SENTENCE}
            <Button size="sm" disabled={busy} onClick={onDeposit}>
              Enregistrer comme nouvelle version
            </Button>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="banner banner-warning documents-banner" role="status">
      Le fichier a été modifié hors de l’application depuis la version {doc.currentVersion}.
      {deposit && (
        <Button size="sm" disabled={busy} onClick={onDeposit}>
          Enregistrer comme nouvelle version
        </Button>
      )}
    </div>
  );
}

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
      {r?.unavailable && <p className="muted">{r.unavailable}</p>}
      {r && !r.unavailable && r.divergences.length === 0 && (
        <p className="documents-ok" role="status">
          Aucun écart : le document correspond aux données de référence (comparaison avec la génération v{r.baseVersion}).
        </p>
      )}
      {r && r.divergences.length > 0 && (
        <>
          <p className="small">
            {r.divergences.length} écart(s) détecté(s) par rapport à la génération v{r.baseVersion}. Aucune correction n’est faite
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

export function DocumentView({ documentId, ctx }: { documentId: string; ctx: ProjectContext }) {
  // Auteur d'une copie modifiée et droit de modifier : rendus pour le compte choisi, relus quand il change.
  const detail = useQuery(() => call('documents.get', { documentId }), [documentId], (n) => concernsDocuments(ctx.project.id)(n) || concernsAccount(n));
  const canEdit = useQuery(() => permissionFor('documents.syncExternal', ctx.project.id), [ctx.project.id], concernsAccount).data;
  const [selectedVersion, setSelectedVersion] = useState<string | null>(null);
  const [regenerate, setRegenerate] = useState(false);
  const [importing, setImporting] = useState(false);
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

  const open = async (versionId?: string) => {
    const target = await run(() => call('documents.pathToOpen', { documentId, ...(versionId ? { versionId } : {}) }));
    if (target) await run(() => call('shell.openPath', { path: target.path }), openMessage(target));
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
            <Button variant="primary" disabled={busy} onClick={() => void open()}>
              {openLabel(writable, canEdit)}
            </Button>
          )}
          <Button onClick={() => ctx.openItem(d.item.id)} title="Champs, statut documentaire (workflow) et historique">
            Fiche et statut
          </Button>
        </div>
      </header>
      <ErrorBanner error={error} title={error ? 'L’opération n’a pas abouti' : undefined} />

      {writable && (
        <WorkingCopyBanner
          doc={d}
          canEdit={canEdit}
          busy={busy}
          onDeposit={() => void run(() => call('documents.syncExternal', { documentId }), (r) => (r.length ? `Version ${r[0]!.version} enregistrée` : 'Aucune modification'))}
        />
      )}
      {d.workingCopy === 'missing' && d.currentVersion !== null && (
        <div className="banner banner-warning" role="status">
          La copie de travail a été supprimée du disque : elle sera recréée à partir de la version {d.currentVersion} à la prochaine ouverture.
        </div>
      )}
      {d.awaitingReview ? (
        <div className="banner banner-warning" role="status" data-awaiting-review="true">
          Le statut « {d.stateLabel} » a été donné à la version v{d.lastValidatedVersion}, qui reste consultable ci-dessous. La version{' '}
          {d.currentVersion} est plus récente et n’a pas été examinée : utilisez la fiche et le workflow de la méthode pour la faire valider.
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
                    </td>
                    <td className="small">
                      <span className="documents-when">{formatDateTime(v.createdAt)}</span>
                      <div className="muted">
                        {v.createdBy} · {formatSize(v.size)}
                      </div>
                    </td>
                    <td>{v.stateAtCreation ? (findState(wf, v.stateAtCreation)?.label ?? v.stateAtCreation) : '—'}</td>
                    <td>{v.report ? v.report.missing.length : '—'}</td>
                    <td className="documents-version-actions">
                      <Button size="sm" disabled={busy || !v.intact} onClick={() => void open(v.id)} aria-label={`Consulter la version ${v.version}`}>
                        Consulter
                      </Button>
                      <Button size="sm" disabled={v.id === version?.id} onClick={() => setSelectedVersion(v.id)} aria-label={`Comparer la version ${v.version}`}>
                        Comparer
                      </Button>
                      {v.intact && <PreviewFileAction documentId={documentId} versionId={v.id} version={v.version} />}
                      {v.intact && <ExportOfficeAction documentId={documentId} versionId={v.id} version={v.version} fileName={v.fileName} title={d.item.title} runner={runner} />}
                      {v.intact && <ExportPdfAction documentId={documentId} versionId={v.id} version={v.version} title={d.item.title} runner={runner} />}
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

      {lastGenerated?.report && (
        <section className="documents-block" aria-labelledby="documents-report-title">
          <h3 id="documents-report-title">Compte rendu de génération (version {lastGenerated.version})</h3>
          <p className="small">
            Modèle v{lastGenerated.report.templateVersion}, méthode {ctx.project.methodKey} {lastGenerated.report.methodVersion} ·{' '}
            {lastGenerated.report.filled.length} emplacement(s) rempli(s)
            {lastGenerated.report.lists.map((l) => ` · ${l.label} : ${l.rows} ligne(s)`).join('')}
          </p>
          {lastGenerated.report.missing.length === 0 ? (
            <p className="documents-ok">Toutes les valeurs étaient renseignées.</p>
          ) : (
            <>
              <p>{lastGenerated.report.missing.length} valeur(s) absente(s), signalée(s) dans le document par un marqueur surligné :</p>
              <ul className="documents-missing">
                {lastGenerated.report.missing.map((m, i) => (
                  <li key={i}>
                    <strong>{m.label}</strong> — {m.reason}
                  </li>
                ))}
              </ul>
            </>
          )}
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
