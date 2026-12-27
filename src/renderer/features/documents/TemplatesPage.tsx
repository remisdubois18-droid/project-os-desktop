/**
 * Section « Modèles de documents » (UC-23, UC-24) : modèles de l'espace (importés, ajoutés depuis la bibliothèque,
 * copiés), bibliothèque générique anonyme, import avec association facultative, modèle sélectionné.
 */
import { useContext, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { ContentReview, LibraryEntry, TemplateSummary } from '../../../core/contracts/api/documents';
import { CREATED_FORMATS, CREATED_HERE, type CreatedFormat } from '../../../core/contracts/api/documents-template-editor';
import { MINUTES_LIBRARY_KEY } from '../../../core/documents/library-minutes';
import { isMinutesTemplate } from '../../../core/documents/minutes-sources';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { neverChanges } from '../../api/refresh';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { MOTS } from './mots-modeles';
import { AssociationFields, type Association } from './AssociationFields';
import { ContentReviewDetails } from '../projects/content-review';
import { concernsDocuments, CONTENT_REVIEW_WARNING, isTemplateFile, TEMPLATE_EXTENSIONS, TEMPLATE_FILTERS, withoutTemplateExtension } from './common';
import { CreateCard } from '../../components/CreateCard';
import { TemplateView } from './TemplateView';
import { CreateTemplateDialog } from './template-editor/CreateTemplateDialog';
import { CreateMessageDialog, MessageTemplateEditor, MessageTemplatesList } from './MessageTemplates';
import type { MessageTemplate } from '../../../core/contracts/api/communications';
import { TemplateEditor } from './template-editor/TemplateEditor';
import { useMessageTemplates } from '../../components/message-templates';
import { MoreHelp } from '../../components/MoreHelp';
import { useExtensionOrigins } from '../projects/extension-origins';
import { BACK_TO_TEMPLATES } from '../../components/templates/TemplateFrame';
import { useRunner } from '../../components/use-runner';
import { afterLeaveGuards } from '../../components/leave-guard';
import { NavigationContext, readTemplateAnchor, sectionAnchorOf, type Route } from '../../shell/navigation';

export const ORIGIN_LABELS: Record<TemplateSummary['origin'], string> = {
  imported: 'Importé',
  library: 'Bibliothèque générique',
  copy: 'Copie',
};
export const originLabel = (t: Pick<TemplateSummary, 'origin' | 'originRef'>) => (t.originRef === CREATED_HERE ? CREATED_HERE : ORIGIN_LABELS[t.origin]);

const CREATE_CARDS: Record<CreatedFormat, { label: string; hint: string }> = {
  docx: { label: 'Word', hint: 'Note, fiche, procédure, compte rendu' },
  xlsx: { label: 'Excel', hint: 'Tableau de suivi, grille à remplir' },
  pptx: { label: 'PowerPoint', hint: 'Point d’avancement, demande de décision' },
};

const after = (anchor: string | null, prefix: string): string | null => (anchor?.startsWith(prefix) ? anchor.slice(prefix.length) : null);

interface Writing {
  templateId: string;
  versionId: string;
  minutes: boolean;
  /** Rubrique d'où l'on vient, et où l'on revient (D-753). */
  back?: Route | null;
}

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
        <FormField
          label="Fichier modèle (document Word, tableur ou présentation)"
          htmlFor="documents-import-path"
          required
          hint={`${MOTS.placerChamps} ${MOTS.partiesSousCondition}`}
        >
          <div className="input-row">
            <input id="documents-import-path" value={path} onChange={(e) => setPath(e.target.value)} placeholder="Chemin du fichier" />
            <Button onClick={() => void browse()}>Parcourir…</Button>
          </div>
        </FormField>
        <MoreHelp label="Types de fichiers acceptés" testId="documents-import-types">
          <p>{TEMPLATE_EXTENSIONS.join(', ')}</p>
        </MoreHelp>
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
            Bibliothèque générique de l’Espace de travail (sans méthode, métadonnées identifiantes retirées de la copie)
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
  const lib = useQuery(() => call('documents.library'), [], neverChanges);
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
      <h3 id="documents-library-title" aria-level={2}>Partir d’un exemple fourni</h3>
      <MoreHelp>
        <p>{MOTS.fournis}</p>
      </MoreHelp>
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
              {/* S2 (audit de simplicité) : un seul bouton bleu dans la page (« Importer un modèle… »). */}
              <Button size="sm" disabled={busy} onClick={() => void add(l.key)} aria-label={`Ajouter à mes modèles : ${l.name}`}>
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
  /** Format du fichier du modèle : donne ceux du fichier rendu (`docx` → Word, `odt` → ODT ; PDF en plus avec Word ou LibreOffice). */
  format: 'docx' | 'odt';
  /** Dernière version publiée (`null` : jamais publié, donc pas encore utilisable pour un export). */
  publishedVersion: number | null;
  /** Date de publication de la dernière version publiée (tri de la présélection, C-b). */
  publishedAt: string | null;
}

