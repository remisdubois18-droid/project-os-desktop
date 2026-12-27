/**
 * Composer un classeur (D-623) : une grille par feuille, qui ressemble au fichier produit. L'aspect se choisit case par case ou ligne par
 * ligne. La ligne d'une liste reste la dernière de sa feuille : c'est elle qui se répète pour chaque élément.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { CALC_FORMATS, TEMPLATE_DESIGN_LIMITS as LIMITS, type CalcFormat, type SheetCellDesign, type SheetDesign, type SheetLook, type WorkbookDesign } from '../../../../core/contracts/api/documents-template-editor';
import { addSheet, calcIssues, columnAdded, columnRemoved, columnZone, isListRow, listLineOf, pasted, rowAdded, rowMoved, rowRemoved, sheetName, withCell } from '../../../../core/documents/template-compose';
import { columnLetters } from '../../../../core/connectors/xlsx-sheet';
import { CALC_NAMES } from '../../../../core/spreadsheets/calc';
import type { Zone } from '../../../../core/spreadsheets/sheet-rules';
import { MenuButton } from '../../../components/Menu';
import { MoreHelp } from '../../../components/MoreHelp';
import { SlotInput } from './SlotInput';
import { Button, FormField } from '../../../components/ui';
import { AccentPicker } from './AccentPicker';
import { designFonts } from './design-fonts';
import { addChart, addRule, fullCharts, fullRules, SheetVisuals } from './SheetVisuals';

const LOOKS: readonly [SheetLook | '', string][] = [['', 'Texte ordinaire'], ['title', 'Titre'], ['header', 'En-tête de tableau'], ['cell', 'Case de tableau'], ['strong', 'Texte en gras'], ['note', 'Note']];
const FORMATS: Readonly<Record<CalcFormat, string>> = { integer: 'Nombre entier', decimal: 'Deux décimales', euro: 'Montant en euros', percent: 'Pourcentage', date: 'Date' };
/** Calculs d'une colonne, posés dans la case choisie. */
const COLUMN_CALCS = [['SOMME', 'Total de la colonne'], ['MOYENNE', 'Moyenne'], ['NB', 'Nombre de valeurs'], ['MIN', 'Plus petite valeur'], ['MAX', 'Plus grande valeur']] as const;
const ALIGNS = [['', 'À gauche'], ['center', 'Au centre'], ['right', 'À droite']] as const;

