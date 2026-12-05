/**
 * Section « Modèles de documents » (UC-23, UC-24) : modèles de l'espace (importés, ajoutés depuis la bibliothèque,
 * copiés), bibliothèque générique anonyme, import avec association facultative, modèle sélectionné.
 */
import { useEffect, useState, type FormEvent } from 'react';
import type { ContentReview, LibraryEntry, TemplateSummary } from '../../../core/contracts/api/documents';
import { MINUTES_LIBRARY_KEY } from '../../../core/documents/library-minutes';
import { isMinutesTemplate } from '../../../core/documents/minutes-sources';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { MOTS } from './mots-modeles';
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

/** `minutes` : import d'un modèle de compte rendu de réunion (sans méthode ni type de document ; il le devient par ses correspondances). */
function ImportDialog({ onClose, onImported, minutes = false }: { onClose: () => void; onImported: (id: string) => void; minutes?: boolean }) {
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
          ...(destination === 'private' && !minutes && association ? { methodKey: association.methodKey, typeKey: association.typeKey } : {}),
          ...(acceptActive ? { acceptActiveContent: true } : {}),
        }),
      (t) => MOTS.importe(t.name, t.versions[0]?.slots.length ?? 0),
    );
    if (r) onImported(r.id);
  };

  return (
    <Modal
      title={minutes ? 'Importer un modèle de compte rendu de réunion' : 'Importer un modèle de document'}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            type="submit"
            form="documents-import"
            disabled={busy || !path || !name.trim() || (destination === 'private' && !minutes && !!association && !association.typeKey) || (!!found && found.activeContent.length > 0 && !acceptActive)}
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
          hint={MOTS.placerChamps}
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
        {minutes && (
          <p className="documents-note small" role="note" data-minutes-import="true">
            Modèle Word (.docx) ou ODT (.odt) du compte rendu de réunion de l’organisation. Placez-y des champs {'{{nom}}'} ; vous les relierez ensuite aux
            données du compte rendu publié (référence, objet, participants, sections, version…), puis vous publierez le modèle. Il ne lit jamais un
            élément du projet.
          </p>
        )}
        {!minutes && (
        <fieldset className="documents-choice">
          <legend>Destination</legend>
          <label className="checkbox">
            <input type="radio" name="documents-import-destination" checked={destination === 'private'} onChange={() => setDestination('private')} /> Modèle{' '}
            {MOTS.importPrive}
          </label>
          <label className="checkbox">
            <input type="radio" name="documents-import-destination" checked={destination === 'library'} onChange={() => setDestination('library')} />{' '}
            Bibliothèque générique de l’espace (sans méthode, métadonnées identifiantes retirées de la copie)
          </label>
        </fieldset>
        )}
        {destination === 'private' && !minutes && <AssociationFields idPrefix="documents-import" value={association} onChange={setAssociation} allowNone />}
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
            {MOTS.champsDetectes(found.slots)}.{' '}
            {found.blocking && (destination === 'library' || anonymize)
              ? 'Retrait des métadonnées impossible : une partie du fichier est illisible (détail ci-dessous) ; l’import avec retrait sera refusé. Conservez les métadonnées ou corrigez le fichier.'
              : found.identifying.length === 0
                ? found.blocking
                  ? 'Métadonnées non vérifiables : une partie du fichier est illisible (détail ci-dessous).'
                  : 'Aucune métadonnée identifiante détectée.'
                : `${destination === 'library' || anonymize ? 'Seront retirées de la copie' : 'Seront conservées'} : ${found.identifying.join(' ; ')}.`}
            {found.problems.length > 0 && ` ${MOTS.problemesSyntaxe(found.problems.length)}`}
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
    const r = await run(() => call('documents.addFromLibrary', { libraryKey: key }), (t) => MOTS.ajoutCopie(t.name));
    if (r) {
      setOpen(null);
      onAdded(r.id);
    }
  };
  return (
    <section className="documents-block documents-library" aria-labelledby="documents-library-title">
      <h2 id="documents-library-title">Modèles fournis (exemples modifiables)</h2>
      <p className="muted small">
        {MOTS.fournis}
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
          <p className="small">{MOTS.champsListe} : {open.slots.map((s) => (s.kind === 'list' ? `${s.slot} (liste : ${s.columns.join(', ')})` : s.slot)).join(', ')}</p>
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


/** Modèle de compte rendu de réunion de l'espace (marque déduite des correspondances, C-d ; jamais stockée). */
export interface MinutesTemplateChoice {
  id: string;
  name: string;
  /** Format du fichier du modèle : donne ceux du fichier rendu (`docx` → Word, `odt` → ODT ; PDF en plus avec LibreOffice). */
  format: 'docx' | 'odt';
  /** Dernière version publiée (`null` : jamais publié, donc pas encore utilisable pour un export). */
  publishedVersion: number | null;
  /** Date de publication de la dernière version publiée (tri de la présélection, C-b). */
  publishedAt: string | null;
}

/**
 * Modèles de compte rendu de l'espace, le dernier publié d'abord (présélection C-b). Sans droit de lire les modèles, ou en cas
 * d'erreur : liste vide (l'export sans modèle reste possible). Règle écrite de la marque : sans rattachement à une méthode, non
 * archivé, correspondances de la dernière version nommant `cr.*`, `reunion.*` ou `@cr.sections` (`isMinutesTemplate`).
 */
export function useMinutesTemplates() {
  const q = useQuery(
    async (): Promise<MinutesTemplateChoice[]> => {
      try {
        const list = await call('documents.listTemplates', {});
        const candidates = list.filter((t) => !t.methodKey && !t.archived && t.scope === 'private' && (t.format === 'docx' || t.format === 'odt'));
        const details = await Promise.all(candidates.map((t) => call('documents.getTemplate', { templateId: t.id })));
        return details
          .filter((d) => isMinutesTemplate(d.methodKey, d.versions.at(-1)?.bindings ?? []))
          .map((d) => {
            const published = d.versions.filter((v) => v.status === 'published').at(-1);
            return { id: d.id, name: d.name, format: d.format as 'docx' | 'odt', publishedVersion: published?.version ?? null, publishedAt: published?.publishedAt ?? null };
          })
          .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.name.localeCompare(b.name, 'fr'));
      } catch {
        return [];
      }
    },
    [],
    concernsDocuments(null),
  );
  return { all: q.data ?? [], exportable: (q.data ?? []).filter((t) => t.publishedVersion !== null), loading: q.loading, reload: q.reload };
}

