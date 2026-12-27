/**
 * Champs demandés au moment d'un changement de statut, et mises à jour qu'il fait seul (D-596). Un champ sert une seule fois : on le
 * demande à la personne, ou la méthode le remplit.
 */
import type { FieldDef, TransitionAsk, TransitionDef, TransitionEffect } from '../../../core/contracts/method';
import type { FieldValue } from '../../../core/contracts/entities';
import { EFFECT_LABELS } from '../../../core/studio/method-words';
import { FieldInput } from '../../components/FieldInput';
import { Button } from '../../components/ui';
import { fid } from './paths';
import { isLinkField } from '../../../core/domain/link-fields';

/** Mises à jour possibles pour un champ : une référence désigne un élément d'un projet, la méthode ne peut pas la choisir. */
export function effectsFor(f: FieldDef): TransitionEffect['to'][] {
  return [
    ...(f.type === 'date' ? (['today'] as const) : []),
    ...(f.type === 'person' ? (['me'] as const) : []),
    // Des personnes appartiennent à un projet, pas à une méthode (D-613).
    ...(isLinkField(f) || f.type === 'people' || f.type === 'file' ? [] : (['value'] as const)),
    ...(f.required ? [] : (['clear'] as const)),
  ];
}

/** Le Studio ne connaît pas l'élément : tous les choix de la liste sont proposés. */
function withoutParent(f: FieldDef): FieldDef {
  const { optionsFrom: _o, ...rest } = f;
  return rest;
}

function startValue(f: FieldDef): NonNullable<TransitionEffect['value']> {
  if (f.type === 'number') return f.min ?? 0;
  if (f.type === 'boolean') return true;
  const first = f.options?.find((o) => !o.retired)?.key ?? '';
  return f.type === 'people' ? [] : f.type === 'multienum' ? [first] : first;
}

/** Mise à jour neuve ou changée de nature : la valeur n'existe que pour « prend la valeur ». */
export function effectOf(f: FieldDef, to: TransitionEffect['to'], onlyIfEmpty = false): TransitionEffect {
  return { field: f.key, to, ...(to === 'value' ? { value: startValue(f) } : {}), ...(onlyIfEmpty && to !== 'clear' ? { onlyIfEmpty: true } : {}) };
}

