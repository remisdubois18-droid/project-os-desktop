/**
 * Section « Modèles de documents » (UC-23, UC-24) : modèles de l'espace (importés, ajoutés depuis la bibliothèque,
 * copiés), bibliothèque générique anonyme, import avec association facultative, modèle sélectionné.
 */
import { useEffect, useState, type FormEvent } from 'react';
import type { ContentReview, LibraryEntry, TemplateSummary } from '../../../core/contracts/api/documents';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { AssociationFields, type Association } from './AssociationFields';
import { ContentReviewDetails } from '../projects/content-review';
import { concernsDocuments, CONTENT_REVIEW_WARNING, isTemplateFile, TEMPLATE_EXTENSIONS, TEMPLATE_FILTERS, useRunner, withoutTemplateExtension } from './common';
import { TemplateView } from './TemplateView';
import { useExtensionOrigins } from '../projects/extension-origins';
import { DiffusionNotice, SharedBadge, useSharedWithTeam } from './TemplateSharing';

export const ORIGIN_LABELS: Record<TemplateSummary['origin'], string> = {
  imported: 'Importé',
  library: 'Bibliothèque générique',
  copy: 'Copie',
};

function ImportDialog({ onClose, onImported }: { onClose: () => void; onImported: (id: string) => void }) {
  const [path, setPath] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [association, setAssociation] = useState<Association | null>(null);
  const [destination, setDestination] = useState<'private' | 'library'>('private');
  /**
   * D-Q13 : retrait des métadonnées identifiantes coché par défaut ; seule la copie conservée est concernée, et son
   * contenu visible n'est pas modifié (contrôle R-16 : l'écran invite à le relire).
   */
  const [anonymize, setAnonymize] = useState(true);
  const [found, setFound] = useState<{ identifying: string[]; unreadable: string[]; blocking: boolean; slots: number; problems: string[]; activeContent: string[]; images: string[]; review: ContentReview; convertedFrom?: string } | null>(null);
  // Contenu actif (écart EC-31) : l'import exige une confirmation explicite.
  const [acceptActive, setAcceptActive] = useState(false);
  const shared = useSharedWithTeam();
  const { run, error, busy } = useRunner();

  // Inspection préalable (rien n'est écrit) : ce qui sera retiré de la copie.
  useEffect(() => {
    setFound(null);
    setAcceptActive(false);
    if (!isTemplateFile(path)) return;
    let alive = true;
    const timer = setTimeout(() => {
      call('documents.inspectFile', { sourcePath: path.trim() }).then(
        (r) =>
          alive &&
          setFound({
            identifying: r.identifying,
            // Parties illisibles : signal distinct (relance 2 de L), message commun de l'inspection.
            unreadable: r.remarks.filter((x) => x.code === 'unreadable_part').map((x) => x.message),
            // Partie illisible qui peut porter des métadonnées : leur retrait sera refusé (relance 3, R2-L-4).
            blocking: r.unreadable.some((u) => u.metadata),
            slots: r.slots.length,
            problems: r.problems,
            activeContent: r.activeContent,
            images: r.remarks.filter((x) => x.code === 'images').map((x) => x.message),
            review: r.review,
            ...(r.convertedFrom ? { convertedFrom: r.convertedFrom } : {}),
          }),
        () => undefined,
      );
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [path]);

  const browse = async () => {
    const chosen = await run(() => call('shell.chooseFile', { title: 'Choisir un modèle de document', filters: TEMPLATE_FILTERS }));
    if (chosen) {
      setPath(chosen);
      if (!name) setName(withoutTemplateExtension(chosen.replace(/^.*[\\/]/, '')));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(
      () =>
        call('documents.importTemplate', {
          sourcePath: path,
          name,
          description: description || undefined,
          ...(destination === 'library' ? { library: true } : { metadata: anonymize ? ('remove' as const) : ('keep' as const) }),
          ...(destination === 'private' && association ? { methodKey: association.methodKey, typeKey: association.typeKey } : {}),
          ...(acceptActive ? { acceptActiveContent: true } : {}),
        }),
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
          <Button
            variant="primary"
            type="submit"
            form="documents-import"
            disabled={busy || !path || !name.trim() || (destination === 'private' && !!association && !association.typeKey) || (!!found && found.activeContent.length > 0 && !acceptActive)}
          >
            Importer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="documents-import" onSubmit={submit}>
        {/* Avertissement avant diffusion (D-49) : l'espace est partagé avec l'équipe, ce modèle parviendra à tous ses membres. */}
        <DiffusionNotice shared={shared} keepsIdentifying={destination === 'private' && !anonymize} identifying={found?.identifying ?? []} />
        <FormField
          label={`Fichier modèle (${TEMPLATE_EXTENSIONS.join(', ')})`}
          htmlFor="documents-import-path"
          required
          hint="Placez des emplacements {{nom}} dans le texte, et {{liste.colonne}} dans une ligne de tableau à répéter. Le fichier est copié dans l’espace ; l’original n’est jamais modifié."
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
        <fieldset className="documents-choice">
          <legend>Destination</legend>
          <label className="checkbox">
            <input type="radio" name="documents-import-destination" checked={destination === 'private'} onChange={() => setDestination('private')} /> Modèle
            privé (à adapter, à associer maintenant ou plus tard)
          </label>
          <label className="checkbox">
            <input type="radio" name="documents-import-destination" checked={destination === 'library'} onChange={() => setDestination('library')} />{' '}
            Bibliothèque générique de l’espace (sans rattachement, métadonnées identifiantes retirées de la copie)
          </label>
        </fieldset>
        {destination === 'private' && <AssociationFields idPrefix="documents-import" value={association} onChange={setAssociation} allowNone />}
        <label className="checkbox">
          <input
            type="checkbox"
            checked={destination === 'library' || anonymize}
            disabled={destination === 'library'}
            onChange={(e) => setAnonymize(e.target.checked)}
          />{' '}
          Retirer les métadonnées identifiantes de la copie (auteur, dernier modificateur, société, responsable, modèle d’origine, auteurs des
          révisions)
        </label>
        <p className="documents-note documents-review small" role="note" data-content-review="true">
          {CONTENT_REVIEW_WARNING}
        </p>
        {found && (
          <div className="documents-note small" role="status" data-import-inspection="true">
            {found.convertedFrom && <strong data-converted-from="true">{found.convertedFrom} </strong>}
            {found.slots} emplacement(s) détecté(s).{' '}
            {found.blocking && (destination === 'library' || anonymize)
              ? 'Retrait des métadonnées impossible : une partie du fichier est illisible (détail ci-dessous) ; l’import avec retrait sera refusé. Conservez les métadonnées ou corrigez le fichier.'
              : found.identifying.length === 0
                ? found.blocking
                  ? 'Métadonnées non vérifiables : une partie du fichier est illisible (détail ci-dessous).'
                  : 'Aucune métadonnée identifiante détectée.'
                : `${destination === 'library' || anonymize ? 'Seront retirées de la copie' : 'Seront conservées'} : ${found.identifying.join(' ; ')}.`}
            {found.problems.length > 0 && ` ${found.problems.length} problème(s) de syntaxe signalé(s) après import.`}
            {found.images.map((m) => ` ${m}`)}
            {found.unreadable.map((m) => ` ${m}`)}
          </div>
        )}
        {found && <ContentReviewDetails review={found.review} />}
        {found && found.activeContent.length > 0 && (
          <div className="documents-note documents-active" role="alert" data-import-active="true">
            <strong>Contenu actif détecté.</strong> L’application ne l’exécute jamais, mais le logiciel qui les ouvre pourrait le faire à l’ouverture
            des documents produits à partir de ce modèle :
            <ul>
              {found.activeContent.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
            <label className="checkbox">
              <input type="checkbox" checked={acceptActive} onChange={(e) => setAcceptActive(e.target.checked)} /> Je connais l’origine de ce fichier
              et j’accepte d’importer son contenu actif
            </label>
          </div>
        )}
        <p className="muted small">Le fichier d’origine n’est jamais modifié ; ce qui a été retiré est indiqué sur la fiche du modèle.</p>
      </form>
    </Modal>
  );
}

function LibraryPanel({ onAdded }: { onAdded: (id: string) => void }) {
  const lib = useQuery(() => call('documents.library'), []);
  const [open, setOpen] = useState<LibraryEntry | null>(null);
  const { run, error, busy } = useRunner();
  const add = async (key: string) => {
    const r = await run(() => call('documents.addFromLibrary', { libraryKey: key }), (t) => `Modèle ajouté à l’espace : ${t.name} (copie modifiable, sans association)`);
    if (r) {
      setOpen(null);
      onAdded(r.id);
    }
  };
  return (
    <section className="documents-block documents-library" aria-labelledby="documents-library-title">
      <h2 id="documents-library-title">Modèles fournis (exemples modifiables)</h2>
      <p className="muted small">
        Exemples livrés avec l’application, anonymes et sans appartenance : aucun nom, logo, coordonnée ni auteur, des emplacements
        neutres. Ajoutez-en une copie à votre espace pour l’adapter et l’associer ensuite, si vous le souhaitez, à une méthode. Une
        évolution de ces exemples ne modifie jamais vos copies.
      </p>
      <ErrorBanner error={lib.error ?? error} />
      <ul className="documents-rows">
        {(lib.data ?? []).map((l) => (
          <li key={l.key} className="documents-library-entry" data-library={l.key}>
            <div>
              <strong>{l.name}</strong>
              <div className="muted small">{l.description}</div>
            </div>
            <div className="documents-actions">
              <Button size="sm" onClick={() => setOpen(l)} aria-label={`Aperçu de ${l.name}`}>
                Aperçu
              </Button>
              <Button size="sm" variant="primary" disabled={busy} onClick={() => void add(l.key)} aria-label={`Ajouter ${l.name} à mes modèles`}>
                Ajouter à mes modèles
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {open && (
        <Modal
          title={`Aperçu — ${open.name}`}
          onClose={() => setOpen(null)}
          wide
          footer={
            <>
              <Button onClick={() => setOpen(null)}>Fermer</Button>
              <Button variant="primary" disabled={busy} onClick={() => void add(open.key)}>
                Ajouter à mes modèles
              </Button>
            </>
          }
        >
          <p className="small">Emplacements : {open.slots.map((s) => (s.kind === 'list' ? `${s.slot} (liste : ${s.columns.join(', ')})` : s.slot)).join(', ')}</p>
          <div className="documents-preview" aria-label="Texte du modèle">
            {open.paragraphs.map((t, i) => (
              <p key={i}>{t || ' '}</p>
            ))}
          </div>
        </Modal>
      )}
    </section>
  );
}

type Filter = 'all' | 'none' | 'associated' | 'library';

export function TemplatesPage() {
  const [archived, setArchived] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const list = useQuery(
    () =>
      call('documents.listTemplates', {
        includeArchived: archived,
        ...(filter === 'library' ? { scope: 'library' as const } : filter === 'all' ? {} : { association: filter }),
      }),
    [archived, filter],
    concernsDocuments(null),
  );
  // Origine « extension » affichée à côté de l'origine du modèle (écart EC-29).
  const origins = useExtensionOrigins();
  const [selected, setSelected] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const templates = list.data ?? [];
  const current = templates.some((t) => t.id === selected) ? selected : null;
  const show = (id: string) => {
    setArchived(false);
    setFilter('all');
    setSelected(id);
  };

  return (
    <div className="page documents-page">
      <header className="page-header">
        <div>
          <h1>Modèles de documents</h1>
          <p className="muted">
            Vos modèles appartiennent à l’espace : importés, ajoutés depuis la bibliothèque ou copiés, ils sont conservés même sans
            association, et ne sont jamais supprimés automatiquement. Associés à une méthode et publiés, ils servent à générer les
            documents des projets.
          </p>
        </div>
        <Button variant="primary" onClick={() => setImporting(true)}>
          Importer un modèle…
        </Button>
      </header>
      <div className="documents-layout">
        <nav className="documents-list" aria-label="Modèles de documents">
          <FormField label="Afficher" htmlFor="documents-filter">
            <select id="documents-filter" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              <option value="all">Tous les modèles</option>
              <option value="none">Sans rattachement</option>
              <option value="associated">Rattachés à une méthode</option>
              <option value="library">Bibliothèque générique de l’espace</option>
            </select>
          </FormField>
          <label className="checkbox small">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Afficher les modèles archivés
          </label>
          <ErrorBanner error={list.error} />
          {list.loading && !list.data && <Spinner />}
          {templates.length === 0 ? (
            <p className="muted small">Aucun modèle dans l’espace pour l’instant.</p>
          ) : (
            <ul className="documents-rows">
              {templates.map((t) => (
                <li key={t.id}>
                  <button type="button" className={`documents-row ${t.id === current ? 'selected' : ''}`} aria-current={t.id === current ? 'true' : undefined} onClick={() => setSelected(t.id)} data-template={t.name}>
                    <span className="documents-row-title">{t.name}</span>
                    <span className="documents-row-meta small">
                      {t.methodKey ? `${t.typeLabel ?? t.typeKey} · ${t.methodName ?? t.methodKey}` : 'Sans rattachement'} · {ORIGIN_LABELS[t.origin]}
                      {origins.template(t.id) ? ` · ${origins.template(t.id)}` : ''}
                      {t.scope === 'library' ? ' · bibliothèque générique' : ''}
                    </span>
                    <span className="documents-row-badges">
                      {t.publishedVersion !== null ? <Badge tone="success">Publiée v{t.publishedVersion}</Badge> : <Badge tone="warning">Non publiée</Badge>}
                      {t.draftVersion !== null && <Badge tone="info">Brouillon v{t.draftVersion}</Badge>}
                      {t.archived && <Badge tone="muted">Archivé</Badge>}
                      <SharedBadge shared={t.shared} />
                      {t.catalogNotices.length > 0 && (
                        <Badge tone="warning" title={t.catalogNotices.join('\n')}>
                          Catalogue à vérifier
                        </Badge>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>
        <section className="documents-detail" aria-label="Modèle sélectionné">
          {current ? (
            <TemplateView key={current} templateId={current} onCopied={show} />
          ) : (
            <EmptyState title={templates.length ? 'Sélectionnez un modèle' : 'Aucun modèle de document'}>
              Importez un document, un classeur ou une présentation (Word, Excel, PowerPoint ou ODF de LibreOffice) ou ajoutez un modèle de la bibliothèque générique, adaptez-le, associez-le à une méthode si vous le
              souhaitez, puis publiez-le pour générer des documents dans les projets.
            </EmptyState>
          )}
          <LibraryPanel onAdded={show} />
        </section>
      </div>
      {importing && (
        <ImportDialog
          onClose={() => setImporting(false)}
          onImported={(id) => {
            setImporting(false);
            show(id);
          }}
        />
      )}
    </div>
  );
}
