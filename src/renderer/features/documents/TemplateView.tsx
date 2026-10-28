/** Modèle sélectionné : versions, emplacements, correspondances explicites, validation, aperçu, publication. */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Binding, BindingIssue, ListFilter, SourceCatalog, TemplateDetail, TemplateSlot, TemplateVersion } from '../../../core/contracts/api/documents';
import { LIST_FILTERS } from '../../../core/contracts/api/documents';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useDirtyGuard } from '../../components/leave-guard';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { AssociationFields, type Association } from './AssociationFields';
import { ContentReviewDetails } from '../projects/content-review';
import { acknowledgeMacros, concernsDocuments, CONTENT_REVIEW_WARNING, TEMPLATE_FILTERS, FILTER_LABELS, formatSize, macroAcknowledged, useRunner } from './common';
import { autoBind, type AutoBindResult } from '../../../core/documents/auto-bindings';
import { controlSummary, describeField } from '../../../core/documents/field-controls';
import { AutoBindSummary, FieldControlsPanel, useDocFields } from './FieldControlsPanel';
import { DraftConsultNote, DraftCorrectionAdvice, RecoverFileButton, RenameTemplate, ReplaceDraftFile } from './TemplateFileActions';
import { ConnectionNote, DiffusionNotice, SharedBadge, templateNeedsMacroWarning } from './TemplateSharing';

const NONE = '';

function groupBy<T>(list: T[], key: (t: T) => string): [string, T[]][] {
  const out = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(x);
  }
  return [...out.entries()];
}

