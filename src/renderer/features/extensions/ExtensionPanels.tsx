/**
 * Panneaux d'extension (`ui.panel`, mission 3 du chantier N, ADR-N8) dans les emplacements du pré-câblage P3-7 (accueil
 * de l'espace, écran d'un projet). Le cadre est rendu par l'application et n'est pas remplaçable (nom assaini,
 * identifiant, éditeur vérifié ou « non vérifiée », « contenu fourni par l'extension ») ; la description est
 * **revalidée** par le schéma fermé avant rendu, puis rendue avec les seuls composants de l'application : le texte de
 * l'extension n'apparaît qu'en enfant texte React, isolé (`<bdi>`), jamais dans un attribut (`href`, `src`, `style`,
 * `className`, `id`, `data-*`, `aria-*`, `title`, `placeholder`, `alt`, `value`). Aucun rendu automatique : « Afficher » ou « Actualiser » lance une exécution.
 */
import { useState } from 'react';
import type { ExtensionAppliedWrites, ExtensionPanelView } from '../../../core/contracts/api/extensions';
import { stripInvisibleChars } from '../../../core/domain/text';
import { panelDescriptionSchema, type PanelBlock, type PanelDescription } from '../../../core/extensions/panel';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, formatDateTime } from '../../components/ui';
import type { ModulePanelContext } from '../types';
import { AppliedWritesNotice } from './AppliedWrites';
import { useCodePlatformGate } from './code-platform';
import { loadExtensionPanels } from './panels-load';
import { RUN_OUTCOME_LABELS } from './labels';

/**
 * Nom d'extension affiché dans le cadre (ADRN8-6) : caractères invisibles de la liste unique (`stripInvisibleChars`, CH-12)
 * remplacés par « ? », jugés dans le nom entier (un emoji composé est gardé) ; lot G du nettoyage, D-274, CH-246.
 */
function safeName(name: string): string {
  return stripInvisibleChars(name.slice(0, 120), { replacement: '?' }) || '?';
}

export function ExtensionPanels({ ctx }: { ctx: ModulePanelContext }) {
  // Droit lu sans trace avant l'appel (MC71-UB-7, U-12) : voir `panels-load.ts`.
  const list = useQuery(() => loadExtensionPanels(ctx), [ctx.placement, ctx.projectId]);
  if (!list.data || list.data.length === 0) return null;
  return (
    <section className="extension-panels" aria-label="Panneaux d’extension">
      {list.data.map((p) => (
        <PanelFrame key={p.extensionId} view={p} ctx={ctx} onChange={list.reload} />
      ))}
    </section>
  );
}

