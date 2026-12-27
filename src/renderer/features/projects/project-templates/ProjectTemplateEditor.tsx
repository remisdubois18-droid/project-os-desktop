/**
 * Éditeur d'un modèle de projet (D-697) : les rôles, puis les éléments dans leur ordre, avec leurs jours, ce qu'ils attendent et qui les tient. Un
 * élément s'ouvre d'un clic. Rien n'est écrit avant « Enregistrer ».
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectTemplate } from '../../../../core/contracts/api/projecttemplates';
import { createWorkCalendar } from '../../../../core/domain/workdays';
import { findType } from '../../../../core/domain/method-model';
import { changeField } from '../../../../core/domain/field-rules';
import { plural } from '../../../../core/domain/text';
import {
  addRole, dayLabel, heldBy, nameRoles, planFromTemplate, PROJECT_TEMPLATE_ITEMS_MAX, PROJECT_TEMPLATE_ROLE_LABEL_MAX, PROJECT_TEMPLATE_ROLES_MAX, PROJECT_TEMPLATE_TITLE_MAX,
  removeItem, removeRole, renameRole, setMethodRole, setPhaseEnd, setSheetRole, shownSpans, type ProjectTemplateContent, type TemplateLosses,
} from '../../../../core/project-templates';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { ApiError, call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { confirmLeaveGuards, useDirtyGuard } from '../../../components/leave-guard';
import { useInTeam } from '../../../components/message-templates';
import { Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../../components/ui';
import { FieldInput } from '../../../components/FieldInput';
import { useRunner } from '../../../components/use-runner';
import type { CopyCall } from '../project-copy/project-copy-run';
import { readTemplateMethod } from './project-template-run';
import { readDay, shownDay, TemplateItemDialog } from './TemplateItemDialog';
import { lossSentences, METHOD_GONE } from './template-texts';

export function ProjectTemplateEditor({ id, onClose, onCopied }: { id: string; onClose: () => void; onCopied: (id: string) => void }) {
  // Lu une fois : un changement venu d'ailleurs ne remplace pas la saisie, il est dit à l'enregistrement.
  const read = useQuery(async () => {
    const { content, ...template } = await call('projecttemplate.read', { id });
    const method = await readTemplateMethod(call as unknown as CopyCall, content);
    return { template, name: content.methodName, method };
  }, [id], () => false);
  const { data } = read;
  if (data?.method) {
    const { record, content, lost } = data.method;
    return <Editor template={data.template} def={record.definition} content={{ ...content, methodVersion: record.version, methodName: record.name }} lost={lost} onClose={onClose} onCopied={onCopied} />;
  }
  return (
    <div className="page">
      <header className="template-editor-head">
        <Button variant="ghost" onClick={onClose}>Retour aux modèles</Button>
        {data && <h1>{data.template.title}</h1>}
      </header>
      <ErrorBanner error={read.error} />
      {data ? <p className="rule rule-warning" role="alert">{METHOD_GONE} Méthode attendue : « {data.name} ».</p> : !read.error && <Spinner />}
    </div>
  );
}

const EVERY_DAY = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] });

/** Ce que la méthode exige et que ni le modèle ni un rôle ne dit : le projet ne pourrait pas être créé. */
export function templateGaps(content: ProjectTemplateContent, def: MethodDefinition): { title: string; message: string }[] {
  const planned = planFromTemplate({ content, def, startsOn: '2100-01-01', calendar: EVERY_DAY, people: new Map(content.roles.map((r) => [r.key, `Rôle ${r.key}`])) });
  return planned.ok ? planned.obstacles : [];
}

