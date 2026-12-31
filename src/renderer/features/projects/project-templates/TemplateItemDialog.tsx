/**
 * Un élément d'un modèle de projet (D-697) : titre, type, étape, jours, ce qu'il attend, qui le tient, et les réponses que la méthode exige. Rien ne
 * change dans le modèle avant « Appliquer ».
 */
import { useMemo, useState, type FormEvent } from 'react';
import type { FieldValues } from '../../../../core/contracts/entities';
import { CHECKLIST_TEXT_MAX } from '../../../../core/contracts/api/checklists';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { dueKeyOf, startKeyOf } from '../../../../core/domain/automation-dates';
import { changeField, isRequiredNow } from '../../../../core/domain/field-rules';
import { happenedFields, happenedTypes } from '../../../../core/domain/happened-fields';
import { halvesText } from '../../../../core/domain/day-halves';
import { isValidLag, LAG_MAX, LAG_MIN } from '../../../../core/domain/link-timing';
import { findType } from '../../../../core/domain/method-model';
import { CONSTRAINT_LABELS } from '../../../../core/domain/task-constraint';
import { copyableTypes } from '../../../../core/domain/project-copy';
import { addItem, addLink, dayLabel, followable, possibleParents, setLag, setParent, hasDates, hasDuration, PROJECT_TEMPLATE_DAY_MAX, removeLink, setItem, setSpan, spanOf, type ProjectTemplateContent } from '../../../../core/project-templates';
import { FieldInput } from '../../../components/FieldInput';
import { Button, FormField, Modal } from '../../../components/ui';
import { isLinkField, linkedIds } from '../../../../core/domain/link-fields';

/** « Jour 1 » est le début ; un nombre négatif compte les jours avant lui. Il n'y a pas de jour 0. */
export const shownDay = (n: number): string => String(n >= 0 ? n + 1 : n);
export function readDay(text: string): number | null {
  const n = Number(text);
  return /^-?\d+$/.test(text.trim()) && n !== 0 && Math.abs(n) <= PROJECT_TEMPLATE_DAY_MAX ? (n > 0 ? n - 1 : n) : null;
}
/** Jours entre deux éléments ; vide : aucun. */
const readLag = (text: string | undefined): number => ((text ?? '').trim() === '' ? 0 : Number(text));
const readLength = (text: string): number | null => (/^\d+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= PROJECT_TEMPLATE_DAY_MAX ? Number(text) : null);

