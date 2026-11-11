/**
 * Composition du tableau de bord des projets de la méthode (UC-08, écart EC-13) : encarts affichés et leur ordre,
 * listes d'éléments issues des vues (filtrées par catégorie d'état). Présentation seulement.
 */
import { useEffect, useState } from 'react';
import {
  DASHBOARD_BUILTIN_CARDS,
  STATE_CATEGORIES,
  type DashboardBuiltinCard,
  type DashboardCardDef,
  type MethodDefinition,
  type StateCategory,
} from '../../../core/contracts/method';
import {
  BUILTIN_CARD_LABELS,
  DEFAULT_VIEW_CARD_LIMIT,
  OPEN_STATE_CATEGORIES,
  dashboardCardLabel,
  defaultDashboard,
  moduleCardsFor,
} from '../../../core/domain/dashboard';
import { move } from '../../../core/studio/editing';
import { Button } from '../../components/ui';
import { CATEGORY_LABELS } from './labels';
import { fid } from './paths';

type ViewCardDef = Extract<DashboardCardDef, { kind: 'view' }>;

const KIND_LABELS: Record<DashboardCardDef['kind'], string> = { builtin: 'encart du logiciel', module: 'encart de module', view: 'liste d’une vue' };

const LIMIT_MIN = 1;
const LIMIT_MAX = 20;

/**
 * Nombre d'éléments listés : une saisie vide ou hors limites est signalée et ne change pas la valeur retenue (revue
 * NOUVEAU-C-13), au lieu de revenir en silence à la valeur par défaut.
 */
function LimitField({ id, value, onChange }: { id: string; value: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft((d) => (Number(d) === value ? d : String(value))), [value]);
  const parse = (text: string) => {
    const n = Number(text);
    return text.trim() !== '' && Number.isInteger(n) && n >= LIMIT_MIN && n <= LIMIT_MAX ? n : null;
  };
  const valid = parse(draft) !== null;
  return (
    <>
      <input
        id={id}
        type="number"
        min={LIMIT_MIN}
        max={LIMIT_MAX}
        step={1}
        value={draft}
        aria-invalid={!valid}
        aria-describedby={valid ? undefined : `${id}-error`}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = parse(e.target.value);
          if (n !== null) onChange(n);
        }}
        onBlur={() => {
          if (!valid) setDraft(String(value));
        }}
      />
      {!valid && (
        <span id={`${id}-error`} className="field-error" role="alert">
          Indiquez un nombre entier de {LIMIT_MIN} à {LIMIT_MAX} ; la valeur retenue reste {value}.
        </span>
      )}
    </>
  );
}

/** Clé de rendu stable d'un encart : elle suit l'encart quand il change de place (revue NOUVEAU-C-13). */
function cardKeys(cards: DashboardCardDef[]): string[] {
  const seen = new Map<string, number>();
  return cards.map((c) => {
    const id = c.kind === 'view' ? `view:${c.view}` : `${c.kind}:${c.key}`;
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return `${id}#${n}`;
  });
}

/** Réglages d'un encart « liste d'une vue » : vue, titre, catégories d'état, nombre d'éléments. */
function ViewCardFields({ def, card, index, onChange }: { def: MethodDefinition; card: ViewCardDef; index: number; onChange: (card: ViewCardDef) => void }) {
  const base = ['dashboard', 'cards', index] as const;
  const view = def.views.find((v) => v.key === card.view);
  const categories = card.categories ?? [];
  const setCategories = (next: StateCategory[]) => {
    const { categories: _c, ...rest } = card;
    onChange(next.length > 0 ? { ...rest, categories: next } : rest);
  };
  return (
    <div className="studio-grid studio-dashboard-fields">
      <div className="studio-label">
        <label htmlFor={fid(...base, 'view')}>Vue</label>
        <select id={fid(...base, 'view')} value={card.view} onChange={(e) => onChange({ ...card, view: e.target.value })}>
          {!view && <option value={card.view}>{card.view} (vue inconnue)</option>}
          {def.views.map((v) => (
            <option key={v.key} value={v.key}>
              {v.label}
            </option>
          ))}
        </select>
      </div>
      <div className="studio-label">
        <label htmlFor={fid(...base, 'label')}>Titre de l’encart</label>
        <input
          id={fid(...base, 'label')}
          value={card.label ?? ''}
          maxLength={120}
          placeholder={view?.label ?? ''}
          onChange={(e) => {
            const { label: _l, ...rest } = card;
            onChange(e.target.value.trim() ? { ...rest, label: e.target.value } : rest);
          }}
        />
      </div>
      <div className="studio-label" role="group" aria-label={`Statuts retenus dans l’encart ${card.label ?? view?.label ?? card.view}`} id={fid(...base, 'categories')}>
        <span>
          Statuts retenus {categories.length === 0 ? '(par défaut : éléments ouverts)' : ''}
          <span className="muted small">
            {' '}
            Un type sans cycle de vie compte comme ouvert : ses éléments figurent dès que « {OPEN_STATE_CATEGORIES.map((c) => CATEGORY_LABELS[c]).join(' » ou « ')} » est retenu.
          </span>
        </span>
        <div className="checkbox-group">
          {STATE_CATEGORIES.map((c) => (
            <label key={c} className="checkbox">
              <input
                type="checkbox"
                checked={categories.includes(c)}
                onChange={(e) => setCategories(e.target.checked ? STATE_CATEGORIES.filter((x) => x === c || categories.includes(x)) : categories.filter((x) => x !== c))}
              />
              {CATEGORY_LABELS[c]}
            </label>
          ))}
        </div>
      </div>
      <div className="studio-label">
        <label htmlFor={fid(...base, 'limit')}>Éléments listés (au plus)</label>
        <LimitField
          id={fid(...base, 'limit')}
          value={card.limit ?? DEFAULT_VIEW_CARD_LIMIT}
          onChange={(n) => {
            const { limit: _l, ...rest } = card;
            onChange(n !== DEFAULT_VIEW_CARD_LIMIT ? { ...rest, limit: n } : rest);
          }}
        />
      </div>
    </div>
  );
}

