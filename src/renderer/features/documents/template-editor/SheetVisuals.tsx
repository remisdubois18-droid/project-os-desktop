/**
 * Couleurs selon la valeur et graphiques d'une feuille composée (D-712, D-713) : une ligne de réglages par couleur ou par graphique, dans la
 * zone de droite. Le tableur les applique lui-même ; « Aperçu » montre le résultat.
 */
import { CHART_FORMS, RULE_KINDS, RULE_TONES, SHEET_CHART_SIZES, TEMPLATE_DESIGN_LIMITS as LIMITS, type ChartForm, type RuleKind, type RuleTone, type SheetChartDesign, type SheetChartSize, type SheetDesign, type SheetRuleDesign } from '../../../../core/contracts/api/documents-template-editor';
import { chartIssues, isListRow, listLineOf, newChart, newRule, ruleIssues } from '../../../../core/documents/template-compose';
import { CHART_SIZES } from '../../../../core/spreadsheets/sheet-charts';
import { DEFAULT_TONE, isShaded, needsValue, readZone, TONES, type Zone } from '../../../../core/spreadsheets/sheet-rules';
import { MoreHelp } from '../../../components/MoreHelp';
import { Button, FormField } from '../../../components/ui';
import { Zone as Side } from './EditorZones';
import { CHART_LABELS } from './FreeBlocks';
import './free-slide.css';

const KINDS: Readonly<Record<RuleKind, string>> = {
  above: 'est au-dessus de',
  below: 'est en dessous de',
  equal: 'est égale à',
  different: 'est différente de',
  contains: 'contient le texte',
  past: 'est une date dépassée',
  scaleUp: 'dégradé, la plus grande en rouge',
  scaleDown: 'dégradé, la plus grande en vert',
  bars: 'barre plus ou moins longue',
};
const EXAMPLES: Partial<Record<RuleKind, string>> = { equal: 'Terminé', different: 'Terminé', contains: 'retard' };

interface Props {
  sheet: SheetDesign;
  /** Rang de la feuille, pour réunir les frappes d'un même champ. */
  at: number;
  onChange: (next: SheetDesign, field?: string) => void;
  /** Cases à montrer dans la grille pendant un réglage. */
  onSpot: (zones: Zone[]) => void;
  /** Devant les autres réglages. */
  first?: boolean;
}
const zones = (...texts: string[]) => texts.map(readZone).filter((z) => z !== null);

export const addRule = (s: SheetDesign, r: number, c: number): SheetDesign => ({ ...s, rules: [...(s.rules ?? []), newRule(s, r, c)] });
/** `at` : case où le poser ; sinon à droite du tableau. */
export const addChart = (s: SheetDesign, r: number, c: number, at?: string): SheetDesign => ({ ...s, charts: [...(s.charts ?? []), { ...newChart(s, r, c), ...(at ? { at } : {}) }] });
export const fullRules = (s: SheetDesign) => (s.rules?.length ?? 0) >= LIMITS.rules;
export const fullCharts = (s: SheetDesign) => (s.charts?.length ?? 0) >= LIMITS.charts;

