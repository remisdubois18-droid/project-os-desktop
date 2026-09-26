/** Section « Modèles de documents » (UC-23, UC-24) : import, liste, modèle sélectionné. */
import { useEffect, useState, type FormEvent } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { compareSemver } from '../../../core/domain/semver';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { concernsDocuments, DOCX_FILTERS, useRunner } from './common';
import { TemplateView } from './TemplateView';

/** Dernière version publiée de chaque méthode de l'espace. */
function useLatestMethods() {
  return useQuery(async () => {
    const all = await call('methods.list');
    const latest = new Map<string, (typeof all)[number]>();
    for (const m of all.filter((x) => x.status === 'published')) {
      const cur = latest.get(m.key);
      if (!cur || compareSemver(m.version, cur.version) > 0) latest.set(m.key, m);
    }
    return [...latest.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, []);
}

function ImportDialog({ onClose, onImported }: { onClose: () => void; onImported: (id: string) => void }) {
  const methods = useLatestMethods();
  const [path, setPath] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [methodKey, setMethodKey] = useState('');
  const [def, setDef] = useState<MethodDefinition | null>(null);
  const [typeKey, setTypeKey] = useState('');
  const { run, error, busy } = useRunner();
  const method = methods.data?.find((m) => m.key === methodKey);

  useEffect(() => {
    if (!methodKey && methods.data?.length) {
      const withDocs = methods.data.find((m) => m.key !== 'builtin.blank') ?? methods.data[0]!;
      setMethodKey(withDocs.key);
    }
  }, [methods.data, methodKey]);

  useEffect(() => {
    setDef(null);
    if (!method) return;
    let alive = true;
    void call('methods.get', { key: method.key, version: method.version }).then((r) => {
      if (!alive) return;
      setDef(r.definition);
      setTypeKey(typesWithTrait(r.definition, 'document')[0]?.key ?? '');
    });
    return () => {
      alive = false;
    };
  }, [method?.key, method?.version]);

  const docTypes = def ? typesWithTrait(def, 'document') : [];

  const browse = async () => {
    const chosen = await run(() => call('shell.chooseFile', { title: 'Choisir un modèle de document', filters: DOCX_FILTERS }));
    if (chosen) {
      setPath(chosen);
      if (!name) setName(chosen.replace(/^.*[\\/]/, '').replace(/\.(docx|dotx)$/i, ''));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(
      () => call('documents.importTemplate', { sourcePath: path, name, description: description || undefined, methodKey, typeKey }),
      (t) => `Modèle importé : ${t.name} (${t.versions[0]?.slots.length ?? 0} emplacement(s) détecté(s))`,
    );
    if (r) onImported(r.id);
  };

  return (
    <Modal
      title="Importer un modèle de document"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="documents-import" disabled={busy || !path || !name.trim() || !typeKey}>
            Importer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="documents-import" onSubmit={submit}>
        <FormField
          label="Fichier modèle (.docx)"
          htmlFor="documents-import-path"
          required
          hint="Placez des emplacements {{nom}} dans le texte, et {{liste.colonne}} dans une ligne de tableau à répéter. Le fichier est copié dans l’espace."
        >
          <div className="input-row">
            <input id="documents-import-path" value={path} onChange={(e) => setPath(e.target.value)} placeholder="Chemin du fichier" />
            <Button onClick={() => void browse()}>Parcourir…</Button>
          </div>
        </FormField>
        <FormField label="Nom du modèle" htmlFor="documents-import-name" required>
          <input id="documents-import-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
        </FormField>
        <FormField label="Description" htmlFor="documents-import-description">
          <input id="documents-import-description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
        </FormField>
        <FormField label="Méthode" htmlFor="documents-import-method" required>
          <select id="documents-import-method" value={methodKey} onChange={(e) => setMethodKey(e.target.value)}>
            {(methods.data ?? []).map((m) => (
              <option key={m.key} value={m.key}>
                {m.name} ({m.version})
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Type de document" htmlFor="documents-import-type" required>
          <select id="documents-import-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)} disabled={docTypes.length === 0}>
            {docTypes.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
        {def && docTypes.length === 0 && (
          <div className="banner banner-warning" role="status">
            Cette méthode n’a aucun type de document (trait « document ») : ajoutez-en un dans le Studio (section Méthodes), puis publiez-la.
          </div>
        )}
      </form>
    </Modal>
  );
}

export function TemplatesPage() {
  const [archived, setArchived] = useState(false);
  const list = useQuery(() => call('documents.listTemplates', { includeArchived: archived }), [archived], concernsDocuments(null));
  const [selected, setSelected] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const templates = list.data ?? [];
  const current = templates.some((t) => t.id === selected) ? selected : null;

  return (
    <div className="page documents-page">
      <header className="page-header">
        <div>
          <h1>Modèles de documents</h1>
          <p className="muted">
            Un modèle est un fichier Word rattaché à une méthode et à un type de document. Chaque emplacement est relié explicitement à
            une donnée ; une version publiée est figée et sert à générer les documents des projets.
          </p>
        </div>
        <Button variant="primary" onClick={() => setImporting(true)}>
          Importer un modèle…
        </Button>
      </header>
      <div className="documents-layout">
        <nav className="documents-list" aria-label="Modèles de documents">
          <label className="checkbox small">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Afficher les modèles archivés
          </label>
          <ErrorBanner error={list.error} />
          {list.loading && !list.data && <Spinner />}
          {templates.length === 0 ? (
            <p className="muted small">Aucun modèle pour l’instant.</p>
          ) : (
            <ul className="documents-rows">
              {templates.map((t) => (
                <li key={t.id}>
                  <button type="button" className={`documents-row ${t.id === current ? 'selected' : ''}`} aria-current={t.id === current ? 'true' : undefined} onClick={() => setSelected(t.id)} data-template={t.name}>
                    <span className="documents-row-title">{t.name}</span>
                    <span className="documents-row-meta small">
                      {t.typeLabel ?? t.typeKey} · {t.methodName ?? t.methodKey}
                    </span>
                    <span className="documents-row-badges">
                      {t.publishedVersion !== null ? <Badge tone="success">Publiée v{t.publishedVersion}</Badge> : <Badge tone="warning">Non publiée</Badge>}
                      {t.draftVersion !== null && <Badge tone="info">Brouillon v{t.draftVersion}</Badge>}
                      {t.archived && <Badge tone="muted">Archivé</Badge>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>
        <section className="documents-detail" aria-label="Modèle sélectionné">
          {current ? (
            <TemplateView key={current} templateId={current} />
          ) : (
            <EmptyState title={templates.length ? 'Sélectionnez un modèle' : 'Aucun modèle de document'}>
              Importez un fichier Word contenant des emplacements, reliez-les aux données de la méthode, vérifiez l’aperçu puis publiez
              le modèle pour générer des documents dans les projets.
            </EmptyState>
          )}
        </section>
      </div>
      {importing && (
        <ImportDialog
          onClose={() => setImporting(false)}
          onImported={(id) => {
            setImporting(false);
            setArchived(false);
            setSelected(id);
          }}
        />
      )}
    </div>
  );
}