/**
 * Modèles de compte rendu de l'espace, le dernier publié d'abord (présélection C-b). Lecture en échec : dite par
 * l'encart de la page (l'export sans modèle reste possible). Règle écrite de la marque : sans rattachement à une méthode, non
 * archivé, correspondances de la dernière version nommant `cr.*`, `reunion.*` ou `@cr.sections` (`isMinutesTemplate`).
 */
export function useMinutesTemplates() {
  const q = useQuery(
    async (): Promise<MinutesTemplateChoice[]> => {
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
    },
    [],
    concernsDocuments(null),
  );
  return { all: q.data ?? [], exportable: (q.data ?? []).filter((t) => t.publishedVersion !== null), loading: q.loading, reload: q.reload };
}

/**
 * Modèles de compte rendu de réunion (UC-32, UC-23, UC-25 ; CR-MODELE) : import d'un modèle Word ou ODT de l'organisation,
 * ajout du modèle neutre fourni (proposé ici, hors de la bibliothèque générique). Audit de simplicité (S4, D-449) : ces deux
 * gestes sont dans « Ajouter un modèle… » ; les modèles de compte rendu sont dans la liste unique, marqués « Compte rendu ».
 * Choisir le modèle, le relier et le publier se fait sur sa fiche ; l'export se choisit dans le compte rendu de la réunion.
 */
