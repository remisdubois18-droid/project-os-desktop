/**
 * Éléments de départ d'une méthode au Studio (Q-STU-4, tranche stu-T7) : édition guidée du bloc `modules.starter` (contrat
 * stu-C1) — type, titre, phase, valeurs d'exemple, réunion typée, coché ou non par défaut. Ils sont proposés, décochables, à
 * la création d'un projet. Contrôle par `starterBlockIssues` (logique pure du noyau, mêmes règles que `items.create`), lu ici
 * directement : le branchement dans la validation des blocs de modules du noyau attend la file `core/**` (demande STU-16).
 */
import { useState, type FormEvent } from 'react';
import type { FieldValue } from '../../../core/contracts/entities';
import { STARTER_MODULE_ID, type MethodDefinition, type StarterItemDef } from '../../../core/contracts/method';
import { resolveMeetingsConfig } from '../../../core/meetings/config';
import { move, uniqueKey } from '../../../core/studio/editing';
import { setModuleBlock } from '../../../core/studio/module-blocks';
import { starterBlockIssues, starterExampleFields, starterItems } from '../../../core/studio/starter-items';
import { FieldInput } from '../../components/FieldInput';
import { Badge, Button } from '../../components/ui';
import { fid } from './paths';

/** Bloc réécrit avec ces éléments ; plus aucun élément → bloc retiré (le contrat exige au moins un élément). */
function withItems(def: MethodDefinition, items: StarterItemDef[]): MethodDefinition {
  return setModuleBlock(def, STARTER_MODULE_ID, items.length > 0 ? { items } : undefined);
}

function StarterItemCard({
  def,
  item,
  index,
  count,
  onChange,
  onMove,
  onRemove,
}: {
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
    if (value === undefined || value === null || value === '') delete fields[key];
    else fields[key] = value;
    const next: StarterItemDef = { ...item, fields };
    if (Object.keys(fields).length === 0) delete next.fields;
    onChange(next);
  };
  return (
    <li className="studio-card" data-starter-item={item.key} aria-label={`Élément de départ « ${item.title} »`}>
      <p className="muted small">
        {type?.label ?? item.typeKey} <code className="studio-key">{item.key}</code>
      </p>
      <div className="studio-label">
        <label htmlFor={id('title')}>Titre</label>
        <input id={id('title')} value={item.title} maxLength={200} onChange={(e) => onChange({ ...item, title: e.target.value })} />
      </div>
      {!isMeeting && (
        <div className="studio-label">
          <label htmlFor={id('phase')}>Phase</label>
          <select
            id={id('phase')}
            value={typeof item.phase === 'string' ? item.phase : ''}
            onChange={(e) => {
              const next = { ...item };
              if (e.target.value) next.phase = e.target.value;
              else delete next.phase;
              onChange(next);
            }}
          >
            <option value="">Phase courante du projet</option>
            {def.phases.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      )}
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
          <FieldInput def={{ ...f, required: false }} id={id(`fields-${f.key}`)} value={(item.fields ?? {})[f.key] as FieldValue | undefined} onChange={(v) => setField(f.key, v)} />
        </div>
      ))}
      <label className="studio-check">
        <input type="checkbox" checked={item.checked !== false} onChange={(e) => onChange({ ...item, checked: e.target.checked })} /> Proposé coché à la création d’un projet
      </label>
      <div className="studio-row">
        <Button size="sm" disabled={index === 0} aria-label={`Monter « ${item.title} »`} onClick={() => onMove(-1)}>
          ↑
        </Button>
        <Button size="sm" disabled={index === count - 1} aria-label={`Descendre « ${item.title} »`} onClick={() => onMove(1)}>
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
  const items = starterItems(def);
  const issues = starterBlockIssues(def);
  const [typeKey, setTypeKey] = useState(def.objectTypes[0]?.key ?? '');
  const [title, setTitle] = useState('');
  const block = def.modules?.[STARTER_MODULE_ID];
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !typeKey) return;
    const key = uniqueKey(title, items.map((i) => i.key));
    onChange(withItems(def, [...items, { key, typeKey, title: title.trim() }]));
    setTitle('');
  };
  return (
    <section className="studio-card studio-module" id={fid('modules', STARTER_MODULE_ID)} aria-label="Éléments de départ">
      <h3>
        Éléments de départ{' '}
        {block === undefined ? <Badge tone="neutral">Aucun</Badge> : issues.length > 0 ? <Badge tone="warning">À corriger</Badge> : <Badge tone="success">Valides</Badge>}
      </h3>
      <p className="muted">
        Éléments proposés, décochables, à la création d’un projet de cette méthode (actions, documents, réunions…). Ce sont des exemples : un
        élément de départ ne nomme aucune personne et ne fixe aucune date ; une personne ou une date obligatoire est demandée à la création.
      </p>
      {issues.length > 0 && (
        <div className="banner banner-error" role="alert">
          <strong>{issues.length} problème(s) dans les éléments de départ :</strong>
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
      {block !== undefined && items.length === 0 && (
        <p className="banner banner-warning">Bloc illisible : il est conservé tel quel. Ajoutez un élément pour le remplacer.</p>
      )}
      <ul className="studio-list" aria-label="Éléments de départ de la méthode">
        {items.map((item, i) => (
          <StarterItemCard
            key={item.key}
            def={def}
            item={item}
            index={i}
            count={items.length}
            onChange={(next) => onChange(withItems(def, items.map((x, j) => (j === i ? next : x))))}
            onMove={(delta) => onChange(withItems(def, move(items, i, delta)))}
            onRemove={() => onChange(withItems(def, items.filter((_, j) => j !== i)))}
          />
        ))}
      </ul>
      <form className="studio-add" onSubmit={add} aria-label="Ajouter un élément de départ">
        <div className="studio-label">
          <label htmlFor="studio-starter-new-type">Type du nouvel élément de départ</label>
          <select id="studio-starter-new-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
            {def.objectTypes.map((t) => (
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