export function PanelFrame({ view, ctx, onChange }: { view: ExtensionPanelView; ctx: ModulePanelContext; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  // Écritures appliquées sans confirmation par la dernière exécution lancée d'ici (R-36).
  const [applied, setApplied] = useState<ExtensionAppliedWrites | null>(null);
  // Revalidation par l'interface (ADRN8-13) : une description hors schéma n'est jamais rendue.
  const parsed = view.description === null ? null : panelDescriptionSchema.safeParse(view.description);
  const description: PanelDescription | null = parsed?.success ? parsed.data : null;
  const act = async (action: string | null) => {
    setBusy(true);
    setError(null);
    setApplied(null);
    try {
      const own = description?.fields?.map((f) => f.id) ?? [];
      const r = await call('extensions.panelAction', {
        id: view.extensionId,
        placement: ctx.placement,
        projectId: ctx.projectId,
        instanceId: view.instanceId,
        action,
        ...(action ? { values: Object.fromEntries(Object.entries(values).filter(([k]) => own.includes(k))) } : {}),
      });
      setApplied(r.run.appliedWrites);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      onChange();
    }
  };
  // REV-IA-5 (a), reprise SEC-2d (C-3) : poste où le code est refusé — « Afficher », « Actualiser » et les actions sont
  // désactivés (aucune exécution refusée inscrite par un clic) ; fermé aussi tant que le statut n'a pas répondu (m-4).
  const gate = useCodePlatformGate();
  const disabled = busy || view.running || gate.blocked;
  const name = safeName(view.name);
  return (
    <article className="extension-panel" aria-label={`Panneau de l’extension ${view.extensionId}`}>
      <header className="extension-panel-frame">
        <span className="small">
          Panneau de l’extension « <bdi>{name}</bdi> » ({view.extensionId}) —{' '}
          {view.verifiedPublisher ? (
            <>
              éditeur vérifié : <bdi>{safeName(view.verifiedPublisher)}</bdi>
            </>
          ) : (
            <Badge tone="warning">non vérifiée</Badge>
          )}{' '}
          — contenu fourni par l’extension
        </span>
        <Button size="sm" disabled={disabled} onClick={() => void act(null)}>
          {view.instanceId ? 'Actualiser' : 'Afficher'}
        </Button>
      </header>
      {view.running && <p className="small muted">Exécution en cours…</p>}
      <ErrorBanner error={error} />
      <AppliedWritesNotice applied={applied} openItem={ctx.openItem} />
      {view.lastIssue && !description && (
        <p className="small muted">
          Rien n’est affiché : exécution {RUN_OUTCOME_LABELS[view.lastIssue.outcome]} — <bdi>{view.lastIssue.message}</bdi>
        </p>
      )}
      {view.description !== null && !description && <p className="small muted">Description refusée (hors du format autorisé) : rien n’est affiché.</p>}
      {description && (
        <div className="extension-panel-body">
          {description.blocks.map((b, i) => (
            <Block key={i} block={b} ctx={ctx} />
          ))}
          {(description.fields ?? []).length > 0 && (
            <fieldset className="extension-panel-fields">
              <legend className="small">
                Valeurs remises à l’extension{view.networkOrigins.length ? ` (qui peut les envoyer à : ${view.networkOrigins.join(', ')})` : ''}
              </legend>
              {(description.fields ?? []).map((f) => (
                <label key={f.id} className="extension-panel-field">
                  <bdi>{f.label}</bdi>{' '}
                  {f.kind === 'choice' ? (
                    // Valeur d'option = son rang (M3-N-8) : le texte de l'extension n'est jamais dans un attribut.
                    <select
                      value={values[f.id] === undefined ? '' : String(f.options.indexOf(values[f.id]!))}
                      onChange={(e) => setValues({ ...values, [f.id]: e.target.value === '' ? '' : (f.options[Number(e.target.value)] ?? '') })}
                      disabled={disabled}
                    >
                      <option value="">—</option>
                      {f.options.map((o, i) => (
                        <option key={i} value={String(i)}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input type="text" maxLength={500} autoComplete="off" value={values[f.id] ?? ''} onChange={(e) => setValues({ ...values, [f.id]: e.target.value })} disabled={disabled} />
                  )}
                </label>
              ))}
            </fieldset>
          )}
          {(description.actions ?? []).length > 0 && (
            <div className="extension-panel-actions">
              {(description.actions ?? []).map((a) => (
                <Button key={a.id} size="sm" disabled={disabled} onClick={() => void act(a.id)}>
                  <bdi>{a.label}</bdi>
                </Button>
              ))}
            </div>
          )}
          {view.publishedAt && <p className="small muted">Affiché le {formatDateTime(view.publishedAt)}</p>}
        </div>
      )}
    </article>
  );
}

function Block({ block, ctx }: { block: PanelBlock; ctx: ModulePanelContext }) {
  switch (block.kind) {
    case 'heading':
      return (
        <h4 className="extension-panel-heading">
          <bdi>{block.text}</bdi>
        </h4>
      );
    case 'paragraph':
      return (
        <p className="extension-panel-paragraph">
          <bdi>{block.text}</bdi>
        </p>
      );
    case 'note':
      return (
        <p className="extension-panel-note small">
          <bdi>{block.text}</bdi>
        </p>
      );
    case 'list':
      return (
        <ul>
          {block.items.map((t, i) => (
            <li key={i}>
              <bdi>{t}</bdi>
            </li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <table aria-label="Données de l’extension" className="table">
          <thead>
            <tr>
              {block.columns.map((c, i) => (
                <th key={i}>
                  <bdi>{c}</bdi>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>
                    <bdi>{c}</bdi>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'metric':
      return (
        <p className="extension-panel-metric">
          <bdi>{block.label}</bdi> : <strong>{typeof block.value === 'number' ? block.value.toLocaleString('fr-FR') : <bdi>{block.value}</bdi>}</strong>
        </p>
      );
    case 'link':
      return <PanelLink itemId={block.itemId} caption={block.caption} ctx={ctx} />;
    default: {
      const never: never = block;
      return never;
    }
  }
}

/** Lien vers un objet : référence et titre lus par l'interface sous le compte ; la légende de l'extension n'est qu'une légende. */
function PanelLink({ itemId, caption, ctx }: { itemId: string; caption: string | undefined; ctx: ModulePanelContext }) {
  const item = useQuery(() => call('items.get', { id: itemId }), [itemId]);
  if (item.error || (item.data && item.data.deletedAt !== null)) return <p className="small muted">Lien indisponible</p>;
  if (!item.data) return null;
  const it = item.data;
  return (
    <p className="extension-panel-link">
      <Button size="sm" variant="ghost" onClick={() => ctx.openItem(it.projectId, it.id)}>
        {it.ref} — {it.title}
      </Button>
      {caption && (
        <span className="small muted">
          {' '}
          (<bdi>{caption}</bdi>)
        </span>
      )}
    </p>
  );
}
