/**
 * Rôles et éléments d'un modèle (D-697, D-736), communs au modèle de projet et au modèle de tâche. Les éléments se lisent rangés les uns dans les
 * autres ; on les monte, on les descend, et un clic ouvre leur fiche. Un modèle de tâche (`single`) a un seul sommet et aucune étape.
 */
import { useMemo, useRef, useState } from 'react';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { findType } from '../../../../core/domain/method-model';
import { plural } from '../../../../core/domain/text';
import { pushTo } from '../../../../core/domain/grouping';
import {
  addRole, canMove, dayLabel, heldBy, inOrder, moveItem, PROJECT_TEMPLATE_ITEMS_MAX, PROJECT_TEMPLATE_ROLE_LABEL_MAX, PROJECT_TEMPLATE_ROLES_MAX,
  removeItem, removeRole, removeRunsheet, renameRole, setMethodRole, setSheetRole, shownSpans, type ProjectTemplateContent,
} from '../../../../core/project-templates';
import { Button, EmptyState, FormField } from '../../../components/ui';
import { TemplateItemDialog } from './TemplateItemDialog';
import { TemplatePlanning } from './TemplatePlanning';
import '../wbs/wbs.css';
import './project-templates.css';

export const NAMELESS_ROLE = 'Un rôle sans nom tient des éléments. Nommez-le ou retirez-le, puis enregistrez.';
/** Un rôle sans nom ne se garde pas : ce qu'il tient serait perdu. */
export const hasNameless = (c: ProjectTemplateContent): boolean => c.roles.some((r) => r.label.trim() === '' && heldBy(c, r.key) > 0);

/** Affichage choisi, gardé jusqu'à la fermeture de l'application ; jamais écrit. */
let lastView: 'planning' | 'table' = 'planning';