export function SheetComposer({ design, onChange, current, onCurrent, charter: _charter }: { /** Bouton de la charte, avec les réglages. */ charter?: ReactNode; design: WorkbookDesign; onChange: (next: WorkbookDesign, field?: string) => void; /** Feuille montrée. */ current: number; onCurrent: (sheet: number) => void }) {
  const at = Math.min(current, design.sheets.length - 1);
  const sheet = design.sheets[at]!;
  const [cell, setCell] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  /** Ce que le dernier collage n'a pas pu poser. */
  const [cut, setCut] = useState(false);
  /** Cases du réglage en cours, montrées dans la grille. */
  const [spot, setSpot] = useState<Zone[]>([]);
  useEffect(() => {
    setSpot([]);
    setCell({ r: 0, c: 0 });
    setCut(false);
  }, [at]);
  const r = Math.min(cell.r, sheet.rows.length - 1);
  const c = Math.min(cell.c, sheet.widths.length - 1);
  const chosen: SheetCellDesign = sheet.rows[r]?.[c] ?? { text: '' };
  const set = (next: SheetDesign, field?: string) => onChange({ ...design, sheets: design.sheets.map((s, i) => (i === at ? next : s)) }, field);
  const paint = (row: boolean, change: (x: SheetCellDesign) => SheetCellDesign) => {
    let next = sheet;
    for (let k = row ? 0 : c; k <= (row ? sheet.widths.length - 1 : c); k++) next = withCell(next, r, k, change(next.rows[r]?.[k] ?? { text: '' }));
    set(next);
  };
  const looked = (look: SheetLook | '') => ({ look: _was, ...x }: SheetCellDesign): SheetCellDesign => (look ? { ...x, look } : x);
  const name = `Feuille ${at + 1}`;
  const onList = isListRow(sheet.rows[r]);
  const listLine = listLineOf(sheet);
  const wrong = calcIssues(sheet);
  /** Ce que compte un calcul de colonne : la colonne de la liste, sinon les cases remplies au-dessus de la case choisie. */
  const countedZone = (): string | { why: string } => {
    if (onList) return { why: 'La ligne d’une liste se répète : choisissez une case au-dessus.' };
    if (listLine !== null) return `${columnLetters(c)}${listLine}:${columnLetters(c)}${listLine}`;
    const above = sheet.rows[r - 1]?.[c];
    return !above?.text || above.look === 'header' || above.look === 'title' ? { why: 'Choisissez la case sous les nombres à compter.' } : columnZone({ ...sheet, rows: sheet.rows.slice(0, r) }, r - 1, c);
  };
  const counted = countedZone();
  const fullRows = sheet.rows.length >= LIMITS.rows ? `Une feuille compte au plus ${LIMITS.rows} lignes.` : undefined;
  const fullColumns = sheet.widths.length >= LIMITS.columns ? `Une feuille compte au plus ${LIMITS.columns} colonnes.` : undefined;
  const off = (reason: string | undefined) => (reason ? { disabled: reason } : {});
  return (
    <div className="template-sheets" data-testid="template-sheets">
      <div className="template-tabs" role="group" aria-label="Feuilles du classeur">
        {design.sheets.map((s, i) => (
          <button key={i} type="button" className="btn btn-secondary btn-sm" aria-pressed={i === at} onClick={() => onCurrent(i)}>{s.name || `Feuille ${i + 1}`}</button>
        ))}
        <Button size="sm" variant="ghost" disabled={design.sheets.length >= LIMITS.sheets} onClick={() => { onChange(addSheet(design)); onCurrent(design.sheets.length); }}>Ajouter une feuille</Button>
      </div>
      <div className="template-tools" data-no-insert>
        <FormField label="Nom de la feuille" htmlFor="template-sheet-name">
          <input id="template-sheet-name" value={sheet.name} maxLength={31} onChange={(e) => set({ ...sheet, name: e.target.value }, `name${at}`)} onBlur={() => { const clean = sheetName(sheet.name, design.sheets.filter((_, i) => i !== at).map((s) => s.name), name); if (clean !== sheet.name) set({ ...sheet, name: clean }); }} />
        </FormField>
        <FormField label={`Aspect de la case ${columnLetters(c)}${r + 1}`} htmlFor="template-look">
          <select id="template-look" value={chosen.look ?? ''} onChange={(e) => paint(false, looked(e.target.value as SheetLook | ''))}>
            {LOOKS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </FormField>
        <FormField label="Alignement" htmlFor="template-align">
          <select id="template-align" value={chosen.align ?? ''} onChange={(e) => { const align = e.target.value as 'center' | 'right' | ''; paint(false, ({ align: _was, ...x }) => (align ? { ...x, align } : x)); }}>
            {ALIGNS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </FormField>
        <FormField label={`Largeur de la colonne ${columnLetters(c)}`} htmlFor="template-width">
          <input id="template-width" type="number" min={4} max={120} value={sheet.widths[c]} onChange={(e) => { const w = Math.round(Number(e.target.value)); if (w >= 4 && w <= 120) set({ ...sheet, widths: sheet.widths.map((x, i) => (i === c ? w : x)) }, `w${at}.${c}`); }} />
        </FormField>
        <MenuButton size="sm" label="Ligne" testId="template-row" entries={[
          { key: 'look', label: 'Donner cet aspect à toute la ligne', onSelect: () => paint(true, looked(chosen.look ?? '')) },
          { key: 'above', label: 'Ajouter une ligne au-dessus', separatorBefore: true, onSelect: () => set(rowAdded(sheet, r)), ...off(fullRows) },
          { key: 'below', label: 'Ajouter une ligne en dessous', onSelect: () => { set(rowAdded(sheet, r + 1)); setCell({ r: r + 1, c }); }, ...off(fullRows ?? (onList ? 'Rien ne suit la ligne d’une liste : elle se répète jusqu’en bas de la feuille.' : undefined)) },
          { key: 'up', label: 'Monter la ligne', onSelect: () => { set(rowMoved(sheet, r, -1)); setCell({ r: Math.max(0, r - 1), c }); }, ...off(r === 0 ? 'C’est la première ligne.' : onList ? 'La ligne d’une liste reste la dernière.' : undefined) },
          { key: 'down', label: 'Descendre la ligne', onSelect: () => { set(rowMoved(sheet, r, 1)); setCell({ r: r + 1, c }); }, ...off(r >= sheet.rows.length - 1 ? 'C’est la dernière ligne.' : isListRow(sheet.rows[r + 1]) ? 'La ligne d’une liste reste la dernière.' : undefined) },
          { key: 'remove', label: 'Supprimer la ligne', separatorBefore: true, onSelect: () => set(rowRemoved(sheet, r)), ...off(sheet.rows.length <= 1 ? 'Une feuille garde au moins une ligne.' : undefined) },
        ]} />
        <MenuButton size="sm" label="Colonne" testId="template-column" entries={[
          { key: 'left', label: 'Ajouter une colonne à gauche', onSelect: () => set(columnAdded(sheet, c)), ...off(fullColumns) },
          { key: 'right', label: 'Ajouter une colonne à droite', onSelect: () => { set(columnAdded(sheet, c + 1)); setCell({ r, c: c + 1 }); }, ...off(fullColumns) },
          { key: 'remove', label: 'Supprimer la colonne', separatorBefore: true, onSelect: () => set(columnRemoved(sheet, c)), ...off(sheet.widths.length <= 1 ? 'Une feuille garde au moins une colonne.' : undefined) },
        ]} />
        <MenuButton size="sm" label="Calcul" testId="template-calc" entries={COLUMN_CALCS.map(([name, label]) => ({ key: name, label, onSelect: () => typeof counted === 'string' && set(withCell(sheet, r, c, { ...chosen, text: `=${name}(${counted})` })), ...off(typeof counted === 'string' ? undefined : counted.why) }))} />
        {chosen.text.trim().startsWith('=') && (
          <FormField label="Écriture du résultat" htmlFor="template-format">
            <select id="template-format" value={chosen.format ?? ''} onChange={(e) => { const format = e.target.value as CalcFormat | ''; paint(false, ({ format: _was, ...x }) => (format ? { ...x, format } : x)); }}>
              <option value="">Comme les cases comptées</option>
              {CALC_FORMATS.map((f) => <option key={f} value={f}>{FORMATS[f]}</option>)}
            </select>
          </FormField>
        )}
        <Button size="sm" variant="ghost" disabled={fullRules(sheet)} onClick={() => set(addRule(sheet, r, c))}>Ajouter une couleur</Button>
        <Button size="sm" variant="ghost" disabled={fullCharts(sheet)} onClick={() => set(addChart(sheet, r, c))}>Ajouter un graphique</Button>
        <Button size="sm" variant="ghost" disabled={design.sheets.length <= 1} onClick={() => { onChange({ ...design, sheets: design.sheets.filter((_, i) => i !== at) }); onCurrent(Math.max(0, at - 1)); }}>Supprimer la feuille</Button>
        <AccentPicker value={design.accent} onChange={(accent) => onChange({ ...design, accent })} />
      </div>
      <div className="table-wrap template-grid" style={{ ['--template-accent' as string]: `#${design.accent}`, ...designFonts(design.fonts) }}>
        <table aria-label={sheet.name || name}>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Ligne</span></th>
              {sheet.widths.map((w, k) => <th key={k} scope="col" style={{ minWidth: `${Math.max(6, w * 0.55)}rem` }}>{columnLetters(k)}</th>)}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row, i) => (
              <tr key={i} data-list-row={isListRow(row) || undefined}>
                <th scope="row">{i + 1}</th>
                {sheet.widths.map((_, k) => {
                  const x = row[k] ?? { text: '' };
                  return (
                    <td key={k} data-look={x.look} data-spot={spot.some((z) => i + 1 >= z.r1 && i + 1 <= z.r2 && k >= z.c1 && k <= z.c2) || undefined} data-current={(i === r && k === c) || undefined}>
                      <SlotInput aria-label={`Case ${columnLetters(k)}${i + 1}`} value={x.text} maxLength={LIMITS.text} style={{ textAlign: x.align ?? 'left' }} onFocus={() => setCell({ r: i, c: k })} onPaste={(e) => {
                        const put = pasted(sheet, i, k, e.clipboardData.getData('text/plain'));
                        if (!put) return;
                        e.preventDefault();
                        set(put.sheet);
                        setCut(put.cut);
                      }} onChange={(e) => set(withCell(sheet, i, k, { ...x, text: e.target.value }), `${at}.${i}.${k}`)} onKeyDown={(e) => {
                        if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') || e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
                        const next = e.currentTarget.closest('tbody')?.querySelectorAll('tr')[i + (e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey) ? -1 : 1)]?.querySelectorAll('input')[k];
                        e.preventDefault();
                        next?.focus();
                      }} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {wrong.map((x) => <p key={x.cell} className="small template-warning" role="note">Case {x.cell} : {x.why}</p>)}
      {cut && <p className="small template-warning" role="status">Le tableau collé est trop grand pour cette feuille : la fin n’a pas été collée. Une feuille compte au plus {LIMITS.rows} lignes et {LIMITS.columns} colonnes.</p>}
      {isListRow(sheet.rows.at(-1)) && <p className="small muted" role="note">La dernière ligne se répète pour chaque élément de la liste.</p>}
      <MoreHelp lead="Une case qui commence par « = » calcule, par exemple =B6-C6." label="Voir les calculs possibles">
        <p>Opérations : <code>+</code> <code>-</code> <code>*</code> <code>/</code> <code>%</code> et les comparaisons. Fonctions : {Object.keys(CALC_NAMES).join(', ')}.</p>
        <p><code>=SI(C6&gt;B6;"Dépassé";"")</code> écrit un mot selon la valeur. <code>=NB.SI(D6:D6;"Terminé")</code> compte les lignes terminées.</p>
        <p>Dans la ligne d’une liste, le calcul se refait sur chaque ligne.</p>
      </MoreHelp>
      <SheetVisuals sheet={sheet} at={at} onChange={set} onSpot={setSpot} />
    </div>
  );
}
