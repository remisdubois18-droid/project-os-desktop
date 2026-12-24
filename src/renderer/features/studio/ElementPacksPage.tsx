/**
 * Bibliothèque des packs d'éléments de l'espace (UC-13, EC-39, ADR G-2), ouverte depuis la page « Méthodes » (audit US-020 : un seul
 * lieu pour les packs, ceux de méthode comme ceux d'éléments ; plus de rubrique « Packs d'éléments » dans le menu) : créer un pack depuis des éléments d'une
 * méthode, l'exporter, inspecter un fichier, l'importer **par copie** (jamais de remplacement), comparer deux versions
 * d'une même clé, voir la situation des modèles référencés (aucune association automatique).
 */
import { useMemo, useState, type FormEvent } from 'react';
import type { PackFilePreview, PackSummary, TemplateRefResolution } from '../../../core/contracts/api/packs';
import { KEY_PATTERN, SEMVER_PATTERN } from '../../../core/contracts/method';
import { compareSemver } from '../../../core/domain/semver';
import { compareContents } from '../../../core/packs/elements';
import { uniqueKey } from '../../../core/studio/editing';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { ShortText } from '../../components/short-text';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { statutsSansPrefixe } from '../../components/text';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';
import { FileChoice } from '../../components/file-choice';
import './element-packs.css';

const FILTERS = [{ name: 'Éléments réutilisables Project OS', extensions: ['json'] }];

async function browse(): Promise<string | null> {
  return call('shell.chooseFile', { title: 'Choisir un ensemble d’éléments réutilisables', filters: FILTERS });
}

