/**
 * Éléments de départ d'une méthode au Studio (Q-STU-4, tranche stu-T7) : édition guidée du bloc `modules.starter` (contrat
 * stu-C1) — type, titre, phase, valeurs d'exemple, réunion typée, coché ou non par défaut. Ils sont proposés, décochables, à
 * la création d'un projet. Contrôle par `starterPublicationIssues` (logique pure du noyau, mêmes règles que `items.create`),
 * le même que celui du noyau à la publication (stu-T7-b) ; les propriétés d'une version plus récente sont ignorées.
 *
 * Règle d'évolution du contrat : le bloc est modifié **sur place** — un élément illisible (version plus récente) et les
 * propriétés inconnues du bloc ou d'un élément sont conservés tels quels ; seul l'élément touché est réécrit.
 */
import { useState, type FormEvent, type ReactNode } from 'react';
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import { STARTER_MODULE_ID, type MethodDefinition, type StarterItemDef } from '../../../core/contracts/method';
import { resolveMeetingsConfig } from '../../../core/meetings/config';
import { move, uniqueKey } from '../../../core/studio/editing';
import { starterExampleFields, starterPublicationIssues, starterRows, unknownStarterProps, withStarterItems } from '../../../core/studio/starter-items';
import { FieldInput } from '../../components/FieldInput';
import { useRowSort } from '../../components/sort/use-sort-drag';
import { plural } from '../../components/text';
import { Badge, Button } from '../../components/ui';
import { fid } from './paths';
import { isLinkField } from '../../../core/domain/link-fields';