function MinutesTemplatesPanel({ onImport, onAdded }: { onImport: () => void; onAdded: (id: string) => void }) {
  const { run, error, busy } = useRunner();
  const neutral = () => run(() => call('documents.addFromLibrary', { libraryKey: MINUTES_LIBRARY_KEY }), (t) => MOTS.ajoutCopie(t.name)).then((r) => r && onAdded(r.id));
  return (
    <section className="documents-block documents-minutes" aria-labelledby="documents-minutes-title" data-minutes-templates="true">
      <h3 id="documents-minutes-title" aria-level={2}>Compte rendu de réunion</h3>
      <MoreHelp>
        <p>
          Le compte rendu publié d’une réunion peut être rempli dans un modèle de l’organisation (Word, ODT ; PDF si Word ou LibreOffice est installé).
          Le modèle ne lit que la réunion et sa version publiée, jamais un élément du projet. L’export Word ou page web sans modèle reste disponible.
        </p>
      </MoreHelp>
      <ErrorBanner error={error} />
      <div className="documents-actions">
        <Button onClick={onImport}>Importer un modèle de compte rendu…</Button>
        <Button disabled={busy} onClick={() => void neutral()}>
          Ajouter le modèle neutre de compte rendu
        </Button>
      </div>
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
  // Audit de simplicité (S4, D-449) : sans aucun modèle (archivés compris), la liste et ses filtres ne sont pas montrés.
  const any = useQuery(() => call('documents.listTemplates', { includeArchived: true }), [], concernsDocuments(null));
  const templates = list.data ?? [];
  const showList = templates.length > 0 || (any.data?.length ?? 0) > 0;
  const [creating, setCreating] = useState<CreatedFormat | 'message' | null>(null);
  /** Documents (fichiers) ou messages : deux listes, une à la fois. */
  const [view, setView] = useState<'documents' | 'messages'>('documents');
  const [message, setMessage] = useState<MessageTemplate | null>(null);
  const messages = useMessageTemplates();
  /** Modèle en cours d'écriture : il prend la place de la page. */
  const [writing, setWriting] = useState<Writing | null>(null);
  const navigation = useContext(NavigationContext);
  const route = navigation?.route;
  /** Version à écrire, demandée par la route. */
  const wanted = useMemo(() => (route ? readTemplateAnchor(sectionAnchorOf(route, 'documents')) : null), [route]);
  useEffect(() => {
    if (!wanted) return;
    void call('documents.readTemplateContent', { versionId: wanted.versionId }).then(
      (c) =>
        afterLeaveGuards(() => {
          setMessage(null);
          setCreating(null);
          setWriting({ templateId: c.templateId, versionId: c.versionId, minutes: false, back: wanted.back });
        }),
      () => undefined,
    );
  }, [wanted]);
  // Demandes de l'accueil du Studio (D-625) : créer un modèle, ouvrir une fiche ou un message.
  useEffect(() => {
    const anchor = route ? sectionAnchorOf(route, 'documents') : null;
    const kind = after(anchor, 'creer-');
    const card = after(anchor, 'fiche-');
    const text = after(anchor, 'message-');
    if (!kind && !card && !text) return;
    afterLeaveGuards(() => {
      setWriting(null);
      setMessage(null);
      if (kind === 'message' || CREATED_FORMATS.some((f) => f === kind)) setCreating(kind as CreatedFormat | 'message');
      if (card) show(card);
      if (text) {
        setView('messages');
        void call('communications.listTemplates', {}).then((all) => setMessage(all.find((t) => t.id === text) ?? null), () => undefined);
      }
    });
    // Une demande vaut une fois, à l'arrivée ; `show` est la même à chaque rendu.
  }, [route]);
  const minutesIds = new Set(minutesTemplates.all.map((m) => m.id));
  const current = templates.some((t) => t.id === selected) ? selected : null;
  /** Exemples fournis (bibliothèque) : leur nombre est dit quand l'espace n'a encore aucun modèle (STU-14). */
  const library = useQuery(() => call('documents.library'), [], neverChanges);
  const newRef = useRef<HTMLDetailsElement>(null);
  /**
   * STU-14 (audit du 21/12/2026) : un modèle importé, ajouté ou copié est montré tout de suite : sa fiche vient à l'écran (elle restait
   * sous la ligne de flottaison, sous le panneau des exemples) ; le message de réussite est celui du geste.
   */
  const show = (id: string) => {
    setView('documents');
    setArchived(false);
    setFilter('all');
    setSelected(id);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-template-detail]')?.scrollIntoView?.({ block: 'start' }));
  };
  const noTemplate = !!any.data && any.data.length === 0;
  const examples = library.data?.length ?? 0;
  // STU-14, ERG-16 : sans aucun modèle, le repli s'ouvre une fois, d'office, et montre les exemples fournis ; ensuite il reste tel que
  // la personne le laisse (jamais refermé ni rouvert par l'écran).
  const unfolded = useRef(false);
  useEffect(() => {
    if (unfolded.current || !noTemplate || !newRef.current) return;
    unfolded.current = true;
    newRef.current.open = true;
  }, [noTemplate]);

  if (message) {
    return (
      <MessageTemplateEditor
        key={message.id}
        template={message}
        onClose={() => {
          setMessage(null);
          setView('messages');
        }}
      />
    );
  }
  if (writing) {
    return (
      <TemplateEditor
        key={writing.versionId}
        templateId={writing.templateId}
        versionId={writing.versionId}
        minutes={writing.minutes}
        backLabel={writing.back?.kind === 'section' && writing.back.key === 'studio' ? 'Retour à la méthode' : BACK_TO_TEMPLATES}
        onClose={() => {
          setWriting(null);
          if (writing.back && navigation) return navigation.navigate(writing.back);
          minutesTemplates.reload();
          show(writing.templateId);
        }}
      />
    );
  }

  return (
    <div className="page documents-page">
      <Button variant="ghost" size="sm" onClick={() => navigation?.navigate({ kind: 'section', key: 'studio-home' })}>{BACK_TO_TEMPLATES}</Button>
      <header className="page-header">
        <div>
          <h1>Modèles de documents</h1>
          <p className="muted">Un modèle sert dans tous les projets de sa méthode, et des méthodes copiées d’elle.</p>
          <MoreHelp>
            <p>
              Importés, ajoutés depuis la bibliothèque ou copiés, ils sont conservés même sans méthode, et ne sont jamais supprimés
              automatiquement. Reliés à une méthode et publiés, ils servent à générer les documents des projets.
            </p>
          </MoreHelp>
        </div>
      </header>
      <section className="template-create" aria-labelledby="template-create-title">
        <h2 id="template-create-title">Créer un modèle</h2>
        <div className="template-create-cards">
          {CREATED_FORMATS.map((f) => (
            <CreateCard key={f} kind={f} {...CREATE_CARDS[f]} onClick={() => setCreating(f)} />
          ))}
          <CreateCard kind="message" label="Message" hint="Mail, Teams, relance, invitation" onClick={() => setCreating('message')} />
        </div>
      </section>
      {/* Audit de simplicité (S4, D-449) : un seul bouton « Ajouter un modèle… », qui propose ensuite d'où il vient. */}
      {/* STU-14, ERG-16 : sans aucun modèle, le repli s'ouvre d'office et montre les exemples fournis. */}
      <details className="templates-new" data-templates-new ref={newRef}>
        <summary className="btn btn-secondary">Partir d’un fichier ou d’un exemple…</summary>
        <div className="templates-new-body">
          <section className="documents-block" aria-labelledby="documents-import-title">
            <h3 id="documents-import-title" aria-level={2}>Depuis un fichier</h3>
            <p className="muted small">Word, Excel, PowerPoint ou ODF de LibreOffice.</p>
            <Button onClick={() => setImporting('document')}>Importer un modèle…</Button>
          </section>
          <MinutesTemplatesPanel
            onImport={() => setImporting('minutes')}
            onAdded={(id) => {
              setMinutesIntent(id);
              minutesTemplates.reload();
              show(id);
            }}
          />
          <LibraryPanel onAdded={show} />
        </div>
      </details>
      <div className="view-choice template-views" role="group" aria-label="Modèles à montrer">
        <Button size="sm" aria-pressed={view === 'documents'} onClick={() => setView('documents')}>Documents{any.data ? ` (${any.data.filter((t) => !t.archived).length})` : ''}</Button>
        <Button size="sm" aria-pressed={view === 'messages'} onClick={() => setView('messages')}>Messages{messages.data ? ` (${messages.data.length})` : ''}</Button>
      </div>
      {view === 'messages' && <MessageTemplatesList onOpen={setMessage} />}
      {view === 'documents' && (
      <div className={showList ? 'documents-layout' : 'documents-layout documents-layout-single'}>
        {showList && (
        <nav className="documents-list" aria-label="Modèles de documents">
          <FormField label="Afficher" htmlFor="documents-filter">
            <select id="documents-filter" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              <option value="all">Tous les modèles</option>
              <option value="none">Sans méthode</option>
              <option value="associated">{MOTS.avecMethode}</option>
              <option value="library">Bibliothèque générique de l’Espace de travail</option>
            </select>
          </FormField>
          <label className="checkbox small">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Afficher les modèles archivés
          </label>
          <ErrorBanner error={list.error} />
          {list.loading && !list.data && <Spinner />}
          {templates.length === 0 ? null : (
            <ul className="documents-rows">
              {templates.map((t) => (
                <li key={t.id}>
                  <button type="button" className={`documents-row ${t.id === current ? 'selected' : ''}`} aria-current={t.id === current ? 'true' : undefined} onClick={() => setSelected(t.id)} data-template={t.name} {...(minutesIds.has(t.id) ? { 'data-minutes-template': t.name } : {})}>
                    <span className="documents-row-title">{t.name}</span>
                    <span className="documents-row-meta small">
                      {t.methodKey ? `${t.typeLabel ?? t.typeKey} · ${t.methodName ?? t.methodKey}` : MOTS.sansMethode} · {originLabel(t)}
                      {origins.template(t.id) ? ` · ${origins.template(t.id)}` : ''}
                      {t.scope === 'library' ? ' · bibliothèque générique' : ''}
                    </span>
                    <span className="documents-row-badges">
                      {t.publishedVersion !== null ? <Badge tone="success">Publiée v{t.publishedVersion}</Badge> : <Badge tone="warning">Non publiée</Badge>}
                      {t.draftVersion !== null && <Badge tone="info">Brouillon v{t.draftVersion}</Badge>}
                      {minutesIds.has(t.id) && <Badge tone="neutral">Compte rendu</Badge>}
                      {t.archived && <Badge tone="muted">Archivé</Badge>}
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
        )}
        <section className="documents-detail" aria-label="Modèle sélectionné" data-template-detail>
          {current ? (
            <TemplateView key={current} templateId={current} onCopied={show} minutesIntent={minutesIntent === current} onWrite={(versionId, minutes) => setWriting({ templateId: current, versionId, minutes })} />
          ) : (
            <EmptyState title={templates.length || !list.data ? 'Sélectionnez un modèle' : noTemplate && examples ? MOTS.aucunModeleAVous(examples) : 'Aucun modèle de document'}>
              {templates.length || !list.data ? 'Sa fiche s’ouvre ici.' : noTemplate && examples ? MOTS.aucunModeleAVousSuite : 'Choisissez Word, Excel ou PowerPoint ci-dessus pour créer le premier.'}
            </EmptyState>
          )}
        </section>
      </div>
      )}
      {creating === 'message' && (
        <CreateMessageDialog
          onClose={() => setCreating(null)}
          onCreated={(t) => {
            setCreating(null);
            setMessage(t);
          }}
        />
      )}
      {creating && creating !== 'message' && (
        <CreateTemplateDialog
          format={creating}
          onClose={() => setCreating(null)}
          onCreated={(t) => {
            setCreating(null);
            setWriting({ templateId: t.id, versionId: t.versions.at(-1)!.id, minutes: false });
          }}
        />
      )}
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