/** Situation des modèles référencés : trouvé (empreinte identique) ou absent, avec les modèles de même nom proposés. */
export function TemplateRefs({ resolutions, failed }: { resolutions: TemplateRefResolution[] | undefined; failed: boolean }) {
  if (!resolutions && failed) return <p className="muted small">Les modèles référencés n’ont pas pu être lus.</p>;
  if (!resolutions) return <Spinner label="Recherche des modèles référencés…" />;
  if (resolutions.length === 0) return <p className="muted small">Aucun modèle documentaire référencé.</p>;
  return (
    <ul className="packs-refs" aria-label="Modèles référencés">
      {resolutions.map((r) => (
        <li key={r.ref.sha256} data-ref={r.ref.name}>
          <strong>{r.ref.name}</strong> <span className="muted small">({r.ref.format})</span> —{' '}
          {r.match ? (
            <>
              <Badge tone="success">Présent</Badge> modèle « {r.match.templateName} » v{r.match.version} (code de contrôle identique)
            </>
          ) : (
            <>
              <Badge tone="warning">Modèle absent</Badge> aucun modèle de l’Espace de travail n’a ce code de contrôle. Aucun fichier n’est transporté par un ensemble.
              {r.sameName.length > 0 && (
                <span>
                  {' '}
                  Modèles de même nom, à associer vous-même si vous le jugez utile (section « Modèles de documents ») :{' '}
                  {r.sameName.map((c) => `« ${c.templateName} » v${c.version}`).join(', ')}.
                </span>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Case « Statuts … » du choix des éléments d’un pack. */
export function PackWorkflowChoice({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="checkbox">
      <input type="checkbox" checked={checked} onChange={onChange} />
      Statuts {statutsSansPrefixe(label)}
    </label>
  );
}

/** Ligne « Statuts : … » du détail d’un pack. */
export function PackWorkflowsLine({ labels }: { labels: string[] }) {
  return <li>Statuts : {labels.map(statutsSansPrefixe).join(', ') || 'aucun'}</li>;
}

function CreateDialog({ packs, onClose }: { packs: PackSummary[]; onClose: () => void }) {
  const toast = useToast();
  const methods = useQuery(() => call('methods.list', { includeDrafts: true }), [], exceptProjectContent);
  const templates = useQuery(() => call('documents.listTemplates', { includeArchived: false }), [], exceptProjectContent);
  const profile = useQuery(() => call('profile.get', undefined), [], exceptProjectContent);
  const [method, setMethod] = useState('');
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [version, setVersion] = useState('1.0.0');
  const [description, setDescription] = useState('');
  const [author, setAuthor] = useState<string | null>(null);
  const [workflows, setWorkflows] = useState<string[]>([]);
  const [forms, setForms] = useState<string[]>([]);
  const [refs, setRefs] = useState<string[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [mKey = '', mVersion = ''] = method ? method.split('@') : [];
  const record = useQuery(() => (mKey ? call('methods.get', { key: mKey, version: mVersion! }) : Promise.resolve(null)), [mKey, mVersion], exceptProjectContent);
  // `useQuery` garde la méthode précédente pendant la lecture ou après un échec : elle ne vaut pas pour le choix en cours.
  const def = record.data?.key === mKey && record.data?.version === mVersion ? record.data.definition : undefined;
  const effectiveKey = keyTouched ? key : name.trim() ? uniqueKey(name, []) : '';
  const existing = packs.filter((p) => p.key === effectiveKey).map((p) => p.version);
  const toggle = (list: string[], set: (v: string[]) => void, k: string) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const valid = def && name.trim() && KEY_PATTERN.test(effectiveKey) && SEMVER_PATTERN.test(version) && workflows.length + forms.length + refs.length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      const r = await call('packs.create', {
        methodKey: mKey,
        methodVersion: mVersion!,
        key: effectiveKey,
        version,
        name: name.trim(),
        description,
        author: author ?? profile.data?.name ?? '',
        workflows,
        forms,
        templates: refs.map((templateId) => ({ templateId })),
      });
      toast.success(`Ensemble « ${r.name} » v${r.version} créé`);
      onClose();
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Créer un ensemble d’éléments réutilisables"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="packs-create-form" disabled={busy || !valid}>
            Créer l’ensemble
          </Button>
        </>
      }
    >
      <form id="packs-create-form" onSubmit={(e) => void submit(e)} className="packs-form">
        <ErrorBanner error={error} />
        <p className="muted">
          Un ensemble d’éléments réutilisables copie des jeux de statuts et des formulaires d’une méthode, et référence des modèles documentaires par leur code de contrôle. Il
          n’appartient à personne d’autre que vous et reste indépendant de la méthode d’origine.
        </p>
        <FormField label="Méthode d’origine" htmlFor="packs-method">
          <select
            id="packs-method"
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              setWorkflows([]);
              setForms([]);
            }}
          >
            <option value="">— choisir —</option>
            {(methods.data ?? []).map((m) => (
              <option key={`${m.key}@${m.version}`} value={`${m.key}@${m.version}`}>
                {m.name} ({m.version}{m.status === 'draft' ? ', brouillon' : ''})
              </option>
            ))}
          </select>
        </FormField>
        {def && (
          <div className="packs-choices">
            <fieldset>
              <legend>Statuts</legend>
              {def.workflows.length === 0 && <p className="muted small">Aucun jeu de statuts.</p>}
              {def.workflows.map((w) => (
                <PackWorkflowChoice key={w.key} label={w.label} checked={workflows.includes(w.key)} onChange={() => toggle(workflows, setWorkflows, w.key)} />
              ))}
            </fieldset>
            <fieldset>
              <legend>Formulaires (types organisés en sections)</legend>
              {def.objectTypes.map((t) => (
                <label key={t.key} className="checkbox">
                  <input type="checkbox" disabled={!t.form} checked={forms.includes(t.key)} onChange={() => toggle(forms, setForms, t.key)} />
                  Formulaire {t.label}
                  {!t.form && <span className="muted small"> (sans sections)</span>}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Modèles documentaires (références)</legend>
              {templates.data?.length === 0 && <p className="muted small">Aucun modèle dans l’Espace de travail.</p>}
              {(templates.data ?? []).map((t) => (
                <label key={t.id} className="checkbox">
                  <input type="checkbox" checked={refs.includes(t.id)} onChange={() => toggle(refs, setRefs, t.id)} />
                  Modèle {t.name}
                </label>
              ))}
            </fieldset>
          </div>
        )}
        <div className="packs-grid">
          <FormField label="Nom de l’ensemble" htmlFor="packs-name">
            <input id="packs-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField label="Nom court" htmlFor="packs-key" hint={existing.length ? `Versions déjà présentes : ${existing.join(', ')}` : 'Identifie les versions successives de l’ensemble.'}>
            <input
              id="packs-key"
              value={effectiveKey}
              maxLength={80}
              onChange={(e) => {
                setKeyTouched(true);
                setKey(e.target.value);
              }}
            />
          </FormField>
          <FormField label="Version" htmlFor="packs-version">
            <input id="packs-version" value={version} maxLength={32} onChange={(e) => setVersion(e.target.value)} />
          </FormField>
          <FormField label="Auteur (facultatif)" htmlFor="packs-author" hint="Texte libre, peut rester vide.">
            <input id="packs-author" value={author ?? profile.data?.name ?? ''} maxLength={200} onChange={(e) => setAuthor(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Description (facultatif)" htmlFor="packs-description">
          <textarea id="packs-description" rows={2} value={description} maxLength={2000} onChange={(e) => setDescription(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}

function ExportDialog({ pack, onClose }: { pack: PackSummary; onClose: () => void }) {
  const toast = useToast();
  const [path, setPath] = useState('');
  // Remplacement confirmé par la fenêtre du système (R-41) : il porte sur le nom choisi — un chemin retapé à la main
  // n'est jamais confirmé ; le service refuse alors (`CONFLICT`, message affiché) et rien n'est remplacé.
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await call('packs.export', { key: pack.key, version: pack.version, path: path.trim(), overwrite: confirmed });
      toast.success(`Ensemble exporté${r.replaced ? ' (fichier existant remplacé)' : ''} : ${r.path}`);
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Exporter « ${pack.name} » v${pack.version}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !path.trim()} onClick={() => void run()}>
            Exporter
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p className="muted">Le fichier contient les éléments, les références de modèles (sans leurs fichiers), l’auteur et le code de contrôle d’intégrité.</p>
      <FormField label="Fichier de destination" htmlFor="packs-export-path">
        <FileChoice
          id="packs-export-path"
          value={path}
          choose={async () => {
            const target = await call('shell.chooseSaveTarget', { title: 'Exporter l’ensemble d’éléments réutilisables', defaultPath: `${pack.key}-${pack.version}.json`, filters: FILTERS });
            if (!target) return null;
            setConfirmed(target.replaceConfirmed);
            return target.path;
          }}
          onChosen={setPath}
          onError={setError}
        />
      </FormField>
      {confirmed && <p className="banner banner-info">Le fichier choisi existe déjà : vous avez confirmé son remplacement.</p>}
    </Modal>
  );
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [path, setPath] = useState('');
  const [preview, setPreview] = useState<PackFilePreview | null>(null);
  const [targetKey, setTargetKey] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const read = async (chosen: string) => {
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const p = await call('packs.read', { path: chosen });
      setPreview(p);
      setTargetKey(p.suggestedKey ?? '');
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const run = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      const copy = preview.state === 'conflict';
      const r = await call('packs.import', { path: preview.path, checksum: preview.pack.checksum, ...(copy ? { targetKey } : {}) });
      toast.success(r.created ? `Ensemble « ${r.detail.name} » v${r.detail.version} importé` : 'Ensemble déjà présent : rien n’a changé');
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const p = preview?.pack;
  return (
    <Modal
      title="Importer un ensemble d’éléments réutilisables"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          {preview && preview.state !== 'identical' && (
            <Button variant="primary" disabled={busy || (preview.state === 'conflict' && !KEY_PATTERN.test(targetKey))} onClick={() => void run()}>
              {preview.state === 'conflict' ? 'Importer une copie' : 'Importer'}
            </Button>
          )}
        </>
      }
    >
      <ErrorBanner error={error} />
      <FormField label="Fichier de l’ensemble" htmlFor="packs-import-path" hint="Il est lu dès qu’il est choisi.">
        <FileChoice
          id="packs-import-path"
          value={path}
          disabled={busy}
          choose={browse}
          onChosen={(chosen) => {
            setPath(chosen);
            void read(chosen);
          }}
          onError={setError}
        />
      </FormField>
      {preview && p && (
        <section className="packs-preview" aria-label="Aperçu de l’ensemble d’éléments réutilisables">
          <h3>
            {p.name} <span className="muted">v{p.version}</span>
          </h3>
          <p className="small">
            Auteur : {p.author || '(non indiqué)'} · créé le {formatDateTime(p.createdAt)} · {p.software.name} {p.software.version}
          </p>
          {p.description && <ShortText text={p.description} />}
          <PackKey value={p.key} />
          <ul className="small">
            <PackWorkflowsLine labels={p.content.workflows.map((w) => w.workflow.label)} />
            <li>Formulaires : {p.content.forms.map((f) => f.label).join(', ') || 'aucun'}</li>
            <li>Modèles référencés : {p.content.templates.map((t) => t.name).join(', ') || 'aucun'} (références seulement, aucun fichier)</li>
          </ul>
          <p className={`banner ${preview.state === 'conflict' ? 'banner-warning' : 'banner-info'}`}>{preview.stateMessage}</p>
          {preview.installedVersions.length > 0 && <p className="small">Versions déjà présentes : {preview.installedVersions.join(', ')}.</p>}
          {preview.state === 'conflict' && (
            <FormField label="Nom court de la copie" htmlFor="packs-import-key">
              <input id="packs-import-key" value={targetKey} onChange={(e) => setTargetKey(e.target.value)} />
            </FormField>
          )}
        </section>
      )}
    </Modal>
  );
}

/** Nom court d'un ensemble, replié : il sert seulement à le reconnaître d'un fichier à l'autre (STU-12). */
function PackKey({ value }: { value: string }) {
  return (
    <details className="studio-details small">
      <summary>Détails techniques</summary>
      Nom court : <code className="packs-key">{value}</code>
    </details>
  );
}

function PackDetailPanel({ pack, all, onExport }: { pack: PackSummary; all: PackSummary[]; onExport: () => void }) {
  const detail = useQuery(() => call('packs.get', { key: pack.key, version: pack.version }), [pack.key, pack.version], exceptProjectContent);
  const refs = useQuery(() => call('packs.resolveTemplates', { key: pack.key, version: pack.version }), [pack.key, pack.version], exceptProjectContent);
  const previous = all.filter((p) => p.key === pack.key && compareSemver(p.version, pack.version) < 0).sort((a, b) => compareSemver(b.version, a.version))[0];
  const before = useQuery(() => (previous ? call('packs.get', { key: previous.key, version: previous.version }) : Promise.resolve(null)), [previous?.key, previous?.version], exceptProjectContent);
  const cmp = useMemo(() => (before.data && detail.data ? compareContents(before.data.content, detail.data.content) : null), [before.data, detail.data]);
  if (detail.error) return <ErrorBanner error={detail.error} />;
  if (!detail.data) return <Spinner />;
  const d = detail.data;
  return (
    <section className="packs-detail" aria-label={`Ensemble ${d.name} v${d.version}`}>
      <header className="packs-detail-header">
        <h2>
          {d.name} <span className="muted">v{d.version}</span>
        </h2>
        <Button onClick={onExport}>Exporter…</Button>
      </header>
      <p className="small">
        Auteur : {d.author || '(non indiqué)'} · {d.origin === 'created' ? 'créé' : d.source ? `importé par l’extension « ${d.source.extensionId} » version ${d.source.extensionVersion}` : 'importé'} le {formatDateTime(d.addedAt)} par{' '}
        {d.addedBy} · code de contrôle <code className="packs-key">{d.checksum.slice(0, 12)}…</code>
      </p>
      {d.description && <ShortText text={d.description} />}
      <PackKey value={d.key} />
      <h3>Statuts</h3>
      {d.content.workflows.length === 0 ? (
        <p className="muted small">Aucun.</p>
      ) : (
        <ul>
          {d.content.workflows.map((w) => (
            <li key={w.workflow.key}>
              <strong>{w.workflow.label}</strong> : {w.workflow.states.map((s) => s.label).join(' → ')}
              {w.fields.length > 0 && <span className="muted small"> (champs supposés : {w.fields.map((f) => f.label).join(', ')})</span>}
            </li>
          ))}
        </ul>
      )}
      <h3>Formulaires</h3>
      {d.content.forms.length === 0 ? (
        <p className="muted small">Aucun.</p>
      ) : (
        <ul>
          {d.content.forms.map((f) => (
            <li key={f.key}>
              <strong>{f.label}</strong> : {f.form.sections.map((s) => `${s.label} (${s.fields.map((k) => f.fields.find((x) => x.key === k)?.label ?? k).join(', ')})`).join(' ; ')}
            </li>
          ))}
        </ul>
      )}
      <h3>Modèles référencés</h3>
      <TemplateRefs resolutions={refs.data} failed={refs.failed} />
      {previous && (
        <>
          <h3>Par rapport à la version {previous.version}</h3>
          {!cmp ? (
            before.failed ? null : <Spinner />
          ) : cmp.added.length + cmp.removed.length + cmp.changed.length === 0 ? (
            <p className="muted small">Contenu identique.</p>
          ) : (
            <ul className="packs-compare" aria-label={`Différences avec la version ${previous.version}`}>
              {cmp.added.map((x) => <li key={`a${x}`}>Ajouté : {x}</li>)}
              {cmp.removed.map((x) => <li key={`r${x}`}>Retiré : {x}</li>)}
              {cmp.changed.map((x) => <li key={`c${x}`}>Modifié : {x}</li>)}
            </ul>
          )}
          <p className="muted small">Les deux versions restent dans la bibliothèque ; rien n’est appliqué aux méthodes sans votre choix dans Méthodes.</p>
        </>
      )}
    </section>
  );
}

export function ElementPacksPage({ onBack }: { onBack: () => void }) {
  const packs = useQuery(() => call('packs.list'), [], exceptProjectContent);
  const [dialog, setDialog] = useState<'create' | 'import' | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState<PackSummary | null>(null);
  const list = packs.data ?? [];
  const current = list.find((p) => `${p.key}@${p.version}` === selected) ?? list[0];
  return (
    <div className="page packs-page">
      <header className="page-header">
        <div>
          <h1>Éléments réutilisables</h1>
          <p className="muted">Jeux de statuts et formulaires réutilisables, partagés par fichier ; insérés par copie dans le brouillon d’une méthode.</p>
        </div>
        <div className="create-group">
          <Button onClick={onBack}>Retour aux méthodes</Button>
          <Button onClick={() => setDialog('import')}>Importer un ensemble…</Button>
          <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setDialog('create')}>
            Créer un ensemble…
          </Button>
        </div>
      </header>
      <ErrorBanner error={packs.error} />
      {packs.loading && !packs.data ? (
        <Spinner />
      ) : !packs.data ? null : list.length === 0 ? (
        <EmptyState title="Aucun ensemble d’éléments réutilisables">Créez un ensemble depuis une méthode, ou importez le fichier d’un ensemble reçu.</EmptyState>
      ) : (
        <div className="packs-split">
          <table className="table packs-table">
            <caption className="sr-only">Éléments réutilisables de l’Espace de travail</caption>
            <thead>
              <tr>
                <th scope="col">Ensemble</th>
                <th scope="col">Version</th>
                <th scope="col">Contenu</th>
                <th scope="col">Origine</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const id = `${p.key}@${p.version}`;
                return (
                  <tr key={id} data-pack={id} className={current && id === `${current.key}@${current.version}` ? 'packs-selected' : ''}>
                    <td>
                      <button type="button" className="link-button" onClick={() => setSelected(id)}>
                        {p.name}
                      </button>
                    </td>
                    <td>{p.version}</td>
                    <td className="small">
                      {plural(p.counts.workflows, 'jeu de statuts', 'jeux de statuts')}, {plural(p.counts.forms, 'formulaire', 'formulaires')}, {plural(p.counts.templates, 'modèle', 'modèles')}
                    </td>
                    <td>{p.origin === 'created' ? 'Créé ici' : p.source ? `Extension « ${p.source.extensionId} »` : 'Importé'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {current && <PackDetailPanel pack={current} all={list} onExport={() => setExporting(current)} />}
        </div>
      )}
      {dialog === 'create' && <CreateDialog packs={list} onClose={() => setDialog(null)} />}
      {dialog === 'import' && <ImportDialog onClose={() => setDialog(null)} />}
      {exporting && <ExportDialog pack={exporting} onClose={() => setExporting(null)} />}
    </div>
  );
}