export function TemplateComposer({ content, def, single = false, onChange: setContent, onOpenMeeting }: { content: ProjectTemplateContent; def: MethodDefinition; single?: boolean; onChange: (next: ProjectTemplateContent) => void; onOpenMeeting?: (at: number) => void }) {
  const [view, setView] = useState(lastView);
  const [editing, setEditing] = useState<{ key: string | null; turn: number } | null>(null);
  const roleList = useRef<HTMLUListElement>(null);
  const spans = useMemo(() => shownSpans(content, def), [content, def]);
  const sheetPeople = single ? [] : def.projectFields.filter((f) => f.type === 'person' && !f.formula);
  const methodRoles = single ? [] : (def.projectRoles ?? []);
  const [from, to] = useMemo(() => {
    const all = [...spans.values()];
    return [Math.min(0, ...all.map((s) => s.start)), Math.max(0, ...all.map((s) => s.end))];
  }, [spans]);
  const roleLabel = new Map(content.roles.map((r) => [r.key, r.label]));
  const titleOf = new Map(content.items.map((i) => [i.key, i.title]));
  const parentOf = new Map(content.items.map((i) => [i.key, i.parent]));
  const waits = new Map<string, string[]>();
  for (const l of content.links) pushTo(waits, l.from, `${titleOf.get(l.to)!}${l.lag ? ` (${l.lag > 0 ? '+' : ''}${l.lag} j)` : ''}`);
  const depth = (key: string): number => {
    let n = 0;
    for (let p = parentOf.get(key); p !== undefined; p = parentOf.get(p)) n += 1;
    return n;
  };
  const isFull = content.items.length >= PROJECT_TEMPLATE_ITEMS_MAX;
  const hasPhases = !single && def.phases.length > 0;
  return (
    <>
      <section aria-labelledby="pte-roles">
        <div className="project-template-head">
          <h2 id="pte-roles">Rôles</h2>
          <Button
            size="sm"
            disabled={content.roles.length >= PROJECT_TEMPLATE_ROLES_MAX}
            onClick={() => {
              setContent(addRole(content, '').content);
              requestAnimationFrame(() => roleList.current?.querySelector<HTMLElement>('li:last-child input')?.focus());
            }}
          >
            Ajouter un rôle
          </Button>
        </div>
        <p className="small muted">{single ? 'En vous servant du modèle' : 'À la création du projet'}, vous direz qui tient chaque rôle.</p>
        {content.roles.length > 0 && (
          <ul className="project-template-roles" ref={roleList}>
            {content.roles.map((r, n) => {
              const held = heldBy(content, r.key);
              return (
                <li key={r.key}>
                  <input aria-label={`Nom du rôle ${n + 1}`} value={r.label} maxLength={PROJECT_TEMPLATE_ROLE_LABEL_MAX} placeholder="Nom du rôle" onChange={(e) => setContent(renameRole(content, r.key, e.target.value))} />
                  <span className="project-template-role-end">
                    <span className="small muted">{held > 0 ? plural(held, 'usage', 'usages') : 'pas encore utilisé'}</span>
                    <Button size="sm" variant="ghost" aria-label={`Retirer le rôle ${r.label || n + 1}`} onClick={() => setContent(removeRole(content, r.key))}>Retirer</Button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {content.roles.length > 0 && methodRoles.length + sheetPeople.length > 0 && (
          <div className="form-grid project-template-method-roles">
            {methodRoles.map((m) => (
              <FormField key={m.key} label={`${m.label} : tenu par`} htmlFor={`pte-mr-${m.key}`}>
                <select id={`pte-mr-${m.key}`} value={content.methodRoles[m.key] ?? ''} onChange={(e) => setContent(setMethodRole(content, m.key, e.target.value || null))}>
                  <option value="">À attribuer plus tard</option>
                  {content.roles.map((r) => <option key={r.key} value={r.key}>{r.label || 'Rôle sans nom'}</option>)}
                </select>
              </FormField>
            ))}
            {sheetPeople.map((f) => (
              <FormField key={f.key} label={`${f.label} (fiche du projet) : tenu par`} htmlFor={`pte-sp-${f.key}`}>
                <select id={`pte-sp-${f.key}`} value={content.projectPeople[f.key]?.[0] ?? ''} onChange={(e) => setContent(setSheetRole(content, f.key, e.target.value || null))}>
                  <option value="">À remplir plus tard</option>
                  {content.roles.map((r) => <option key={r.key} value={r.key}>{r.label || 'Rôle sans nom'}</option>)}
                </select>
              </FormField>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="pte-items">
        <div className="project-template-head">
          <h2 id="pte-items">Éléments</h2>
          <div className="wbs-switch" role="radiogroup" aria-label="Affichage des éléments">
            {(['planning', 'table'] as const).map((v) => (
              <label key={v} className={`wbs-switch-option${view === v ? ' is-checked' : ''}`}>
                <input
                  type="radio"
                  name="template-view"
                  checked={view === v}
                  onChange={() => {
                    lastView = v;
                    setView(v);
                  }}
                />
                <span>{v === 'planning' ? 'Planning' : 'Tableau'}</span>
              </label>
            ))}
          </div>
          <Button size="sm" disabled={isFull} title={isFull ? `Un modèle a ${PROJECT_TEMPLATE_ITEMS_MAX} éléments au plus.` : undefined} onClick={() => setEditing({ key: null, turn: 0 })}>Ajouter un élément</Button>
        </div>
        {view === 'planning' ? (
          <TemplatePlanning content={content} def={def} single={single} onChange={setContent} onOpen={(key) => setEditing({ key, turn: 0 })} onOpenMeeting={onOpenMeeting} />
        ) : content.items.length === 0 ? (
          <EmptyState title="Aucun élément">Ajoutez la première tâche, sa durée et l’étape où elle se fait.</EmptyState>
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="pte-items">
            <table className="table project-template-table" aria-labelledby="pte-items">
              <thead>
                <tr><th>Élément</th>{hasPhases && <th>Étape</th>}<th>Jours</th><th>Durée</th><th>Planning</th><th>Après</th><th>Rôle</th><th>Ordre</th></tr>
              </thead>
              <tbody>
                {inOrder(content).map((i) => {
                  const span = spans.get(i.key);
                  return (
                    <tr key={i.key} data-template-item={i.title}>
                      <td>
                        <span style={{ paddingInlineStart: `${depth(i.key) * 18}px` }}>
                          <button type="button" className="link-button" onClick={() => setEditing({ key: i.key, turn: 0 })}>{i.title}</button>
                        </span>{' '}
                        <span className="small muted">{findType(def, i.typeKey)?.label}</span>
                      </td>
                      {hasPhases && <td>{def.phases.find((p) => p.key === i.phase)?.label ?? '—'}</td>}
                      <td>{!span ? '—' : span.start === span.end ? dayLabel(span.start) : `${dayLabel(span.start)} à ${span.end >= 0 ? span.end + 1 : dayLabel(span.end)}`}</td>
                      <td>{span ? plural(span.end - span.start + 1, 'jour', 'jours') : '—'}</td>
                      <td className="project-template-track" aria-hidden="true">
                        {span && <span style={{ insetInlineStart: `${((span.start - from) / (to - from + 1)) * 100}%`, width: `${((span.end - span.start + 1) / (to - from + 1)) * 100}%` }} />}
                      </td>
                      <td>{(waits.get(i.key) ?? []).join(', ') || '—'}</td>
                      <td>{[...new Set(Object.values(i.people).flat())].map((r) => roleLabel.get(r) || 'Rôle sans nom').join(', ') || '—'}</td>
                      <td className="project-template-order">
                        <Button size="sm" variant="ghost" aria-label={`Monter ${i.title}`} title="Monter" disabled={!canMove(content, i.key, -1)} onClick={() => setContent(moveItem(content, i.key, -1))}>↑</Button>
                        <Button size="sm" variant="ghost" aria-label={`Descendre ${i.title}`} title="Descendre" disabled={!canMove(content, i.key, 1)} onClick={() => setContent(moveItem(content, i.key, 1))}>↓</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {content.runsheets && (
        <section aria-labelledby="pte-runsheets">
          <h2 id="pte-runsheets">Déroulés</h2>
          <p className="small muted">{single ? 'Créés avec la tâche' : 'Créés avec le projet'}, avec toutes leurs étapes. Ils se modifient ensuite dans le projet.</p>
          <ul className="project-template-after">
            {content.runsheets.map((r, n) => (
              <li key={n}>
                {r.title} <span className="small muted">{[`${dayLabel(r.day)} à ${r.time}`, plural(r.steps.length, 'étape', 'étapes'), r.item !== undefined && `pour ${titleOf.get(r.item)}`].filter(Boolean).join(', ')}</span>
                <Button size="sm" variant="ghost" aria-label={`Retirer le déroulé ${r.title}`} onClick={() => setContent(removeRunsheet(content, n))}>Retirer</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {editing && (
        <TemplateItemDialog
          key={`${editing.key}-${editing.turn}`}
          content={content}
          def={def}
          single={single}
          itemKey={editing.key}
          onClose={() => setEditing(null)}
          onRemove={(key) => {
            setContent(removeItem(content, def, key));
            setEditing(null);
          }}
          onApply={(next, addAnother) => {
            setContent(next);
            setEditing(addAnother && next.items.length < PROJECT_TEMPLATE_ITEMS_MAX ? { key: null, turn: editing.turn + 1 } : null);
          }}
        />
      )}
    </>
  );
}