/**
 * Modèles de compte rendu de réunion (UC-32, UC-23, UC-25 ; CR-MODELE) : import d'un modèle Word ou ODT de l'organisation,
 * ajout du modèle neutre fourni (proposé ici, hors de la bibliothèque générique), liste des modèles marqués. Choisir le modèle,
 * le relier et le publier se fait sur sa fiche ; l'export se choisit à chaque création, dans le compte rendu de la réunion.
 */
function MinutesTemplatesPanel({ choices, selected, onSelect, onImport, onAdded }: { choices: MinutesTemplateChoice[]; selected: string | null; onSelect: (id: string) => void; onImport: () => void; onAdded: (id: string) => void }) {
  const { run, error, busy } = useRunner();
  const neutral = () => run(() => call('documents.addFromLibrary', { libraryKey: MINUTES_LIBRARY_KEY }), (t) => MOTS.ajoutCopie(t.name)).then((r) => r && onAdded(r.id));
  return (
    <section className="documents-block documents-minutes" aria-labelledby="documents-minutes-title" data-minutes-templates="true">
      <h2 id="documents-minutes-title">Modèles de compte rendu de réunion</h2>
      <p className="muted small">
        Le compte rendu publié d’une réunion peut être rempli dans un modèle de l’organisation (Word, ODT ; PDF si LibreOffice est installé).
        Le modèle ne lit que la réunion et sa version publiée, jamais un élément du projet. L’export Word ou page web sans modèle reste disponible.
      </p>
      <ErrorBanner error={error} />
      <div className="documents-actions">
        <Button variant="primary" onClick={onImport}>
          Importer un modèle de compte rendu…
        </Button>
        <Button disabled={busy} onClick={() => void neutral()}>
          Ajouter le modèle neutre de compte rendu
        </Button>
      </div>
      {choices.length === 0 ? (
        <p className="muted small">Aucun modèle de compte rendu dans l’espace pour l’instant.</p>
      ) : (
        <ul className="documents-rows">
          {choices.map((c) => (
            <li key={c.id}>
              <button type="button" className={`documents-row ${c.id === selected ? 'selected' : ''}`} onClick={() => onSelect(c.id)} data-minutes-template={c.name}>
                <span className="documents-row-title">{c.name}</span>
                <span className="documents-row-meta small">Compte rendu · {c.format === 'odt' ? 'ODT' : 'Word'}</span>
                <span className="documents-row-badges">{c.publishedVersion !== null ? <Badge tone="success">Publié v{c.publishedVersion}</Badge> : <Badge tone="warning">Non publié</Badge>}</span>
              </button>
            </li>
          ))}
        </ul>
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
  const [importing, setImporting] = useState<false | 'document' | 'minutes'>(false);
  // Modèle venant d'être importé ou ajouté comme modèle de compte rendu : sa fiche propose directement les correspondances du compte rendu.
  const [minutesIntent, setMinutesIntent] = useState<string | null>(null);
  const minutesTemplates = useMinutesTemplates();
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
            méthode, et ne sont jamais supprimés automatiquement. Reliés à une méthode et publiés, ils servent à générer les
            documents des projets.
          </p>
        </div>
        <Button variant="primary" onClick={() => setImporting('document')}>
          Importer un modèle…
        </Button>
      </header>
      <MinutesTemplatesPanel
        choices={minutesTemplates.all}
        selected={current}
        onSelect={show}
        onImport={() => setImporting('minutes')}
        onAdded={(id) => {
          setMinutesIntent(id);
          minutesTemplates.reload();
          show(id);
        }}
      />
      <div className="documents-layout">
        <nav className="documents-list" aria-label="Modèles de documents">
          <FormField label="Afficher" htmlFor="documents-filter">
            <select id="documents-filter" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              <option value="all">Tous les modèles</option>
              <option value="none">Sans méthode</option>
              <option value="associated">{MOTS.avecMethode}</option>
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
                      {t.methodKey ? `${t.typeLabel ?? t.typeKey} · ${t.methodName ?? t.methodKey}` : MOTS.sansMethode} · {ORIGIN_LABELS[t.origin]}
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
            <TemplateView key={current} templateId={current} onCopied={show} minutesIntent={minutesIntent === current} />
          ) : (
            <EmptyState title={templates.length ? 'Sélectionnez un modèle' : 'Aucun modèle de document'}>
              Importez un document, un classeur ou une présentation (Word, Excel, PowerPoint ou ODF de LibreOffice) ou ajoutez un modèle de la bibliothèque générique, adaptez-le, choisissez-lui une méthode si vous le
              souhaitez, puis publiez-le pour générer des documents dans les projets.
            </EmptyState>
          )}
          <LibraryPanel onAdded={show} />
        </section>
      </div>
      {importing && (
        <ImportDialog
          minutes={importing === 'minutes'}
          onClose={() => setImporting(false)}
          onImported={(id) => {
            if (importing === 'minutes') setMinutesIntent(id);
            setImporting(false);
            minutesTemplates.reload();
            show(id);
          }}
        />
      )}
    </div>
  );
}