export function TransitionFieldsEditor({ t, fields, idBase, onChange }: { t: TransitionDef; fields: FieldDef[]; idBase: (string | number)[]; onChange: (t: TransitionDef) => void }) {
  const asks = t.ask ?? [];
  const sets = t.set ?? [];
  const id = (...s: (string | number)[]) => fid(...idBase, ...s);
  const writable = fields.filter((f) => !f.formula);
  const used = new Set([...asks, ...sets].map((x) => x.field));
  const free = writable.filter((f) => !used.has(f.key));
  const label = (key: string) => fields.find((f) => f.key === key)?.label ?? `${key} (inconnu)`;
  const setAsk = (next: TransitionAsk[]) => {
    const { ask: _a, ...rest } = t;
    onChange(next.length ? { ...rest, ask: next } : rest);
  };
  const setSet = (next: TransitionEffect[]) => {
    const { set: _s, ...rest } = t;
    onChange(next.length ? { ...rest, set: next } : rest);
  };
  const freeForEffect = free.filter((f) => effectsFor(f).length > 0);
  const picker = (name: string, text: string, list: FieldDef[], add: (f: FieldDef) => void) => (
    <div className="studio-label studio-inline">
      <label htmlFor={id(name)}>{text}</label>
      <select
        id={id(name)}
        value=""
        disabled={list.length === 0}
        onChange={(e) => {
          const f = list.find((x) => x.key === e.target.value);
          if (f) add(f);
        }}
      >
        <option value="">{list.length ? '— choisir un champ —' : 'Aucun champ disponible'}</option>
        {list.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <>
      <div className="studio-conditions" id={id('ask')} role="group" aria-label="Champs demandés au changement de statut">
        <div className="studio-subtitle">Champs demandés</div>
        {asks.length === 0 && <p className="muted small">Rien n’est demandé : le statut change tout de suite.</p>}
        <ul className="studio-list">
          {asks.map((a, i) => (
            <li key={a.field} className="studio-row">
              <span className="studio-row-name">{label(a.field)}</span>
              <label className="checkbox">
                <input type="checkbox" checked={a.required === true} aria-label={`${label(a.field)} : réponse obligatoire`} onChange={(e) => setAsk(asks.map((x, j) => (j === i ? { field: x.field, ...(e.target.checked ? { required: true } : {}) } : x)))} />
                Réponse obligatoire
              </label>
              <Button size="sm" variant="danger" aria-label={`Ne plus demander ${label(a.field)}`} onClick={() => setAsk(asks.filter((_, j) => j !== i))}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
        {picker('new-ask', 'Demander un champ', free, (f) => setAsk([...asks, { field: f.key }]))}
      </div>
      <div className="studio-conditions" id={id('set')} role="group" aria-label="Mises à jour automatiques">
        <div className="studio-subtitle">Mises à jour automatiques</div>
        {sets.length === 0 && <p className="muted small">Aucune : seul le statut change (ex. la date de fin prend la date du jour).</p>}
        <ul className="studio-list">
          {sets.map((e, i) => {
            const f = fields.find((x) => x.key === e.field);
            const setAt = (next: TransitionEffect) => setSet(sets.map((x, j) => (j === i ? next : x)));
            const kinds = f ? effectsFor(f) : [];
            return (
              <li key={e.field} className="studio-row studio-effect">
                <span className="studio-row-name">{label(e.field)}</span>
                <select aria-label={`Mise à jour de ${label(e.field)}`} value={e.to} disabled={!f} onChange={(ev) => f && setAt(effectOf(f, ev.target.value as TransitionEffect['to'], e.onlyIfEmpty))}>
                  {(kinds.includes(e.to) ? kinds : [e.to, ...kinds]).map((k) => (
                    <option key={k} value={k}>
                      {EFFECT_LABELS[k]}
                    </option>
                  ))}
                </select>
                {f && e.to === 'value' && (
                  // Une valeur vide n'est pas une mise à jour : « est vidé » le dit clairement.
                  <FieldInput
                    def={{ ...withoutParent(f), key: `${f.key}_effet`, label: `Valeur de ${f.label}`, required: true }}
                    id={id('set', i, 'value')}
                    value={(e.value ?? null) as FieldValue}
                    onChange={(v) => setAt({ ...e, value: (v ?? '') as NonNullable<TransitionEffect['value']> })}
                  />
                )}
                {e.to === 'today' && (
                  // D-633 : aujourd'hui, ou plus tard.
                  <label className="studio-later">
                    plus
                    <input
                      type="number"
                      min={0}
                      max={3650}
                      step={1}
                      className="studio-days"
                      aria-label={`${label(e.field)} : jours ajoutés à la date du jour`}
                      value={e.days ?? 0}
                      onChange={(ev) => {
                        const n = Math.min(3650, Math.max(0, Math.floor(Number(ev.target.value)) || 0));
                        const { days: _d, ...rest } = e;
                        setAt(n > 0 ? { ...rest, days: n } : rest);
                      }}
                    />
                    jours
                  </label>
                )}
                {e.to !== 'clear' && (
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={e.onlyIfEmpty === true}
                      aria-label={`${label(e.field)} : seulement s’il est vide`}
                      onChange={(ev) => {
                        const { onlyIfEmpty: _o, ...rest } = e;
                        setAt(ev.target.checked ? { ...rest, onlyIfEmpty: true } : rest);
                      }}
                    />
                    Seulement s’il est vide
                  </label>
                )}
                <Button size="sm" variant="danger" aria-label={`Retirer la mise à jour de ${label(e.field)}`} onClick={() => setSet(sets.filter((_, j) => j !== i))}>
                  Retirer
                </Button>
              </li>
            );
          })}
        </ul>
        {picker('new-set', 'Mettre à jour un champ', freeForEffect, (f) => setSet([...sets, effectOf(f, effectsFor(f)[0]!)]))}
      </div>
    </>
  );
}
