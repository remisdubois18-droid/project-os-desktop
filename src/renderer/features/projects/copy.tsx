/**
 * Vue « copie partielle » (comptes à portée `partial`, lot L5-3b ; arbitrage REP-20261009-2200-K-U-VUE-PARTIELLE) :
 * un projet rendu d'un document de copie (`project.copy === true`) n'existe pas comme ligne réelle sur ce poste —
 * seuls les éléments que le compte peut lire y sont, en lecture seule. L'écran le dit en permanence, n'affiche
 * aucune écriture, et ne présente jamais un champ absent comme une valeur : auteurs et dates vides rendent « — »,
 * une méthode non résolue « Méthode inconnue sur ce poste », un état absent « — ».
 */
import type { FieldValue, Item, MethodVersionRecord, Project } from '../../../core/contracts/entities';
import { displayValue } from '../../../core/domain/fields';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { Badge, Button, EmptyState, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { COPY_EMPTY_DETAIL, COPY_EMPTY_TITLE, COPY_HISTORY_NOTE, copyScopeCount, methodBadgeLabel, neutralDateTime } from './copy-text';
import { describeItemEvent } from './history-text';
import { RemoteHistory } from './remote-history';
import { StateBadge } from './StateBadge';

export { COPY_EMPTY_DETAIL, COPY_EMPTY_TITLE, COPY_HISTORY_NOTE, copyScopeCount, isCopy, methodBadgeLabel, neutralDateTime } from './copy-text';

/** Bandeau permanent de la page d'un projet en copie (`role="note"`, annoncé « Vue partielle »). */
export function CopyBanner({ projectName }: { projectName: string }) {
  return (
    <div className="banner banner-info" role="note" aria-label="Vue partielle" data-testid="copy-banner">
      <strong>Copie partielle — lecture seule : « {projectName} ».</strong> Vous ne voyez que les éléments que votre compte est
      autorisé à lire ; l’absence d’un élément ne veut pas dire qu’il n’existe pas. Tableau de bord, phases, documents, réunions
      et autres rubriques : non disponibles en vue partielle.
    </div>
  );
}

/**
 * Fiche projet d'une copie : ce que le document porte (nom, référence de méthode) et « — » pour le reste ;
 * aucun formulaire, aucune action (migration, clôture : des écritures).
 */
export function CopyProjectSheet({ project, method }: { project: Project; method: MethodVersionRecord }) {
  const rows: [string, string][] = [
    ['Nom du projet', project.name],
    ['Méthode', methodBadgeLabel(method, project)],
    ['Créé par', project.createdBy || '—'],
    ['Créé le', neutralDateTime(project.createdAt) ?? '—'],
    ['Modifié le', neutralDateTime(project.updatedAt) ?? '—'],
  ];
  return (
    <div className="sheet" data-testid="copy-project-sheet">
      <p className="banner banner-info small" role="note">
        Les champs du projet ne sont pas disponibles en vue partielle.
      </p>
      <table className="table">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Table complète des éléments détenus en copie : seule liste garantie quand la méthode n'offre aucune vue
 * (méthode inconnue sur ce poste) ou qu'un type n'entre dans aucune vue. Lecture seule : pas de colonne
 * d'actions ; état absent → « — » ; type inconnu → sa clé telle que reçue, en discret.
 */
export function CopyItemsTable({ ctx }: { ctx: ProjectContext }) {
  const def = ctx.method.definition;
  const items = [...ctx.items].sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
  const typeLabel = (i: Item) => {
    const type = findType(def, i.typeKey);
    return type ? type.label : <span className="muted">{i.typeKey}</span>;
  };
  return (
    <div className="view view-list" data-view="copie-elements" data-testid="copy-items-table">
      <div className="view-toolbar">
        <span className="muted small">{copyScopeCount(items.length)}</span>
      </div>
      {items.length === 0 ? (
        <EmptyState title={COPY_EMPTY_TITLE}>{COPY_EMPTY_DETAIL}</EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Référence</th>
                <th scope="col">Titre</th>
                <th scope="col">Type d’élément</th>
                <th scope="col">État</th>
                <th scope="col">Modifié le</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id} data-item-ref={i.ref}>
                  <td>
                    <span className="ref">{i.ref}</span>
                  </td>
                  <td>
                    <button type="button" className="link-button" onClick={() => ctx.openItem(i.id)}>
                      {i.title}
                    </button>
                  </td>
                  <td>{typeLabel(i)}</td>
                  <td>
                    <StateBadge workflow={findWorkflow(def, i.typeKey)} state={i.state} />
                  </td>
                  <td>{neutralDateTime(i.updatedAt) ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * Fiche d'un élément de copie (`item.copy === true`) : lecture seule complète — champs tels que reçus
 * (`fields` portés par le document ; libellés de la méthode quand elle est résolue, clés en discret sinon),
 * statut « — » (la copie ne porte pas d'état), provenance neutre, historique du poste puis récupération
 * auprès du point. Jamais de formulaire ni de transition.
 */
export function CopyItemView({ item, method, projectId, onClose }: { item: Item; method: MethodVersionRecord; projectId: string; onClose: () => void }) {
  const type = findType(method.definition, item.typeKey);
  const workflow = findWorkflow(method.definition, item.typeKey);
  // Historique de l'élément : lu seulement si le droit est acquis (lecture sans trace, MC69-U-2) ; `null` = refus sans trace.
  const history = useQuery(() => callIfAllowed('history.list', { entityId: item.id, limit: 50 }, projectId), [item.id]);
  const events = history.data ?? [];
  const fields: { key: string; label: string; text: string }[] = type
    ? type.fields.map((f) => ({ key: f.key, label: f.label, text: displayValue(f, item.fields[f.key]) }))
    : Object.entries(item.fields).map(([key, v]) => ({ key, label: key, text: displayValue(undefined, v as FieldValue) }));
  const created = neutralDateTime(item.createdAt);
  const updated = neutralDateTime(item.updatedAt);
  const byId = new Map([[item.id, item]]);

  return (
    <Modal
      title={`${item.ref} — ${item.title}`}
      onClose={onClose}
      wide
      footer={
        <Button variant="primary" onClick={onClose}>
          Fermer
        </Button>
      }
    >
      <div className="editor" data-testid="copy-item-sheet">
        <div className="editor-main">
          <p>
            <Badge tone="info">Copie partielle — lecture seule</Badge>
          </p>
          {!type && (
            <p className="muted small" role="note">
              La méthode de ce projet est inconnue sur ce poste : les champs sont affichés tels que reçus.
            </p>
          )}
          {fields.length === 0 ? (
            <p className="muted">Aucun champ renseigné dans la copie.</p>
          ) : (
            <table className="table">
              <tbody>
                {fields.map((f) => (
                  <tr key={f.key}>
                    <th scope="row">{type ? f.label : <span className="muted">{f.label}</span>}</th>
                    <td>{f.text || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <aside className="editor-side" aria-label="Statut, provenance et historique">
          <section>
            <h3>Statut</h3>
            <StateBadge workflow={workflow} state={item.state} />
            {method.definition.phases.length > 0 && item.phase === null && <p className="muted small">Phase : —</p>}
          </section>
          <section>
            <h3>Provenance</h3>
            <table className="table small">
              <tbody>
                <tr>
                  <th scope="row">Créée par</th>
                  <td>{item.createdBy || '—'}</td>
                </tr>
                <tr>
                  <th scope="row">Créée le</th>
                  <td>{created ?? '—'}</td>
                </tr>
                <tr>
                  <th scope="row">Modifiée le</th>
                  <td>{updated ?? '—'}</td>
                </tr>
                <tr>
                  <th scope="row">Modifiée par</th>
                  <td>{item.updatedBy || '—'}</td>
                </tr>
              </tbody>
            </table>
            <Badge title="Référence stable, identique dans toutes les vues">{item.ref}</Badge>
          </section>
          <section>
            <h3>Historique</h3>
            <p className="muted small">Historique disponible sur ce poste. {COPY_HISTORY_NOTE}</p>
            {history.data === null && <p className="muted small">Votre compte ne lit pas l’historique de cet élément.</p>}
            {history.error && <p className="muted small">L’historique n’a pas pu être lu : {history.error.message}</p>}
            {history.data !== null && history.data !== undefined && events.length === 0 && <p className="muted small">Aucun événement visible dans votre périmètre.</p>}
            <ol className="history-list">
              {events.map((ev) => (
                <li key={ev.id}>
                  <span className="small muted">
                    {neutralDateTime(ev.at) ?? '—'} · {ev.actorName ?? '—'}
                  </span>
                  <span className="small">{describeItemEvent(ev, type, method, item.typeKey)}</span>
                </li>
              ))}
            </ol>
            <RemoteHistory projectId={projectId} entityId={item.id} method={method} byId={byId} />
          </section>
        </aside>
      </div>
    </Modal>
  );
}