export function SheetVisuals({ sheet, at, onChange, onSpot, first = false }: Props) {
  const rules = sheet.rules ?? [];
  const charts = sheet.charts ?? [];
  if (rules.length + charts.length === 0) return null;
  const wrongRules = ruleIssues(sheet);
  const wrongCharts = chartIssues(sheet);
  const list = isListRow(sheet.rows.at(-1)) ? listLineOf(sheet) : null;
  const setRule = (i: number, next: SheetRuleDesign | null, field?: string) => onChange({ ...sheet, rules: next ? rules.map((r, k) => (k === i ? next : r)) : rules.filter((_, k) => k !== i) }, field && `${at}.rule${i}.${field}`);
  const setChart = (i: number, next: SheetChartDesign | null, field?: string) => onChange({ ...sheet, charts: next ? charts.map((c, k) => (k === i ? next : c)) : charts.filter((_, k) => k !== i) }, field && `${at}.chart${i}.${field}`);
  const removed = (then: () => void) => () => { onSpot([]); then(); };
  return (
    <Side at="settings">
    <div data-no-insert className="template-settings" data-first={first || undefined} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && onSpot([])}>
      {rules.length > 0 && (
        <section className="template-visuals" aria-label="Couleurs selon la valeur" data-testid="template-rules">
          <h2>Couleurs selon la valeur</h2>
          {rules.map((r, i) => {
            const id = `template-rule-${i}`;
            return (
              <div key={i} role="group" aria-label={`Couleur ${i + 1}`} className="template-tools" onFocus={() => onSpot(zones(r.on))}>
                <FormField label="Cases" htmlFor={`${id}-on`}><input id={`${id}-on`} className="template-zone" value={r.on} maxLength={40} onChange={(e) => { onSpot(zones(e.target.value)); setRule(i, { ...r, on: e.target.value }, 'on'); }} /></FormField>
                <FormField label="Quand la valeur" htmlFor={`${id}-when`}>
                  <select id={`${id}-when`} value={r.when} onChange={(e) => setRule(i, { ...r, when: e.target.value as RuleKind })}>
                    {RULE_KINDS.map((k) => <option key={k} value={k}>{KINDS[k]}</option>)}
                  </select>
                </FormField>
                {needsValue(r.when) && <FormField label="Valeur" htmlFor={`${id}-value`}><input id={`${id}-value`} value={r.value ?? ''} maxLength={200} placeholder={EXAMPLES[r.when] ?? '1 000 ou =B6'} onChange={(e) => setRule(i, { ...r, value: e.target.value }, 'value')} /></FormField>}
                {!isShaded(r.when) && (
                  <>
                    <FormField label="Couleur" htmlFor={`${id}-tone`}>
                      <select id={`${id}-tone`} value={r.tone ?? DEFAULT_TONE} style={{ background: `#${TONES[r.tone ?? DEFAULT_TONE].fill}`, color: `#${TONES[r.tone ?? DEFAULT_TONE].ink}` }} onChange={(e) => setRule(i, { ...r, tone: e.target.value as RuleTone })}>
                        {RULE_TONES.map((t) => <option key={t} value={t}>{TONES[t].label}</option>)}
                      </select>
                    </FormField>
                    <label className="checkbox"><input type="checkbox" checked={r.row ?? false} onChange={(e) => { const { row: _was, ...rest } = r; setRule(i, e.target.checked ? { ...rest, row: true } : rest); }} /> Toute la ligne</label>
                  </>
                )}
                <Button size="sm" variant="ghost" aria-label={`Supprimer la couleur ${i + 1}`} onClick={removed(() => setRule(i, null))}>Supprimer</Button>
                {wrongRules[i] && <p className="small template-warning" role="note">{wrongRules[i]}</p>}
              </div>
            );
          })}
          <MoreHelp lead="La première couleur de la liste l’emporte.">
            <p>« Valeur » accepte un nombre, une date, un texte, ou une case comme <code>=B6</code>. Une case de la première ligne colorée est lue sur chaque ligne : le réel se compare ainsi au prévu.</p>
            <p>Une date est dépassée par rapport au jour où le fichier est ouvert.</p>
          </MoreHelp>
        </section>
      )}
      {charts.length > 0 && (
        <section className="template-visuals" aria-label="Graphiques" data-testid="template-charts">
          <h2>Graphiques</h2>
          {charts.map((c, i) => {
            const id = `template-chart-${i}`;
            const zone = (key: 'names' | 'values' | 'at', label: string) => (
              <FormField label={label} htmlFor={`${id}-${key}`}><input id={`${id}-${key}`} className="template-zone" value={c[key]} maxLength={40} onChange={(e) => { const next = { ...c, [key]: e.target.value }; onSpot(zones(next.names, next.values)); setChart(i, next, key); }} /></FormField>
            );
            return (
              <div key={i} role="group" aria-label={`Graphique ${i + 1}`} className="template-tools" onFocus={() => onSpot(zones(c.names, c.values))}>
                <FormField label="Forme" htmlFor={`${id}-form`}>
                  <select id={`${id}-form`} value={c.form} onChange={(e) => setChart(i, { ...c, form: e.target.value as ChartForm })}>
                    {CHART_FORMS.map((f) => <option key={f} value={f}>{CHART_LABELS[f]}</option>)}
                  </select>
                </FormField>
                <FormField label="Titre" htmlFor={`${id}-title`}><input id={`${id}-title`} value={c.title} maxLength={200} onChange={(e) => setChart(i, { ...c, title: e.target.value.replace(/\{\{/g, '{') }, 'title')} /></FormField>
                {zone('names', 'Cases des noms')}
                {zone('values', 'Cases des valeurs')}
                {zone('at', 'Placé en')}
                <FormField label="Taille" htmlFor={`${id}-size`}>
                  <select id={`${id}-size`} value={c.size} onChange={(e) => setChart(i, { ...c, size: e.target.value as SheetChartSize })}>
                    {SHEET_CHART_SIZES.map((k) => <option key={k} value={k}>{CHART_SIZES[k].label}</option>)}
                  </select>
                </FormField>
                <Button size="sm" variant="ghost" aria-label={`Supprimer le graphique ${i + 1}`} onClick={removed(() => setChart(i, null))}>Supprimer</Button>
                {wrongCharts[i] && <p className="small template-warning" role="note">{wrongCharts[i]}</p>}
              </div>
            );
          })}
          <MoreHelp lead="Pour comparer deux colonnes voisines, citez-les ensemble, comme B6:C6.">
            <p>Le graphique suit ses cases : changez un nombre dans Excel, il se redessine. L’en-tête au-dessus des valeurs nomme chaque série.</p>
            <p>Pour compter par état, faites d’abord un petit tableau avec <code>NB.SI</code>, puis un graphique de ce tableau.</p>
          </MoreHelp>
        </section>
      )}
      {list !== null && <p className="small muted" role="note">Une plage qui touche la ligne {list} va jusqu’au bout de la liste.</p>}
    </div>
    </Side>
  );
}