function StarterItemCard({
  def,
  item,
  index,
  count,
  onChange,
  onMove,
  onRemove,
  grip,
  row,
}: {
  /** Poignée pour ranger l'élément à la souris (D-910), et ce que porte sa ligne pendant le geste. */
  grip: ReactNode;
  row: Record<string, unknown>;
  def: MethodDefinition;
  item: StarterItemDef;
  index: number;
  count: number;
  onChange: (item: StarterItemDef) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
}) {
  const type = def.objectTypes.find((t) => t.key === item.typeKey);
  const isMeeting = type?.traits.includes('meeting') ?? false;
  const meetingTypes = isMeeting ? resolveMeetingsConfig(def).config.meetingTypes : [];
  const id = (part: string) => fid('modules', STARTER_MODULE_ID, 'items', index, part);
  const setField = (key: string, value: FieldValue | undefined) => {
    const fields = { ...(item.fields ?? {}) };
    if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) delete fields[key];
    else fields[key] = value;
    const next: StarterItemDef = { ...item, fields };
    if (Object.keys(fields).length === 0) delete next.fields;
    onChange(next);
  };
  return (
    <li className="studio-card" id={fid('modules', STARTER_MODULE_ID, 'items', index)} data-starter-item={item.key} {...row} aria-label={`Élément de départ « ${item.title} »`}>
      <p className="muted small">
        {type?.label ?? item.typeKey} <code className="studio-key">{item.key}</code>
      </p>
      <div className="studio-label">
        <label htmlFor={id('title')}>Titre</label>
        <input id={id('title')} value={item.title} maxLength={200} onChange={(e) => onChange({ ...item, title: e.target.value })} />
      </div>
      <div className="studio-label">
        <label htmlFor={id('phase')}>Étape</label>
        <select
          id={id('phase')}
          value={typeof item.phase === 'string' ? `p:${item.phase}` : item.phase === null ? 'none' : ''}
          onChange={(e) => {
            const next = { ...item };
            if (e.target.value.startsWith('p:')) next.phase = e.target.value.slice(2);
            else if (e.target.value === 'none') next.phase = null;
            else delete next.phase;
            onChange(next);
          }}
        >
          <option value="">Étape courante du projet</option>
          <option value="none">Hors étape (transverse)</option>
          {def.phases.map((p) => (
            <option key={p.key} value={`p:${p.key}`}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      {isMeeting && (
        <div className="studio-label">
          <label htmlFor={id('meetingType')}>Type de réunion</label>
          <select
            id={id('meetingType')}
            value={item.meetingType ?? ''}
            onChange={(e) => {
              const next = { ...item };
              if (e.target.value) next.meetingType = e.target.value;
              else delete next.meetingType;
              onChange(next);
            }}
          >
            <option value="">Type par défaut</option>
            {meetingTypes.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {starterExampleFields(def, item.typeKey).map((f) => (
        <div className="studio-label" key={f.key}>
          <label htmlFor={id(`fields-${f.key}`)}>{f.label} (valeur d’exemple)</label>
          <FieldInput def={{ ...f, required: false }} id={id(`fields-${f.key}`)} value={(item.fields ?? {})[f.key] as FieldValue | undefined} siblings={(item.fields ?? {}) as FieldValues} onChange={(v) => setField(f.key, v)} />
        </div>
      ))}
      {unknownStarterProps(item).length > 0 && (
        <p className="banner banner-warning">
          {unknownStarterProps(item).length > 1 ? 'Propriétés inconnues' : 'Propriété inconnue'} de cette version du logiciel :{' '}
          {unknownStarterProps(item).join(', ')}.{' '}
          {unknownStarterProps(item).length > 1 ? 'Conservées telles quelles et ignorées' : 'Conservée telle quelle et ignorée'} par cette version.{' '}
          <Button
            size="sm"
            onClick={() => {
              const next = { ...item } as Record<string, unknown>;
              for (const k of unknownStarterProps(item)) delete next[k];
              onChange(next as unknown as StarterItemDef);
            }}
          >
            Retirer ces propriétés
          </Button>
        </p>
      )}
      <label className="studio-check">
        <input
          type="checkbox"
          checked={item.checked !== false}
          onChange={(e) => {
            const next = { ...item };
            if (e.target.checked) delete next.checked; // coché par défaut : propriété absente
            else next.checked = false;
            onChange(next);
          }}
        />{' '}
        Proposé coché à la création d’un projet
      </label>
      <div className="studio-row">
        {grip}
        <Button size="sm" atEdge={index === 0} aria-label={`Monter « ${item.title} »`} onClick={() => onMove(-1)}>
          ↑
        </Button>
        <Button size="sm" atEdge={index === count - 1} aria-label={`Descendre « ${item.title} »`} onClick={() => onMove(1)}>
          ↓
        </Button>
        <Button size="sm" variant="danger" aria-label={`Retirer « ${item.title} »`} onClick={onRemove}>
          Retirer
        </Button>
      </div>
    </li>
  );
}

export function StarterItemsEditor({
  def,
  onChange,
  onNavigate,
}: {
  def: MethodDefinition;
  onChange: (def: MethodDefinition) => void;
  onNavigate: (path: string | undefined) => void;
}) {
  const { block, rows } = starterRows(def);
  const raws = rows.map((r) => r.raw);
  const sort = useRowSort({ items: rows, keyOf: (_r, i) => String(i), labelOf: (r) => (r.ok ? r.item.title : 'Élément illisible'), onOrder: (next) => onChange(withStarterItems(def, block, next.map((r) => r.raw))) });
  const issues = starterPublicationIssues(def);
  // Un type qui exige une référence ne peut pas servir d'élément de départ (refusé par le contrôle) : non proposé.
  const types = def.objectTypes.filter((t) => !t.fields.some((f) => f.required && isLinkField(f) && !f.formula));
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const [title, setTitle] = useState('');
  const raw = def.modules?.[STARTER_MODULE_ID];
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !typeKey) return;
    const taken = rows.flatMap((r) => (r.ok ? [r.item.key] : typeof (r.raw as { key?: unknown } | null)?.key === 'string' ? [(r.raw as { key: string }).key] : []));
    const key = uniqueKey(title, taken);
    onChange(withStarterItems(def, block, [...raws, { key, typeKey, title: title.trim() }]));
    setTitle('');
  };
  return (
    <section className="studio-card studio-module" id={fid('modules', STARTER_MODULE_ID)} aria-label="Éléments de départ">
      <h3>
        Éléments de départ{' '}
        {raw === undefined ? <Badge tone="neutral">Aucun</Badge> : issues.length > 0 ? <Badge tone="warning">À corriger</Badge> : <Badge tone="success">Valides</Badge>}
      </h3>
      <p className="muted">
        Éléments proposés, décochables, à la création d’un projet de cette méthode (actions, documents, réunions…). Ce sont des exemples : un
        élément de départ ne nomme aucune personne et ne fixe aucune date ; une personne ou une date obligatoire est demandée à la création.
      </p>
      {issues.length > 0 && (
        <div className="banner banner-error">
          <strong>{plural(issues.length, 'problème', 'problèmes')} dans les éléments de départ :</strong>
          <ul className="studio-issues">
            {issues.map((i, n) => (
              <li key={n}>
                <button type="button" className="link-button" onClick={() => onNavigate(i.path)}>
                  {i.message}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {raw !== undefined && block === null && (
        <p className="banner banner-warning">Bloc illisible : il est conservé tel quel. Ajouter un élément le remplace.</p>
      )}
      <ul className="studio-list" aria-label="Éléments de départ de la méthode" {...sort.listProps}>
        {rows.map((row, i) =>
          row.ok ? (
            <StarterItemCard
              key={`${row.item.key}-${i}`}
              def={def}
              item={row.item}
              index={i}
              count={rows.length}
              row={sort.rowProps(i)}
              grip={sort.grip(i, `Ranger « ${row.item.title} »`)}
              onChange={(next) => onChange(withStarterItems(def, block, raws.map((x, j) => (j === i ? next : x))))}
              onMove={(delta) => onChange(withStarterItems(def, block, move(raws, i, delta)))}
              onRemove={() => onChange(withStarterItems(def, block, raws.filter((_, j) => j !== i)))}
            />
          ) : (
            <li key={`illisible-${i}`} className="studio-card" data-starter-item-unreadable="" {...sort.rowProps(i)}>
              <p className="banner banner-warning">
                Élément de départ illisible par cette version du logiciel (créé par une version plus récente ?) : il est conservé tel quel, ignoré par cette version et jamais proposé à la création d’un projet.
              </p>
              <Button size="sm" variant="danger" aria-label={`Retirer l’élément de départ illisible ${i + 1}`} onClick={() => onChange(withStarterItems(def, block, raws.filter((_, j) => j !== i)))}>
                Retirer
              </Button>
            </li>
          ),
        )}
      </ul>
      {sort.layer}
      <form className="studio-add" onSubmit={add} aria-label="Ajouter un élément de départ">
        <div className="studio-label">
          <label htmlFor="studio-starter-new-type">Type du nouvel élément de départ</label>
          <select id="studio-starter-new-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
            {types.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="studio-label">
          <label htmlFor="studio-starter-new-title">Titre du nouvel élément de départ</label>
          <input id="studio-starter-new-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <Button type="submit" disabled={!title.trim() || !typeKey}>
          Ajouter l’élément de départ
        </Button>
      </form>
    </section>
  );
}