export function TemplateItemDialog({ content, def, single, itemKey, onApply, onRemove, onClose }: {
  content: ProjectTemplateContent;
  def: MethodDefinition;
  /** Modèle de tâche : tout se range sous un seul élément, sans étape. */
  single: boolean;
  /** `null` : un élément à ajouter. */
  itemKey: string | null;
  onApply: (next: ProjectTemplateContent, addAnother: boolean) => void;
  onRemove: (key: string) => void;
  onClose: () => void;
}) {
  const item = content.items.find((i) => i.key === itemKey);
  const types = copyableTypes(def.objectTypes, happenedTypes(def)).concat(def.objectTypes.filter((t) => t.key === item?.typeKey && happenedTypes(def).has(t.key)));
  const [typeKey, setTypeKey] = useState(item?.typeKey ?? (types.find((t) => t.traits.includes('action')) ?? types[0])?.key ?? '');
  const type = findType(def, typeKey);
  const span = item && spanOf(type, item);
  const [title, setTitle] = useState(item?.title ?? '');
  const [phase, setPhase] = useState(single ? '' : item ? (item.phase ?? '') : (def.phases[0]?.key ?? ''));
  const top = single ? content.items.find((i) => i.parent === undefined)?.key : undefined;
  const isTop = item !== undefined && item.key === top;
  const [parent, setParentKey] = useState(item ? (item.parent ?? '') : (top ?? ''));
  const [start, setStart] = useState(span ? shownDay(span.start) : item ? '' : '1');
  const [length, setLength] = useState(span ? String(span.end - span.start + 1) : '1');
  const [after, setAfter] = useState<string[]>(() => content.links.filter((l) => l.from === itemKey).map((l) => l.to));
  const [lags, setLags] = useState<Record<string, string>>(() => Object.fromEntries(content.links.filter((l) => l.from === itemKey).map((l) => [l.to, String(l.lag ?? 0)])));
  const [refusal, setRefusal] = useState<string | null>(null);
  const [people, setPeople] = useState<Record<string, string[]>>(item?.people ?? {});
  const [fields, setFields] = useState<FieldValues>(item?.fields ?? {});
  const [days, setDays] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(item?.days ?? {}).map(([k, n]) => [k, shownDay(n)])));
  const [refs, setRefs] = useState<Record<string, string | string[]>>(item?.refs ?? {});
  const [lists, setLists] = useState(item?.lists ?? []);
  const [scheduling, setScheduling] = useState(item?.scheduling);
  // Le modèle sans les attentes retirées ici : elles n'empêchent plus un autre rangement.
  const freed = useMemo(() => content.links.reduce((c, l) => (l.from === itemKey && !after.includes(l.to) ? removeLink(c, l.from, l.to) : c), content), [content, itemKey, after]);
  const parents = useMemo(() => possibleParents(freed, itemKey).filter((i) => !after.includes(i.key)), [freed, itemKey, after]);
  const candidates = useMemo(() => followable(itemKey === null ? freed : setParent(freed, def, itemKey, parent || null), itemKey).filter((i) => i.key !== parent), [freed, def, itemKey, parent]);
  const titles = useMemo(() => new Map(content.items.map((i) => [i.key, i.title])), [content]);

  const isParent = content.items.some((i) => i.parent === itemKey && itemKey !== null);
  const [startKey, dueKey] = [startKeyOf(type), dueKeyOf(type)];
  const isDated = hasDates(type) && !isParent;
  const isLong = hasDuration(type);
  const defs = type?.fields ?? [];
  // Ce qui dira un jour ce qui est arrivé (accord donné, matériel remis) ne se prépare pas dans un modèle (D-860).
  const facts = happenedFields(def, typeKey);
  const personFields = defs.filter((f) => (f.type === 'person' || f.type === 'people') && (!facts.has(f.key) || (people[f.key] ?? []).length > 0));
  const otherDays = defs.filter((f) => f.type === 'date' && f.key !== startKey && f.key !== dueKey && !f.formula && (f.required || days[f.key] !== undefined));
  // Tout ce que l'élément dit déjà se montre : un nom peut s'y trouver.
  const said = item?.typeKey === typeKey ? item.fields : {};
  const asked = defs.filter((f) => !['date', 'person', 'people', 'reference', 'references', 'file'].includes(f.type) && !f.formula && (isRequiredNow(f, defs, fields, { title }) || said[f.key] !== undefined || f.key === type?.roles?.description));
  const cited = defs.filter((f) => isLinkField(f) && !f.formula && (isRequiredNow(f, defs, fields, { title }) || refs[f.key] !== undefined));

  const from = start.trim() === '' ? null : readDay(start);
  const lasts = isLong ? readLength(length) : 1;
  const dayWrong = isDated && start.trim() !== '' && from === null;
  const lengthWrong = isDated && isLong && from !== null && lasts === null;
  const otherWrong = otherDays.some((f) => (days[f.key] ?? '').trim() !== '' && readDay(days[f.key]!) === null);
  const lagWrong = after.some((k) => !isValidLag(readLag(lags[k])));
  const canApply = title.trim() !== '' && type !== undefined && !lagWrong && !dayWrong && !lengthWrong && !otherWrong;

  /** Sans ses interruptions, l'élément garde sa quantité de travail : sa durée raccourcit d'autant. */
  const dropImposed = () => {
    const off = from === null || lasts === null ? 0 : (scheduling?.pauses ?? []).filter((p) => p.stop > from && p.stop < from + lasts).reduce((n, p) => n + p.resume - p.stop, 0);
    if (off > 0) setLength(String(Math.max(1, lasts! - off)));
    setScheduling(undefined);
  };
  const apply = (addAnother: boolean) => {
    if (!canApply || !type) return;
    const added = item ? { content, key: item.key } : addItem(content, type, title.trim(), phase || null);
    const { key } = added;
    const before = added.content.items.find((i) => i.key === key)!;
    const kept = { ...before.days };
    for (const f of otherDays) {
      const n = readDay(days[f.key] ?? '');
      if (n === null) delete kept[f.key];
      else kept[f.key] = n;
    }
    let next = setItem(added.content, key, {
      title: title.trim(), phase: phase || null,
      people: Object.fromEntries(Object.entries(people).filter(([, r]) => r.length > 0)),
      fields: Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && v.length === 0))),
      days: kept,
      refs: Object.fromEntries(Object.entries(refs).filter(([, k]) => k.length > 0)),
      lists: lists.map((l) => ({ ...l, entries: l.entries.map((e) => ({ ...e, text: e.text.trim() })).filter((e) => e.text !== '') })).filter((l) => l.entries.length > 0),
      ...(scheduling === item?.scheduling ? {} : { scheduling }),
    });
    for (const l of content.links) if (l.from === key && !after.includes(l.to)) next = removeLink(next, key, l.to);
    if ((before.parent ?? '') !== parent) next = setParent(next, def, key, parent || null);
    // Les jours d'abord, puis les enchaînements : un élément trop tôt est repoussé après ce qu'il attend.
    const isMoved = !item || start !== (span ? shownDay(span.start) : '') || length !== (span ? String(span.end - span.start + 1) : '1');
    if (isDated && isMoved) next = setSpan(next, def, key, from === null ? null : { start: from, end: from + (lasts ?? 1) - 1 });
    for (const to of after) next = setLag(addLink(next, def, key, to, readLag(lags[to])), def, key, to, readLag(lags[to]));
    const made = next.items.find((i) => i.key === key)!;
    if ((made.parent ?? '') !== parent || after.some((to) => !next.links.some((l) => l.from === key && l.to === to))) {
      setRefusal('Ces réglages se contredisent : un élément ne peut pas attendre celui où il est rangé, ni ce qui l’attend déjà.');
      return;
    }
    onApply(next, addAnother);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    apply(false);
  };
  return (
    <Modal
      title={item ? 'Modifier l’élément' : 'Ajouter un élément'}
      onClose={onClose}
      wide
      unsaved={parent !== (item ? (item.parent ?? '') : (top ?? '')) || after.join() !== content.links.filter((l) => l.from === itemKey).map((l) => l.to).join() || scheduling !== item?.scheduling}
      footer={
        <>
          {item && !isTop && <Button className="footer-left" variant="danger" onClick={() => onRemove(item.key)}>Retirer du modèle</Button>}
          <Button onClick={onClose}>Annuler</Button>
          {!item && <Button disabled={!canApply} onClick={() => apply(true)}>Ajouter et continuer</Button>}
          <Button variant="primary" type="submit" form="template-item" disabled={!canApply}>{item ? 'Appliquer' : 'Ajouter'}</Button>
        </>
      }
    >
      {refusal && <p className="rule rule-warning" role="alert">{refusal}</p>}
      <form id="template-item" className="form-grid" onSubmit={submit}>
        <div className="span-2">
          <FormField label="Titre" htmlFor="pti-title" required>
            <input id="pti-title" value={title} maxLength={500} data-autofocus onChange={(e) => setTitle(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Type" htmlFor="pti-type">
          <select id="pti-type" value={typeKey} disabled={item !== undefined} onChange={(e) => { setTypeKey(e.target.value); setPeople({}); setFields({}); setDays({}); setRefs({}); }}>
            {types.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </FormField>
        {!isTop && (single ? parents.length > 1 : content.items.length > (item ? 1 : 0)) && (
          <FormField label="Rangé dans" htmlFor="pti-parent">
            <select id="pti-parent" value={parent} onChange={(e) => setParentKey(e.target.value)}>
              {!single && <option value="">Premier niveau</option>}
              {content.items.filter((i) => i.key === parent && !parents.includes(i)).map((i) => <option key={i.key} value={i.key}>{i.title}</option>)}
              {parents.map((i) => <option key={i.key} value={i.key}>{i.title}</option>)}
            </select>
          </FormField>
        )}
        {!single && def.phases.length > 0 && (
          <FormField label="Étape" htmlFor="pti-phase">
            <select id="pti-phase" value={phase} onChange={(e) => setPhase(e.target.value)}>
              <option value="">Sans étape</option>
              {def.phases.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
          </FormField>
        )}
        {isParent && <p className="span-2 small muted">Ses jours sont ceux des éléments rangés dedans.</p>}
        {isDated && (
          <>
            <FormField label={isLong ? 'Commence le jour' : 'Jour'} htmlFor="pti-start" hint={`Jour 1 : le début ${single ? 'de la tâche' : 'du projet'}. Un nombre négatif : avant le début. Vide : sans date.`} error={dayWrong ? 'Écrivez un nombre entier, sauf 0.' : undefined}>
              <input id="pti-start" type="number" step={1} value={start} onChange={(e) => setStart(e.target.value)} />
            </FormField>
            {isLong && (
              <FormField label="Durée (jours de travail)" htmlFor="pti-length" error={lengthWrong ? 'Écrivez un nombre entier, à partir de 1.' : undefined}>
                <input id="pti-length" type="number" step={1} min={1} value={length} disabled={start.trim() === ''} onChange={(e) => setLength(e.target.value)} />
              </FormField>
            )}
          </>
        )}
        {candidates.length + after.length > 0 && (
          <div className="span-2">
            <FormField label="Commence après" htmlFor="pti-after" hint="L’élément est repoussé s’il commence trop tôt. Le délai compte des jours de travail ; négatif, l’élément peut commencer avant la fin de l’autre. Il n’est jamais avancé tout seul : changez aussi son début." error={lagWrong ? `Écrivez un délai entier, de ${LAG_MIN} à ${LAG_MAX}.` : undefined}>
              <select id="pti-after" value="" onChange={(e) => e.target.value && setAfter([...after, e.target.value])}>
                <option value="">{after.length > 0 ? 'Ajouter un autre élément…' : 'Choisir un élément…'}</option>
                {candidates.filter((i) => !after.includes(i.key)).map((i) => <option key={i.key} value={i.key}>{i.title}</option>)}
              </select>
            </FormField>
            {after.length > 0 && (
              <ul className="project-template-after">
                {after.map((k) => (
                  <li key={k}>
                    {titles.get(k)}
                    <label className="small">
                      {' '}délai{' '}
                      <input type="number" step={1} value={lags[k] ?? ''} placeholder="0" aria-label={`Délai après ${titles.get(k)}, en jours de travail`} aria-invalid={!isValidLag(readLag(lags[k])) || undefined} onChange={(e) => setLags({ ...lags, [k]: e.target.value })} />{' '}j
                    </label>
                    <Button size="sm" variant="ghost" aria-label={`Ne plus attendre ${titles.get(k)}`} onClick={() => setAfter(after.filter((x) => x !== k))}>Retirer</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {scheduling && (
          <div className="span-2">
            <p className="project-template-imposed">
              {[scheduling.constraint && `${CONSTRAINT_LABELS[scheduling.constraint.type]}${scheduling.constraint.day === null ? '' : ` : ${dayLabel(scheduling.constraint.day)}`}`, scheduling.deadline !== null && `Date limite : ${dayLabel(scheduling.deadline)}`, scheduling.halves && `Demi-journées : ${halvesText(scheduling.halves)}`, ...(scheduling.pauses ?? []).map((p) => `Interruption : ${dayLabel(p.stop)}, reprise : ${dayLabel(p.resume)}`)].filter(Boolean).join('. ')}.
              <Button size="sm" onClick={dropImposed}>{scheduling.constraint || scheduling.deadline !== null || scheduling.pauses ? 'Retirer ces dates imposées' : 'Compter des journées entières'}</Button>
            </p>
            <p className="small muted">Elles se décalent avec l’élément.</p>
          </div>
        )}
        {content.roles.length === 0 && personFields.length > 0 && <p className="span-2 small muted">Pour dire qui tient cet élément, ajoutez d’abord un rôle au modèle.</p>}
        {content.roles.length > 0 && personFields.map((f) => (
          f.type === 'person' ? (
            <FormField key={f.key} label={`${f.label} (rôle)`} htmlFor={`pti-p-${f.key}`}>
              <select id={`pti-p-${f.key}`} value={people[f.key]?.[0] ?? ''} onChange={(e) => setPeople({ ...people, [f.key]: e.target.value ? [e.target.value] : [] })}>
                <option value="">Aucun rôle</option>
                {content.roles.map((r) => <option key={r.key} value={r.key}>{r.label || 'Rôle sans nom'}</option>)}
              </select>
            </FormField>
          ) : (
            <fieldset key={f.key} className="span-2 project-template-choices">
              <legend>{f.label} (rôles)</legend>
              {content.roles.map((r) => (
                <label className="checkbox" key={r.key}>
                  <input type="checkbox" checked={(people[f.key] ?? []).includes(r.key)} onChange={(e) => setPeople({ ...people, [f.key]: e.target.checked ? [...(people[f.key] ?? []), r.key] : (people[f.key] ?? []).filter((k) => k !== r.key) })} /> {r.label || 'Rôle sans nom'}
                </label>
              ))}
            </fieldset>
          )
        ))}
        {otherDays.map((f) => (
          <FormField key={f.key} label={`${f.label} (jour)`} htmlFor={`pti-d-${f.key}`} required={f.required}>
            <input id={`pti-d-${f.key}`} type="number" step={1} value={days[f.key] ?? ''} onChange={(e) => setDays({ ...days, [f.key]: e.target.value })} />
          </FormField>
        ))}
        {cited.map((f) => (
          <FormField key={f.key} label={f.label} htmlFor={`pti-r-${f.key}`} required={isRequiredNow(f, defs, fields, { title })}>
            {f.type === 'references' ? (
              <FieldInput def={f} id={`pti-r-${f.key}`} value={refs[f.key] ?? null} onChange={(v) => setRefs({ ...refs, [f.key]: linkedIds(v) })} referenceOptions={content.items.filter((i) => i.typeKey === f.refType && i.key !== itemKey).map((i) => ({ id: i.key, label: i.title }))} />
            ) : (
            <select id={`pti-r-${f.key}`} value={refs[f.key] ?? ''} onChange={(e) => setRefs({ ...refs, [f.key]: e.target.value })}>
              <option value="">Aucun</option>
              {content.items.filter((i) => i.typeKey === f.refType && i.key !== itemKey).map((i) => <option key={i.key} value={i.key}>{i.title}</option>)}
            </select>
            )}
          </FormField>
        ))}
        {asked.map((f) => (
          <div key={f.key} className={f.type === 'longtext' ? 'span-2' : ''}>
            <FormField label={f.label} htmlFor={`pti-f-${f.key}`} required={isRequiredNow(f, defs, fields, { title })}>
              <FieldInput def={f} id={`pti-f-${f.key}`} value={fields[f.key]} siblings={fields} onChange={(v) => setFields(changeField(defs, fields, f.key, v))} />
            </FormField>
          </div>
        ))}
        {lists.map((l, n) => (
          <fieldset key={n} className="span-2 project-template-choices">
            <legend>{l.title}</legend>
            {l.entries.map((e, m) => (
              <input key={m} aria-label={`${l.title}, case ${m + 1}`} value={e.text} maxLength={CHECKLIST_TEXT_MAX} onChange={(ev) => setLists(lists.map((x, a) => (a === n ? { ...x, entries: x.entries.map((y, b) => (b === m ? { ...y, text: ev.target.value } : y)) } : x)))} />
            ))}
            <p className="small muted">Videz une case pour la retirer.</p>
          </fieldset>
        ))}
      </form>
    </Modal>
  );
}