function IssueList({ issues, onApply, editable }: { issues: BindingIssue[]; onApply?: (i: BindingIssue) => void; editable: boolean }) {
  if (issues.length === 0) return null;
  return (
    <ul className="documents-issues">
      {issues.map((i, n) => (
        <li key={n} className={i.severity === 'error' ? 'rule-error' : 'rule-warning'}>
          <strong>{i.severity === 'error' ? 'Erreur : ' : 'Attention : '}</strong>
          {i.message}
          {i.suggestion && editable && onApply && (
            <Button size="sm" onClick={() => onApply(i)}>
              Appliquer la suggestion ({i.suggestion.label})
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Éditeur des correspondances d'une version (brouillon modifiable, version publiée en lecture seule). */
function BindingsEditor({ t, version, catalog, issues, editable, onSaved }: { t: TemplateDetail; version: TemplateVersion; catalog: SourceCatalog; issues: BindingIssue[]; editable: boolean; onSaved: () => void }) {
  const { fields: docFields } = useDocFields(t, version, catalog.methodVersion);
  const [bindings, setBindings] = useState<Binding[]>(version.bindings);
  const [dirty, setDirty] = useState(false);
  const [proposal, setProposal] = useState<AutoBindResult | null>(null);
  const { run, error, busy } = useRunner();
  // Liens modifiés non enregistrés : la sortie de l'écran (autre rubrique, « Méthodes »…) demande confirmation (garde commune, UI-02).
  useDirtyGuard(dirty && editable);
  useEffect(() => {
    setBindings(version.bindings);
    setDirty(false);
    setProposal(null);
  }, [version.id, version.bindings]);

  const scalarGroups = useMemo(() => groupBy(catalog.scalars, (s) => s.group), [catalog]);
  const update = (slot: string, b: Binding | null) => {
    setBindings((cur) => [...cur.filter((x) => x.slot !== slot), ...(b ? [b] : [])]);
    setDirty(true);
  };

  /** « Relier automatiquement » : remplit l'état local comme un choix à la main (« Modifications non enregistrées ») ; rien n'est enregistré. */
  const linkByName = () => {
    const r = autoBind(version.slots, bindings, catalog.scalars);
    setProposal(r);
    if (r.linked.length > 0) {
      setBindings(r.bindings);
      setDirty(true);
    }
  };

  const applySuggestion = (i: BindingIssue) => {
    const b = bindings.find((x) => x.slot === i.slot);
    if (!b || !i.suggestion) return;
    if (b.kind === 'scalar' && i.suggestion.source) update(b.slot, { ...b, source: i.suggestion.source, label: catalog.scalars.find((s) => s.source === i.suggestion!.source)?.label ?? b.label });
    if (b.kind === 'list' && i.suggestion.typeKey) update(b.slot, { ...b, typeKey: i.suggestion.typeKey, label: i.suggestion.label });
    if (b.kind === 'list' && i.suggestion.column && i.suggestion.source) {
      update(b.slot, { ...b, columns: b.columns.map((c) => (c.column === i.suggestion!.column ? { ...c, source: i.suggestion!.source!, label: i.suggestion!.label } : c)) });
    }
  };

  const scalarSelect = (s: TemplateSlot) => {
    const b = bindings.find((x) => x.slot === s.slot);
    const value = b?.kind === 'scalar' ? b.source : NONE;
    const known = catalog.scalars.some((x) => x.source === value);
    return (
      <select
        id={`documents-bind-${s.slot}`}
        value={value}
        disabled={!editable}
        onChange={(e) => {
          const opt = catalog.scalars.find((x) => x.source === e.target.value);
          update(s.slot, opt ? { slot: s.slot, kind: 'scalar', source: opt.source, label: opt.label } : null);
        }}
      >
        <option value={NONE}>— Non relié —</option>
        {!known && value !== NONE && <option value={value}>{b?.label ?? value} (introuvable dans la méthode)</option>}
        {scalarGroups.map(([group, opts]) => (
          <optgroup key={group} label={group}>
            {opts.map((o) => (
              <option key={o.source} value={o.source}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    );
  };

  const listEditor = (s: TemplateSlot) => {
    const b = bindings.find((x) => x.slot === s.slot);
    const lb = b?.kind === 'list' ? b : null;
    const listOpt = catalog.lists.find((l) => l.typeKey === lb?.typeKey);
    const setList = (typeKey: string, filter: ListFilter) => {
      const opt = catalog.lists.find((l) => l.typeKey === typeKey);
      if (!opt) return update(s.slot, null);
      const keep = lb?.typeKey === typeKey ? lb.columns : [];
      update(s.slot, { slot: s.slot, kind: 'list', typeKey, label: opt.label, filter, columns: keep });
    };
    return (
      <div className="documents-list-binding">
        <div className="documents-inline">
          <FormField label={`Objets listés pour « ${s.slot} »`} htmlFor={`documents-bind-${s.slot}`}>
            <select id={`documents-bind-${s.slot}`} value={lb?.typeKey ?? NONE} disabled={!editable} onChange={(e) => setList(e.target.value, lb?.filter ?? 'all')}>
              <option value={NONE}>— Non relié —</option>
              {lb && !listOpt && <option value={lb.typeKey}>{lb.label} (introuvable dans la méthode)</option>}
              {catalog.lists.map((l) => (
                <option key={l.typeKey} value={l.typeKey}>
                  {l.label}
                </option>
              ))}
            </select>
          </FormField>
          {lb && (
            <FormField label="Filtre" htmlFor={`documents-filter-${s.slot}`}>
              <select id={`documents-filter-${s.slot}`} value={lb.filter} disabled={!editable} onChange={(e) => setList(lb.typeKey, e.target.value as ListFilter)}>
                {LIST_FILTERS.map((f) => (
                  <option key={f} value={f}>
                    {FILTER_LABELS[f]}
                  </option>
                ))}
              </select>
            </FormField>
          )}
        </div>
        {lb && (
          <table className="table documents-columns">
            <caption className="sr-only">Colonnes de la liste {s.slot}</caption>
            <thead>
              <tr>
                <th scope="col">Colonne du modèle</th>
                <th scope="col">Donnée</th>
              </tr>
            </thead>
            <tbody>
              {s.columns.map((col) => {
                const c = lb.columns.find((x) => x.column === col);
                const id = `documents-col-${s.slot}-${col}`;
                return (
                  <tr key={col}>
                    <td>
                      <label htmlFor={id}>
                        <code>{`{{${s.slot}.${col}}}`}</code>
                      </label>
                    </td>
                    <td>
                      <select
                        id={id}
                        value={c?.source ?? NONE}
                        disabled={!editable}
                        onChange={(e) => {
                          const opt = listOpt?.columns.find((x) => x.source === e.target.value);
                          const others = lb.columns.filter((x) => x.column !== col);
                          update(s.slot, { ...lb, columns: opt ? [...others, { column: col, source: opt.source, label: opt.label }] : others });
                        }}
                      >
                        <option value={NONE}>— Non reliée —</option>
                        {c && !listOpt?.columns.some((x) => x.source === c.source) && <option value={c.source}>{c.label} (introuvable)</option>}
                        {(listOpt?.columns ?? []).map((o) => (
                          <option key={o.source} value={o.source}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    );
  };

  /** Contrôle du champ du document auquel l'emplacement est relié (affichage seulement : il se règle dans Méthodes). */
  const fieldLine = (slot: string) => {
    const b = bindings.find((x) => x.slot === slot);
    const key = b?.kind === 'scalar' ? /^doc\.fields\.(.+)$/.exec(b.source)?.[1] : undefined;
    const def = key ? docFields.find((f) => f.key === key) : undefined;
    return def ? (
      <p className="small muted" data-field-control={def.key}>
        {controlSummary(describeField(def))}
      </p>
    ) : null;
  };

  const generalIssues = issues.filter((i) => i.slot === null || !version.slots.some((s) => s.slot === i.slot));
  return (
    <section className="documents-block" aria-labelledby={`documents-bindings-${version.id}`}>
      <h3 id={`documents-bindings-${version.id}`}>Correspondances (version {version.version})</h3>
      <ErrorBanner error={error} />
      {!editable && <p className="muted small">Version publiée : ses correspondances sont figées. Importez une nouvelle version pour les modifier.</p>}
      <IssueList issues={generalIssues} editable={editable} onApply={applySuggestion} />
      {editable && version.slots.some((s) => s.kind === 'scalar') && (
        <div className="documents-actions">
          <Button onClick={linkByName} data-auto-bind-button="true">
            Relier automatiquement les champs de même nom
          </Button>
        </div>
      )}
      {proposal && <AutoBindSummary result={proposal} />}
      {version.slots.length === 0 ? (
        <p className="muted">Aucun emplacement détecté dans ce fichier. Ajoutez par exemple {'{{objectif}}'} dans le document (Word ou LibreOffice).</p>
      ) : (
        <ul className="documents-slots">
          {version.slots.map((s) => (
            <li key={s.slot} className="documents-slot" data-slot={s.slot}>
              <div className="documents-slot-head">
                <code>{s.kind === 'list' ? `{{${s.slot}.…}}` : `{{${s.slot}}}`}</code>
                <Badge tone="neutral">{s.kind === 'list' ? 'Liste (ligne de tableau répétée)' : 'Valeur'}</Badge>
                {s.occurrences > 1 && <span className="muted small">{s.occurrences} occurrences</span>}
              </div>
              {s.kind === 'scalar' ? (
                <>
                  <FormField label={`Donnée pour « ${s.slot} »`} htmlFor={`documents-bind-${s.slot}`}>
                    {scalarSelect(s)}
                  </FormField>
                  {fieldLine(s.slot)}
                </>
              ) : (
                listEditor(s)
              )}
              <IssueList issues={issues.filter((i) => i.slot === s.slot)} editable={editable} onApply={applySuggestion} />
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <div className="documents-actions">
          <Button
            variant="primary"
            disabled={busy || !dirty}
            onClick={async () => {
              if (await run(() => call('documents.setBindings', { versionId: version.id, bindings }), 'Correspondances enregistrées')) {
                setDirty(false);
                onSaved();
              }
            }}
          >
            Enregistrer les correspondances
          </Button>
          {dirty && <span className="documents-dirty small">Modifications non enregistrées</span>}
        </div>
      )}
    </section>
  );
}

function PreviewPanel({ version, associated }: { version: TemplateVersion; associated: boolean }) {
  const [projectId, setProjectId] = useState('');
  const projects = useQuery(() => call('projects.list'), []);
  const preview = useQuery(() => call('documents.previewTemplate', { versionId: version.id, ...(projectId ? { projectId } : {}) }), [version.id, projectId, version.bindings]);
  const p = preview.data;
  return (
    <section className="documents-block" aria-labelledby={`documents-preview-${version.id}`}>
      <h3 id={`documents-preview-${version.id}`}>Aperçu</h3>
      <FormField label="Données de l’aperçu" htmlFor={`documents-preview-source-${version.id}`}>
        <select id={`documents-preview-source-${version.id}`} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">Données d’exemple (libellés des sources)</option>
          {(associated ? (projects.data ?? []) : []).map((pr) => (
            <option key={pr.id} value={pr.id}>
              Projet « {pr.name} »
            </option>
          ))}
        </select>
      </FormField>
      <ErrorBanner error={preview.error} />
      {!p && preview.loading && <Spinner />}
      {p && (
        <>
          {p.report.missing.length > 0 && (
            <div className="banner banner-warning" role="status">
              {p.report.missing.length} valeur(s) absente(s) signalée(s) dans le document : {p.report.missing.map((m) => m.label).join(', ')}.
            </div>
          )}
          <div className="documents-preview" aria-label="Texte du document rendu">
            {p.paragraphs.map((t, i) => (
              <p key={i}>{t || ' '}</p>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

type CopyTarget = 'same' | 'none' | 'other' | 'library';

function CopyDialog({ t, versionId, onClose, onCopied }: { t: TemplateDetail; versionId: string; onClose: () => void; onCopied: (id: string) => void }) {
  const [name, setName] = useState(`${t.name} (copie)`);
  const [target, setTarget] = useState<CopyTarget>(t.methodKey ? 'same' : 'none');
  const [other, setOther] = useState<Association | null>(null);
  const [anonymize, setAnonymize] = useState(false);
  const { run, error, busy } = useRunner();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(
      () =>
        call('documents.copyTemplate', {
          templateId: t.id,
          versionId,
          name,
          anonymize,
          ...(target === 'none' ? { detach: true } : {}),
          ...(target === 'library' ? { library: true } : {}),
          ...(target === 'other' && other ? { methodKey: other.methodKey, typeKey: other.typeKey } : {}),
        }),
      (c) => `Copie créée : ${c.name}`,
    );
    if (r) onCopied(r.id);
  };
  return (
    <Modal
      title="Copier le modèle"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="documents-copy" disabled={busy || !name.trim() || (target === 'other' && !other?.typeKey)}>
            Copier
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="documents-copy" onSubmit={submit}>
        <FormField label="Nom de la copie" htmlFor="documents-copy-name" required hint="L’original, ses versions et les documents déjà générés restent inchangés.">
          <input id="documents-copy-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
        </FormField>
        <fieldset className="documents-choice">
          <legend>Rattachement de la copie</legend>
          {t.methodKey && (
            <label className="checkbox">
              <input type="radio" name="documents-copy-target" checked={target === 'same'} onChange={() => setTarget('same')} /> Même rattachement
              (correspondances reprises)
            </label>
          )}
          <label className="checkbox">
            <input type="radio" name="documents-copy-target" checked={target === 'none'} onChange={() => setTarget('none')} /> Sans rattachement (à associer
            plus tard)
          </label>
          <label className="checkbox">
            <input type="radio" name="documents-copy-target" checked={target === 'other'} onChange={() => setTarget('other')} /> Une autre méthode ou un autre
            type
          </label>
          <label className="checkbox">
            <input type="radio" name="documents-copy-target" checked={target === 'library'} onChange={() => setTarget('library')} /> Bibliothèque générique de
            l’espace (sans rattachement, métadonnées identifiantes retirées de la copie)
          </label>
        </fieldset>
        {target === 'other' && <AssociationFields idPrefix="documents-copy" value={other} onChange={setOther} allowNone={false} />}
        {target !== 'library' && (
          <label className="checkbox">
            <input type="checkbox" checked={anonymize} onChange={(e) => setAnonymize(e.target.checked)} /> Retirer les métadonnées identifiantes de la copie
          </label>
        )}
        {(target === 'library' || anonymize) && (
          <p className="documents-note documents-review small" role="note" data-content-review="true">
            {CONTENT_REVIEW_WARNING}
          </p>
        )}
        <ContentReviewDetails load={() => call('documents.reviewTemplate', { versionId })} />
        {/* La copie est un nouveau modèle de l'espace : avertir avant diffusion (D-49) ; les métadonnées gardées voyagent avec elle. */}
        <DiffusionNotice shared={!!t.shared} keepsIdentifying={target !== 'library' && !anonymize} identifying={[]} />
      </form>
    </Modal>
  );
}

function AssociatePanel({ t }: { t: TemplateDetail }) {
  const [value, setValue] = useState<Association | null>(null);
  const { run, error, busy } = useRunner();
  return (
    <section className="documents-block" aria-labelledby="documents-associate-title">
      <h3 id="documents-associate-title">Association</h3>
      <p className="small">
        Ce modèle n’est associé à aucune méthode : il est conservé tel quel. Associez-le quand vous le décidez pour relier ses
        emplacements aux données, le publier et générer des documents.
      </p>
      <ErrorBanner error={error} />
      <AssociationFields idPrefix="documents-associate" value={value} onChange={setValue} allowNone={false} />
      <Button
        variant="primary"
        disabled={busy || !value?.typeKey}
        onClick={() => value && void run(() => call('documents.associateTemplate', { templateId: t.id, methodKey: value.methodKey, typeKey: value.typeKey }), 'Modèle associé')}
      >
        Associer
      </Button>
    </section>
  );
}

export function TemplateView({ templateId, onCopied }: { templateId: string; onCopied?: (id: string) => void }) {
  const detail = useQuery(() => call('documents.getTemplate', { templateId }), [templateId], concernsDocuments(null));
  const t: TemplateDetail | undefined = detail.data;
  const [versionId, setVersionId] = useState<string | null>(null);
  const [newVersionPath, setNewVersionPath] = useState('');
  // Dernier fichier proposé comme nouvelle version : réutilisé si son contenu actif est accepté (écart EC-31).
  const [lastVersionPath, setLastVersionPath] = useState('');
  const [copying, setCopying] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // D-SD-6 A : version à macros ajoutée par un autre membre de l'équipe, ouverte après un avertissement la première fois sur ce poste.
  const access = useQuery(() => call('access.status'), [], () => false);
  const [macroAsk, setMacroAsk] = useState<TemplateVersion | null>(null);
  const runner = useRunner();
  const { run, error, busy } = runner;
  const version = t?.versions.find((v) => v.id === versionId) ?? t?.versions[t.versions.length - 1];
  const catalog = useQuery(
    () => (t?.methodKey && t.typeKey ? call('documents.sources', { methodKey: t.methodKey, typeKey: t.typeKey }) : Promise.resolve(null)),
    [t?.methodKey, t?.typeKey],
  );
  const validation = useQuery(() => (version ? call('documents.validateBindings', { versionId: version.id }) : Promise.resolve(null)), [version?.id, version?.bindings], concernsDocuments(null));

  if (detail.error) return <ErrorBanner error={detail.error} />;
  if (!t || !version) return <Spinner />;
  const editable = version.status === 'draft' && !t.archived;
  const v = validation.data;
  const errors = v?.issues.filter((i) => i.severity === 'error') ?? [];

  const importVersion = async (acceptActiveContent = false) => {
    let path = acceptActiveContent ? lastVersionPath : newVersionPath;
    if (!path) {
      const chosen = await run(() => call('shell.chooseFile', { title: 'Nouvelle version du modèle', filters: TEMPLATE_FILTERS }));
      if (!chosen) return;
      path = chosen;
    }
    setLastVersionPath(path);
    const r = await run(
      () => call('documents.importTemplateVersion', { templateId: t.id, sourcePath: path, ...(acceptActiveContent ? { acceptActiveContent: true } : {}) }),
      (d) => `Version ${d.versions.at(-1)!.version} importée (brouillon)`,
    );
    if (r) {
      setNewVersionPath('');
      setVersionId(r.versions.at(-1)!.id);
    }
  };
  const consult = async (tv: TemplateVersion) => {
    const team = !!access.data?.team;
    if (templateNeedsMacroWarning({ team, me: team ? access.data?.currentAccount?.name : undefined, createdBy: tv.createdBy, fileName: tv.fileName, notices: tv.notices, acknowledged: macroAcknowledged(tv.id) })) {
      setMacroAsk(tv);
      return;
    }
    await run(() => call('shell.openPath', { path: tv.absolutePath }));
  };
  // Refus pour contenu actif : liste des constats et confirmation explicite.
  const refusedActive = (error?.details as { activeContent?: unknown } | undefined)?.activeContent;
  const activeItems = Array.isArray(refusedActive) ? (refusedActive as string[]) : null;

  return (
    <article className="documents-template" data-template={t.name}>
      <header className="documents-header">
        <div>
          <h2>{t.name}</h2>
          <div className="project-meta">
            <span>{t.methodKey ? `${t.typeLabel ?? t.typeKey} · méthode ${t.methodName ?? t.methodKey}` : 'Sans rattachement'}</span>
            {t.origin === 'library' && <Badge tone="info">Bibliothèque générique ({t.originRef})</Badge>}
            {t.origin === 'copy' && <Badge tone="neutral">Copie de « {t.originRef} »</Badge>}
            {t.scope === 'library' && <Badge tone="info">Bibliothèque générique de l’espace</Badge>}
            <SharedBadge shared={t.shared} />
            {t.publishedVersion !== null ? <Badge tone="success">Publiée v{t.publishedVersion}</Badge> : <Badge tone="warning">Non publiée</Badge>}
            {t.archived && <Badge tone="muted">Archivé</Badge>}
          </div>
          {t.description && <p className="muted">{t.description}</p>}
        </div>
        <div className="documents-actions">
          <Button onClick={() => setCopying(true)}>Copier…</Button>
          <RenameTemplate t={t} runner={runner} />
          {t.methodKey && t.publishedVersion === null && t.draftVersion !== null && (
            <Button onClick={() => void run(() => call('documents.dissociateTemplate', { templateId: t.id }), 'Rattachement retiré (modèle conservé)')}>Dissocier</Button>
          )}
          <Button onClick={() => void run(() => call('documents.updateTemplate', { templateId: t.id, archived: !t.archived }), t.archived ? 'Modèle restauré' : 'Modèle archivé')}>
            {t.archived ? 'Restaurer' : 'Archiver'}
          </Button>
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
                  acknowledgeMacros(macroAsk.id);
                  const asked = macroAsk;
                  setMacroAsk(null);
                  await run(() => call('shell.openPath', { path: asked.absolutePath }));
                }}
              >
                Ouvrir quand même
              </Button>
            </>
          }
        >
          <p>
            La version {macroAsk.version} (« {macroAsk.fileName} ») de ce modèle a été ajoutée par {macroAsk.createdBy}. Elle contient des macros : Project OS ne les exécute jamais, mais l’éditeur de ce poste peut les exécuter à l’ouverture.
          </p>
          <p className="muted small">N’ouvrez ce fichier que si vous faites confiance à {macroAsk.createdBy}. Cet avertissement n’est donné qu’une fois pour cette version, sur ce poste.</p>
        </Modal>
      )}

      <section className="documents-block" aria-labelledby="documents-versions-title">
        <h3 id="documents-versions-title">Versions du modèle</h3>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Version</th>
              <th scope="col">Statut</th>
              <th scope="col">Fichier</th>
              <th scope="col">Importée</th>
              <th scope="col">Publiée</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {t.versions.map((tv) => (
              <tr key={tv.id} aria-current={tv.id === version.id ? 'true' : undefined} data-version={tv.version}>
                <td>v{tv.version}</td>
                <td>{tv.status === 'published' ? <Badge tone="success">Publiée</Badge> : <Badge tone="info">Brouillon</Badge>}</td>
                <td>
                  {tv.fileName} <span className="muted small">({formatSize(tv.size)})</span>
                </td>
                <td className="small">
                  {formatDateTime(tv.createdAt)} — {tv.createdBy}
                </td>
                <td className="small">{tv.publishedAt ? `${formatDateTime(tv.publishedAt)} — ${tv.publishedBy} (méthode ${tv.validatedMethodVersion})` : '—'}</td>
                <td className="nowrap">
                  <Button size="sm" onClick={() => setVersionId(tv.id)} disabled={tv.id === version.id} aria-label={`Afficher la version ${tv.version}`}>
                    Afficher
                  </Button>{' '}
                  <Button size="sm" onClick={() => void consult(tv)} aria-label={`Consulter le fichier de la version ${tv.version}`}>
                    Consulter
                  </Button>{' '}
                  <RecoverFileButton version={tv} runner={runner} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {t.versions.some((tv) => tv.status === 'draft') && <DraftConsultNote />}
        {!t.archived && t.draftVersion === null && <ConnectionNote shared={t.shared} />}
        {!t.archived && t.draftVersion === null && <DiffusionNotice shared={!!t.shared} keepsIdentifying={false} identifying={[]} />}
        {!t.archived && t.draftVersion === null && (
          <div className="documents-inline">
            <FormField label="Nouvelle version (fichier du même format)" htmlFor="documents-new-version" hint="Les correspondances des emplacements conservés sont reprises.">
              <input id="documents-new-version" value={newVersionPath} onChange={(e) => setNewVersionPath(e.target.value)} placeholder="Chemin du fichier (ou Parcourir…)" />
            </FormField>
            <Button disabled={busy} onClick={() => void importVersion()}>
              {newVersionPath ? 'Importer la version' : 'Parcourir…'}
            </Button>
          </div>
        )}
        {activeItems && (
          <div className="documents-note documents-active" role="alert" data-import-active="true">
            <strong>Contenu actif détecté dans ce fichier.</strong> L’application ne l’exécute jamais, mais le logiciel qui les ouvre pourrait le faire
            à l’ouverture des documents produits :
            <ul>
              {activeItems.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
            <Button disabled={busy} onClick={() => void importVersion(true)}>
              Je connais l’origine de ce fichier : importer avec son contenu actif
            </Button>
          </div>
        )}
      </section>

      {version.notices.length > 0 && (
        <div className="banner banner-warning" role="status" data-notices="true">
          <strong>À vérifier dans ce fichier</strong>
          <ul>
            {version.notices.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      {version.problems.length > 0 && (
        <div className="banner banner-error" role="alert">
          <strong>Problèmes dans le fichier modèle</strong>
          <ul>
            {version.problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {t.catalogNotices.length > 0 && (
        <div className="banner banner-warning" role="status" data-catalog-notices="true">
          <strong>Évolution du catalogue</strong> (information : rien n’a été retiré ni modifié)
          <ul>
            {t.catalogNotices.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}
      {!t.methodKey && !t.archived && t.scope === 'private' && <AssociatePanel t={t} />}
      {t.scope === 'library' && (
        <p className="documents-note small" role="note">
          Modèle de la bibliothèque générique de l’espace : sans rattachement, métadonnées identifiantes retirées. Ce retrait ne rend pas le
          modèle anonyme : relisez son contenu visible (texte, noms, logos, images) avant de le partager. Copiez-le pour l’adapter et
          l’associer à une méthode.
        </p>
      )}
      {catalog.error && <ErrorBanner error={catalog.error} />}
      {t.methodKey &&
        (catalog.data ? <BindingsEditor t={t} version={version} catalog={catalog.data} issues={v?.issues ?? []} editable={editable} onSaved={() => validation.reload()} /> : <Spinner />)}
      <FieldControlsPanel t={t} version={version} draftMethodVersion={catalog.data?.methodVersion} />

      <section className="documents-block" aria-labelledby="documents-validation-title">
        <h3 id="documents-validation-title">Validation</h3>
        {v && !t.methodKey && <p role="status">Publication possible après rattachement à une méthode.</p>}
        {v && t.methodKey && (
          <p role="status" className={v.valid ? 'documents-ok' : 'documents-ko'}>
            {v.valid
              ? `Toutes les correspondances sont valides pour la méthode ${v.methodKey} ${v.methodVersion}.`
              : `${errors.length} problème(s) bloquant(s) avec la méthode ${v.methodKey} ${v.methodVersion}.`}
          </p>
        )}
        {version.status === 'published' && v && !v.valid && (
          <p className="small">
            Cette version publiée n’est plus compatible avec la dernière version de la méthode : importez une nouvelle version du modèle
            et corrigez les correspondances avant de migrer les projets.
          </p>
        )}
        {editable && <ConnectionNote shared={t.shared} />}
        {editable && (
          <div className="documents-actions">
            <Button
              variant="primary"
              disabled={busy || !v?.valid}
              onClick={() => void run(() => call('documents.publishTemplateVersion', { versionId: version.id }), `Version ${version.version} publiée`)}
            >
              Publier la version {version.version}
            </Button>
            {t.versions.length > 1 ? (
              <Button variant="ghost" disabled={busy} onClick={() => void run(() => call('documents.discardTemplateDraft', { versionId: version.id }), 'Brouillon abandonné')}>
                Abandonner le brouillon
              </Button>
            ) : (
              <>
                <ReplaceDraftFile t={t} draft={version} runner={runner} onReplaced={(id) => onCopied?.(id)} />
                <Button variant="ghost" disabled={busy} onClick={() => setConfirmDelete(true)}>
                  Supprimer ce modèle…
                </Button>
              </>
            )}
          </div>
        )}
        {editable && t.versions.length > 1 && <DraftCorrectionAdvice version={version.version} />}
      </section>

      <PreviewPanel version={version} associated={!!t.methodKey} />
      {copying && (
        <CopyDialog
          t={t}
          versionId={version.id}
          onClose={() => setCopying(false)}
          onCopied={(id) => {
            setCopying(false);
            onCopied?.(id);
          }}
        />
      )}
      {confirmDelete && (
        <Modal
          title="Supprimer ce modèle ?"
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <Button onClick={() => setConfirmDelete(false)}>Conserver</Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={async () => {
                  setConfirmDelete(false);
                  await run(() => call('documents.discardTemplateDraft', { versionId: version.id }), 'Modèle supprimé');
                }}
              >
                Supprimer définitivement
              </Button>
            </>
          }
        >
          <p>
            « {t.name} » n’a jamais été publié : aucun document n’en dépend. Sa suppression est définitive (aucune suppression n’est
            faite automatiquement). Pour le retirer de la liste sans le perdre, préférez « Archiver ».
          </p>
        </Modal>
      )}
    </article>
  );
}