/** Le jour tapé, posé dès qu'il se lit ; vide : aucune fin prévue. */
function PhaseEnd({ id, label, day, onChange }: { id: string; label: string; day: number | null; onChange: (day: number | null) => void }) {
  const [text, setText] = useState(day === null ? '' : shownDay(day));
  const isWrong = text.trim() !== '' && readDay(text) === null;
  return (
    <FormField label={label} htmlFor={id} error={isWrong ? 'Écrivez un nombre entier, sauf 0.' : undefined}>
      <input
        id={id}
        type="number"
        step={1}
        value={text}
        placeholder="Aucune"
        onChange={(e) => {
          setText(e.target.value);
          const n = readDay(e.target.value);
          if (n !== null || e.target.value.trim() === '') onChange(n);
        }}
      />
    </FormField>
  );
}

interface Draft {
  title: string;
  content: ProjectTemplateContent;
}

function Editor({ template, def, content: first, lost, onClose, onCopied }: {
  template: Omit<ProjectTemplate, 'content'>;
  def: MethodDefinition;
  content: ProjectTemplateContent;
  lost: TemplateLosses;
  onClose: () => void;
  onCopied: (id: string) => void;
}) {
  const [base, setBase] = useState<Draft & { rev: number; shared: boolean }>(() => ({ title: template.title, content: first, rev: template.rev, shared: template.shared }));
  const [draft, setDraft] = useState<Draft>(() => ({ title: template.title, content: base.content }));
  const { content } = draft;
  const [editing, setEditing] = useState<{ key: string | null; turn: number } | null>(null);
  const { run, error, setError, busy } = useRunner({ once: true });
  // Un champ de la fiche vidé reste montré : on peut le remplir de nouveau.
  const [sheetKeys] = useState(() => new Set(Object.keys(first.projectFields)));
  const inTeam = useInTeam();
  const isDirty = draft.title !== base.title || draft.content !== base.content;
  const latest = useRef({ draft, base, isDirty });
  latest.current = { draft, base, isDirty };
  const setContent = (next: ProjectTemplateContent) => setDraft((d) => ({ ...d, content: next }));

  /** Un rôle sans nom ne se garde pas : ce qu'il tient serait perdu. */
  const hasNameless = (c: ProjectTemplateContent): boolean => {
    if (!c.roles.some((r) => r.label.trim() === '' && heldBy(c, r.key) > 0)) return false;
    setError(new ApiError('VALIDATION', 'Un rôle sans nom tient des éléments. Nommez-le ou retirez-le, puis enregistrez.'));
    return true;
  };
  const save = async (): Promise<boolean> => {
    const { draft: sent, base: from } = latest.current;
    if (hasNameless(sent.content)) return false;
    // Un rôle sans nom ni usage ne se garde pas ; deux rôles du même nom n'en font qu'un.
    const clean = nameRoles(sent.content, new Map());
    const done = await run(() => call('projecttemplate.update', { id: template.id, title: sent.title.trim(), content: clean, rev: from.rev }), 'Modèle enregistré');
    if (!done) return false;
    setBase({ title: done.title, content: clean, rev: done.rev, shared: done.shared });
    // Ce qui s'est tapé pendant l'envoi reste.
    setDraft((d) => ({ title: d.title === sent.title ? done.title : d.title, content: d.content === sent.content ? clean : d.content }));
    return true;
  };
  useDirtyGuard(isDirty, draft.title.trim() ? save : undefined, 'save');
  const quick = useRef(save);
  quick.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.repeat || e.key.toLowerCase() !== 's' || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (latest.current.isDirty && latest.current.draft.title.trim()) void quick.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  const back = async () => {
    if (!isDirty || (await confirmLeaveGuards())) onClose();
  };
  const saveCopy = async () => {
    if (hasNameless(content)) return;
    const title = `${draft.title.trim().slice(0, PROJECT_TEMPLATE_TITLE_MAX - 8)} (copie)`;
    const made = await run(() => call('projecttemplate.create', { title, content: nameRoles(content, new Map()) }), 'Copie enregistrée');
    if (made) onCopied(made.id);
  };

  const roleList = useRef<HTMLUListElement>(null);
  const spans = useMemo(() => shownSpans(content, def), [content, def]);
  // Refait tout le projet d'essai : jamais pendant la frappe.
  const settled = useDeferredValue(content);
  const gaps = useMemo(() => templateGaps(settled, def), [settled, def]);
  const sheetPeople = def.projectFields.filter((f) => f.type === 'person' && !f.formula);
  const sheetFields = def.projectFields.filter((f) => sheetKeys.has(f.key));
  const [from, to] = useMemo(() => {
    const all = [...spans.values()];
    return [Math.min(0, ...all.map((s) => s.start)), Math.max(0, ...all.map((s) => s.end))];
  }, [spans]);
  const roleLabel = new Map(content.roles.map((r) => [r.key, r.label]));
  const titleOf = new Map(content.items.map((i) => [i.key, i.title]));
  const parentOf = new Map(content.items.map((i) => [i.key, i.parent]));
  const waits = new Map<string, string[]>();
  for (const l of content.links) waits.set(l.from, [...(waits.get(l.from) ?? []), titleOf.get(l.to)!]);
  const depth = (key: string): number => {
    let n = 0;
    for (let p = parentOf.get(key); p !== undefined; p = parentOf.get(p)) n += 1;
    return n;
  };
  const losses = lossSentences(lost);
  const isFull = content.items.length >= PROJECT_TEMPLATE_ITEMS_MAX;
  return (
    <div className="page project-template-editor" data-testid="project-template-editor">
      <header className="template-editor-head">
        <Button variant="ghost" onClick={() => void back()}>Retour aux modèles</Button>
        <h1>{base.title}</h1>
        <span className="small muted" role="status">
          {isDirty ? 'Modifications non enregistrées' : 'Tout est enregistré'}
          {inTeam && ` · ${base.shared ? 'Toute l’équipe voit ce modèle' : 'Sur cet ordinateur seulement'}`}
        </span>
        <Button disabled={busy || !draft.title.trim()} onClick={() => void saveCopy()}>Enregistrer une copie…</Button>
        <Button variant="primary" data-shortcut="save" disabled={busy || !isDirty || !draft.title.trim()} onClick={() => void save()}>Enregistrer</Button>
      </header>
      <ErrorBanner error={error} />
      {losses.length > 0 && <p className="rule rule-warning" role="status">La méthode a changé depuis ce modèle. Si vous enregistrez, ceci sera retiré : {losses.join(' ')}</p>}
      {gaps.length > 0 && (
        <p className="rule rule-warning" role="status" data-testid="project-template-gaps">
          <strong>À compléter pour créer un projet :</strong> {gaps.slice(0, 3).map((g) => `« ${g.title} » : ${g.message}`).join(' ')}{gaps.length > 3 && ` Et ${gaps.length - 3} de plus.`}
        </p>
      )}
      <FormField label="Nom du modèle" htmlFor="pte-title" required>
        <input id="pte-title" value={draft.title} maxLength={PROJECT_TEMPLATE_TITLE_MAX} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
      </FormField>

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
        <p className="small muted">À la création du projet, vous direz qui tient chaque rôle.</p>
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
        {content.roles.length > 0 && (def.projectRoles ?? []).length + sheetPeople.length > 0 && (
          <div className="form-grid project-template-method-roles">
            {(def.projectRoles ?? []).map((m) => (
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
          <Button size="sm" disabled={isFull} title={isFull ? `Un modèle a ${PROJECT_TEMPLATE_ITEMS_MAX} éléments au plus.` : undefined} onClick={() => setEditing({ key: null, turn: 0 })}>Ajouter un élément</Button>
        </div>
        {content.items.length === 0 ? (
          <EmptyState title="Aucun élément">Ajoutez la première tâche, sa durée et l’étape où elle se fait.</EmptyState>
        ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="pte-items">
            <table className="table project-template-table" aria-labelledby="pte-items">
              <thead>
                <tr><th>Élément</th><th>Étape</th><th>Jours</th><th>Durée</th><th>Planning</th><th>Après</th><th>Rôle</th></tr>
              </thead>
              <tbody>
                {content.items.map((i) => {
                  const span = spans.get(i.key);
                  return (
                    <tr key={i.key} data-template-item={i.title}>
                      <td>
                        <span style={{ paddingInlineStart: `${depth(i.key) * 18}px` }}>
                          <button type="button" className="link-button" onClick={() => setEditing({ key: i.key, turn: 0 })}>{i.title}</button>
                        </span>{' '}
                        <span className="small muted">{findType(def, i.typeKey)?.label}</span>
                      </td>
                      <td>{def.phases.find((p) => p.key === i.phase)?.label ?? '—'}</td>
                      <td>{!span ? '—' : span.start === span.end ? dayLabel(span.start) : `${dayLabel(span.start)} à ${span.end >= 0 ? span.end + 1 : dayLabel(span.end)}`}</td>
                      <td>{span ? plural(span.end - span.start + 1, 'jour', 'jours') : '—'}</td>
                      <td className="project-template-track" aria-hidden="true">
                        {span && <span style={{ insetInlineStart: `${((span.start - from) / (to - from + 1)) * 100}%`, width: `${((span.end - span.start + 1) / (to - from + 1)) * 100}%` }} />}
                      </td>
                      <td>{(waits.get(i.key) ?? []).join(', ') || '—'}</td>
                      <td>{[...new Set(Object.values(i.people).flat())].map((r) => roleLabel.get(r) || 'Rôle sans nom').join(', ') || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {def.phases.length > 0 && (
        <section aria-labelledby="pte-phases">
          <h2 id="pte-phases">Fin prévue des étapes</h2>
          <p className="small muted">Facultatif. Le jour se compte depuis le début du projet.</p>
          <div className="project-template-phases">
            {def.phases.map((p) => (
              <PhaseEnd key={p.key} id={`pte-ph-${p.key}`} label={p.label} day={content.phases.find((x) => x.phaseKey === p.key)?.day ?? null} onChange={(day) => setContent(setPhaseEnd(content, p.key, day))} />
            ))}
          </div>
        </section>
      )}
      {sheetFields.length > 0 && (
        <section aria-labelledby="pte-sheet">
          <h2 id="pte-sheet">Fiche des projets créés</h2>
          {sheetFields.map((f) => (
            <FormField key={f.key} label={f.label} htmlFor={`pte-f-${f.key}`}>
              <FieldInput
                def={f}
                id={`pte-f-${f.key}`}
                value={content.projectFields[f.key]}
                siblings={content.projectFields}
                onChange={(v) => {
                  const next = changeField(def.projectFields, content.projectFields, f.key, v);
                  setContent({ ...content, projectFields: Object.fromEntries(Object.entries(next).filter(([, x]) => x !== null && x !== '' && !(Array.isArray(x) && x.length === 0))) });
                }}
              />
            </FormField>
          ))}
        </section>
      )}
      <FormField label="Description des projets créés" htmlFor="pte-description" hint="Facultative. Elle se change ensuite dans chaque projet.">
        <textarea id="pte-description" rows={3} maxLength={10000} value={content.description} onChange={(e) => setContent({ ...content, description: e.target.value })} />
      </FormField>
      {editing && (
        <TemplateItemDialog
          key={`${editing.key}-${editing.turn}`}
          content={content}
          def={def}
          itemKey={editing.key}
          onClose={() => setEditing(null)}
          onRemove={(key) => {
            setContent(removeItem(content, key));
            setEditing(null);
          }}
          onApply={(next, addAnother) => {
            setContent(next);
            setEditing(addAnother && next.items.length < PROJECT_TEMPLATE_ITEMS_MAX ? { key: null, turn: editing.turn + 1 } : null);
          }}
        />
      )}
    </div>
  );
}
