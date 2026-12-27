/**
 * Accueil du Studio (D-625) : un geste par chose à créer, puis les derniers modèles et brouillons. Les gestes s'ouvrent dans
 * leur propre page (« Modèles de documents », « Méthodes ») : rien n'est créé ici.
 */
import { useContext } from 'react';
import type { CharterRead } from '../../../core/contracts/api/documents';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useCharter } from '../../components/charter';
import { formatDayOf } from '../../components/dates';
import { MenuIcon } from '../../components/icons';
import { Badge, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { NavigationContext, NEW_FORM_ANCHOR, type Route } from '../../shell/navigation';
import { useMessageTemplates } from '../../components/message-templates';
import { CreateCard } from '../../components/CreateCard';
import { useWorkTemplates } from '../../components/work-templates/use-work-templates';
import { recentItems } from './recent';

const create = (what: string): Route => ({ kind: 'section', key: 'documents', anchor: `creer-${what}` });

const CARDS: readonly { key: string; label: string; hint: string; route: Route }[] = [
  { key: 'docx', label: 'Modèle Word', hint: 'Note, fiche, procédure, compte rendu', route: create('docx') },
  { key: 'xlsx', label: 'Modèle Excel', hint: 'Tableau de suivi, grille à remplir', route: create('xlsx') },
  { key: 'pptx', label: 'Modèle PowerPoint', hint: 'Point d’avancement, demande de décision', route: create('pptx') },
  { key: 'message', label: 'Modèle de message', hint: 'Mail, Teams, relance, invitation', route: create('message') },
  { key: 'diagram', label: 'Modèle de schéma', hint: 'Carte d’idées, procédure, organigramme, tableau blanc', route: { kind: 'section', key: 'diagram-templates', anchor: 'creer' } },
  { key: 'project-template', label: 'Modèle de projet', hint: 'Tâches, durées, enchaînements et rôles', route: { kind: 'section', key: 'project-templates', anchor: 'creer' } },
  { key: 'form', label: 'Formulaire à remplir', hint: 'Une demande, saisie par quelqu’un sans Project OS', route: { kind: 'section', key: 'requests', anchor: NEW_FORM_ANCHOR } },
  { key: 'method', label: 'Méthode de projet', hint: 'Étapes, champs, statuts et règles', route: { kind: 'section', key: 'studio' } },
];

/** La charte (D-690) habille ce qui se crée au-dessus : son état, et le chemin pour la régler. */
function CharterLine({ read }: { read: CharterRead }) {
  const navigate = useContext(NavigationContext)?.navigate;
  const c = read.charter;
  return (
    <button type="button" className="studio-home-charter" onClick={() => navigate?.({ kind: 'section', key: 'charter' })} data-testid="studio-home-charter">
      <MenuIcon entryKey="charter" />
      <span>
        <strong>Charte de vos documents</strong>
        <span className="small muted">{c ? `Titres en ${c.titleFont}, texte en ${c.textFont}${read.logo ? ', avec votre logo' : ''}` : 'Donnez la même allure à tous : logo, couleurs, polices, en-tête et pied de page'}</span>
      </span>
      {c && <span className="studio-home-swatches" aria-hidden="true">{[c.accent, c.second].map((x, i) => <span key={i} style={{ background: `#${x}` }} />)}</span>}
    </button>
  );
}

export function StudioHomePage() {
  const charter = useCharter();
  const navigate = useContext(NavigationContext)?.navigate;
  const templates = useQuery(() => call('documents.listTemplates', {}), [], (n) => n.some((x) => x.entityKind === 'document_template'));
  const messages = useMessageTemplates();
  const diagrams = useQuery(() => call('documents.listDiagramTemplates', {}), [], (n) => n.some((x) => x.entityKind === 'diagram_template'));
  const plans = useQuery(() => call('projecttemplate.list', {}), [], (n) => n.some((x) => x.entityKind === 'project_template'));
  const others = useWorkTemplates();
  const methods = useQuery(() => call('methods.list'), [], (n) => n.some((x) => x.entityKind === 'method'));
  const error = templates.error ?? messages.error ?? diagrams.error ?? plans.error ?? others.error ?? methods.error;
  const loaded = !!templates.data && !!messages.data && !!diagrams.data && !!plans.data && !!others.data && !!methods.data;
  const recent = recentItems(templates.data ?? [], messages.data ?? [], methods.data ?? [], diagrams.data ?? [], plans.data ?? [], others.data ?? []);
  return (
    <div className="page studio-home">
      <header className="page-header">
        <h1>Que voulez-vous créer ?</h1>
      </header>
      <div className="studio-home-cards">
        {CARDS.map((c) => (
          <CreateCard key={c.key} kind={c.key} label={c.label} hint={c.hint} onClick={() => navigate?.(c.route)} />
        ))}
      </div>
      {charter.data && <CharterLine read={charter.data} />}
      <section aria-labelledby="studio-home-recent">
        <h2 id="studio-home-recent">Modifiés récemment</h2>
        <ErrorBanner error={error} />
        {!loaded && !error && <Spinner />}
        {loaded && recent.length === 0 && <EmptyState title="Rien à reprendre pour l’instant">Vos modèles et vos brouillons de méthode s’afficheront ici.</EmptyState>}
        {recent.length > 0 && (
          <ul className="studio-home-recent">
            {recent.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => navigate?.(r.route)}>
                  <span className="studio-home-title">{r.title}</span>
                  <span className="small muted">{r.kind}</span>
                  <span>{r.draft && <Badge tone="info">À finir</Badge>}</span>
                  <span className="small muted">{formatDayOf(r.at)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
