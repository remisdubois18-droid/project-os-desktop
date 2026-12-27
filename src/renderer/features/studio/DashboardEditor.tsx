/**
 * Composition du tableau de bord des projets de la méthode (UC-08, écart EC-13) : encarts affichés et leur ordre,
 * listes d'éléments issues des vues (filtrées par catégorie d'état), graphiques (D-701), posés et étirés à la souris. Présentation seulement.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectChart } from '../../../core/contracts/api/portfolio-reports';
import {
  DASHBOARD_BUILTIN_CARDS,
  DASHBOARD_CARDS_MAX,
  STATE_CATEGORIES,
  type DashboardCardDef,
  type MethodDefinition,
  type StateCategory,
} from '../../../core/contracts/method';
import {
  BUILTIN_CARD_LABELS,
  DEFAULT_VIEW_CARD_LIMIT,
  OPEN_STATE_CATEGORIES,
  dashboardCardLabel,
  defaultCardSize,
  defaultDashboard,
  moduleCardsFor,
} from '../../../core/domain/dashboard';
import { toIsoDate } from '../../../core/domain/dates';
import { blankChart, CHART_STARTERS, freeChartId, runExample } from '../../../core/portfolio/project-charts';
import { composedCardIds, heldIds, type HeldIds } from '../../../core/ui/dashboard';
import { BlockGrid } from '../../components/blocks/BlockGrid';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { WidgetCard } from '../../components/report/WidgetCard';
import { WidgetDialog, type ChartScope } from '../../components/report/WidgetDialog';
import { Button, Modal } from '../../components/ui';
import { CATEGORY_LABELS } from './labels';
import { fid } from './paths';

type ViewCardDef = Extract<DashboardCardDef, { kind: 'view' }>;

const KIND_LABELS: Record<Exclude<DashboardCardDef['kind'], 'view'>, string> = { builtin: 'Encart fourni', module: 'Encart fourni', chart: 'Graphique' };

/** « Liste de la vue « Actions », 6 éléments au plus ». */
const viewCardWords = (def: MethodDefinition, card: ViewCardDef): string => `Liste de la vue « ${def.views.find((v) => v.key === card.view)?.label ?? card.view} », ${card.limit ?? DEFAULT_VIEW_CARD_LIMIT} au plus`;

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
            Un type sans statuts compte comme ouvert : ses éléments figurent dès que « {OPEN_STATE_CATEGORIES.map((c) => CATEGORY_LABELS[c]).join(' » ou « ')} » est retenu.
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

/** Encart ouvert dans la fenêtre de réglage : une liste existante, ou un graphique, neuf ou non. */
type Setting = { kind: 'view'; index: number } | { kind: 'chart'; chart: ProjectChart; index: number | null };