export function DashboardEditor({ def, onChange }: { def: MethodDefinition; onChange: (def: MethodDefinition) => void }) {
  const [adding, setAdding] = useState('');
  const cards = def.dashboard?.cards;
  const setCards = (next: DashboardCardDef[]) => onChange({ ...def, dashboard: { cards: next } });

  if (!cards) {
    return (
      <div className="studio-panel" id={fid('dashboard')}>
        <p className="muted">
          Tableau de bord des projets qui suivent cette méthode. Par défaut : {defaultDashboard(def).map((c) => dashboardCardLabel(def, c)).join(', ')}.
        </p>
        <p>
          <Button onClick={() => onChange({ ...def, dashboard: { cards: defaultDashboard(def) } })}>Composer le tableau de bord</Button>
        </p>
        <p className="muted small">Composer permet de choisir les encarts, leur ordre et d’ajouter des listes d’éléments issues des vues. Aucune donnée n’en dépend.</p>
      </div>
    );
  }

  const present = new Set(cards.filter((c) => c.kind !== 'view').map((c) => `${c.kind}:${c.key}`));
  const keys = cardKeys(cards);
  const options: { value: string; label: string }[] = [
    ...DASHBOARD_BUILTIN_CARDS.filter((k) => !present.has(`builtin:${k}`)).map((k) => ({ value: `builtin:${k}`, label: BUILTIN_CARD_LABELS[k] })),
    ...moduleCardsFor(def)
      .filter((c) => !present.has(`module:${c.key}`))
      .map((c) => ({ value: `module:${c.key}`, label: `${c.label} (module)` })),
    ...def.views.map((v) => ({ value: `view:${v.key}`, label: `Liste de la vue « ${v.label} »` })),
  ];
  const add = () => {
    const [kind, key] = adding.split(':') as [DashboardCardDef['kind'], string];
    if (!key) return;
    const card: DashboardCardDef =
      kind === 'builtin' ? { kind: 'builtin', key: key as DashboardBuiltinCard } : kind === 'module' ? { kind: 'module', key } : { kind: 'view', view: key };
    setCards([...cards, card]);
    setAdding('');
  };

  return (
    <div className="studio-panel" id={fid('dashboard')}>
      <p className="muted">
        Encarts du tableau de bord, dans l’ordre d’affichage. Présentation seulement : aucune donnée n’en dépend. Un encart de module ne s’affiche que
        pour les projets où il a un contenu possible (ex. « Documents à examiner » : projet qui gère des documents).
      </p>
      <ol className="studio-list studio-dashboard" aria-label="Encarts du tableau de bord">
        {cards.map((card, i) => {
          const label = dashboardCardLabel(def, card);
          return (
            <li key={keys[i]} className="studio-dashboard-item" id={fid('dashboard', 'cards', i)} data-dashboard-card={card.kind === 'view' ? `view:${card.view}` : `${card.kind}:${card.key}`}>
              <div className="studio-row">
                <span className="studio-grow">
                  {label} <span className="muted small">({KIND_LABELS[card.kind]})</span>
                </span>
                <Button size="sm" variant="ghost" aria-label={`Monter l’encart ${label}`} disabled={i === 0} onClick={() => setCards(move(cards, i, -1))}>
                  ↑
                </Button>
                <Button size="sm" variant="ghost" aria-label={`Descendre l’encart ${label}`} disabled={i === cards.length - 1} onClick={() => setCards(move(cards, i, 1))}>
                  ↓
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  aria-label={`Retirer l’encart ${label}`}
                  disabled={cards.length === 1}
                  title={cards.length === 1 ? 'Un tableau de bord composé garde au moins un encart.' : undefined}
                  onClick={() => setCards(cards.filter((_, j) => j !== i))}
                >
                  Retirer
                </Button>
              </div>
              {card.kind === 'view' && <ViewCardFields def={def} card={card} index={i} onChange={(next) => setCards(cards.map((c, j) => (j === i ? next : c)))} />}
            </li>
          );
        })}
      </ol>
      <div className="studio-row">
        <select aria-label="Encart à ajouter au tableau de bord" value={adding} onChange={(e) => setAdding(e.target.value)}>
          <option value="">— encart à ajouter —</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Button size="sm" disabled={!adding} onClick={add}>
          Ajouter l’encart
        </Button>
      </div>
      <p>
        <Button
          variant="ghost"
          onClick={() => {
            const { dashboard: _d, ...rest } = def;
            onChange(rest);
          }}
        >
          Revenir au tableau de bord par défaut
        </Button>
      </p>
    </div>
  );
}