export function DashboardEditor({ def, onChange }: { def: MethodDefinition; onChange: (def: MethodDefinition) => void }) {
  const [setting, setSetting] = useState<Setting | null>(null);
  const [today] = useState(() => toIsoDate(new Date()));
  const cards = def.dashboard?.cards;
  const held = useRef<HeldIds>({ cards: [], ids: [] });
  if (cards && held.current.cards !== cards) held.current = heldIds(held.current, cards);
  const { ids } = held.current;
  // Une méthode n'a pas encore de projet : ses graphiques se dessinent sur des lignes d'exemple, avec ses vrais types et statuts.
  const example = useMemo(() => {
    const charts = (cards ?? []).flatMap((c) => (c.kind === 'chart' ? [c.chart] : []));
    const run = charts.length > 0 ? runExample(def, today, charts) : null;
    return new Map(run?.widgets.map((r) => [r.id, r]));
  }, [def, cards, today]);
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
        <p className="muted small">Composer permet de choisir les encarts, de les ranger à la souris et d’ajouter des listes et des graphiques. Aucune donnée n’en dépend.</p>
      </div>
    );
  }

  const present = new Set(composedCardIds(cards));
  const add = (card: DashboardCardDef) => setCards([...cards, card]);
  // Jamais repris d'une version à l'autre : le graphique retiré par une personne ne cache pas un graphique plus récent.
  const chartId = freeChartId(cards.flatMap((c) => (c.kind === 'chart' ? [c.chart.id] : [])), `g${Date.now().toString(36)}-`);
  const full = cards.length >= DASHBOARD_CARDS_MAX;
  const entries: MenuEntry[] = [
    { key: 'chart', label: 'Nouveau graphique…', onSelect: () => setSetting({ kind: 'chart', chart: { id: chartId, ...blankChart() }, index: null }) },
    ...CHART_STARTERS.map((c, i): MenuEntry => ({ key: `prêt-${i}`, label: `Graphique : ${c.title}`, separatorBefore: i === 0, onSelect: () => add({ kind: 'chart', chart: { id: chartId, ...c } }) })),
    ...[
      ...DASHBOARD_BUILTIN_CARDS.filter((k) => !present.has(`builtin:${k}`)).map((key) => ({ key: `builtin:${key}`, label: BUILTIN_CARD_LABELS[key], onSelect: () => add({ kind: 'builtin', key }) })),
      ...moduleCardsFor(def)
        .filter((c) => !present.has(`module:${c.key}`))
        .map((c) => ({ key: `module:${c.key}`, label: c.label, onSelect: () => add({ kind: 'module', key: c.key }) })),
    ].map((e, i): MenuEntry => ({ ...e, separatorBefore: i === 0 })),
    ...def.views.map((v, i): MenuEntry => ({ key: `view:${v.key}`, label: `Liste de la vue « ${v.label} »`, separatorBefore: i === 0, onSelect: () => add({ kind: 'view', view: v.key }) })),
  ].map((e) => (full ? { ...e, disabled: `Un tableau de bord a ${DASHBOARD_CARDS_MAX} encarts au plus.` } : e));
  const scope: ChartScope = { project: true, run: (w) => Promise.resolve(runExample(def, today, [w])), runKey: today, hint: 'Aperçu dessiné sur des lignes d’exemple.' };
  const viewCard = setting?.kind === 'view' ? cards[setting.index] : undefined;

  return (
    <div className="studio-panel" id={fid('dashboard')}>
      <p className="muted">
        Glissez un encart pour le déplacer, tirez son coin pour l’étirer. Présentation seulement : aucune donnée n’en dépend. Un encart ne s’affiche que dans les projets où il a quelque chose à montrer.
      </p>
      <p>
        <MenuButton label="Ajouter un encart" entries={entries} />
      </p>
      <BlockGrid
        label="Encarts du tableau de bord"
        editing
        onOrder={(next) => setCards(next.map((id) => cards[ids.indexOf(id)]!))}
        onSize={(id, size) => setCards(cards.map((c, i) => (ids[i] === id ? { ...c, size } : c)))}
        blocks={cards.map((card, i) => {
          const label = dashboardCardLabel(def, card);
          const size = card.size ?? defaultCardSize(card);
          const result = card.kind === 'chart' ? example.get(card.chart.id) : undefined;
          return {
            id: ids[i]!,
            domId: fid('dashboard', 'cards', i),
            label,
            size,
            entries: [
              ...(card.kind === 'view' ? [{ key: 'settings', label: 'Régler…', onSelect: () => setSetting({ kind: 'view', index: i }) }] : []),
              ...(card.kind === 'chart' ? [{ key: 'settings', label: 'Régler…', onSelect: () => setSetting({ kind: 'chart', chart: card.chart, index: i }) }] : []),
              { key: 'remove', label: 'Retirer', onSelect: () => setCards(cards.filter((_, j) => j !== i)), ...(cards.length === 1 ? { disabled: 'Un tableau de bord composé garde au moins un encart.' } : {}) },
            ],
            render: (room) =>
              card.kind === 'chart' && result ? (
                <WidgetCard widget={card.chart} result={result} currency="€" preview wide={size.w >= 9} room={room} onPick={() => undefined} />
              ) : (
                <div className="studio-dashboard-item">
                  <strong>{label}</strong>
                  <span className="muted small">{card.kind === 'view' ? viewCardWords(def, card) : KIND_LABELS[card.kind]}</span>
                </div>
              ),
          };
        })}
      />
      {[...example.values()].length > 0 && <p className="muted small">Les graphiques sont dessinés sur des lignes d’exemple : chaque projet y montrera les siennes.</p>}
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
      {setting?.kind === 'chart' && (
        <WidgetDialog
          widget={setting.chart}
          isNew={setting.index === null}
          scope={scope}
          onClose={() => setSetting(null)}
          onSave={(chart) => {
            if (setting.index === null) add({ kind: 'chart', chart });
            else setCards(cards.map((c, j) => (j === setting.index ? { ...c, kind: 'chart', chart } : c)));
            setSetting(null);
          }}
        />
      )}
      {setting?.kind === 'view' && viewCard?.kind === 'view' && (
        <Modal title={`Régler « ${dashboardCardLabel(def, viewCard)} »`} ownQuestion onClose={() => setSetting(null)} footer={<Button variant="primary" onClick={() => setSetting(null)}>Terminer</Button>}>
          <ViewCardFields def={def} card={viewCard} index={setting.index} onChange={(next) => setCards(cards.map((c, j) => (j === setting.index ? next : c)))} />
        </Modal>
      )}
    </div>
  );
}
