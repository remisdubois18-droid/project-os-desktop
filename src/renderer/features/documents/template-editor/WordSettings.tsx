/** Réglages de la page Word (D-755) : ceux de l'élément choisi, puis ceux de la page et de son allure. */
import type { ReactNode } from 'react';
import type { NativeAlign, NativeBlock } from '../../../../core/contracts/api/documents';
import { NATIVE_LIMITS, NATIVE_TEXT_SIZE } from '../../../../core/contracts/api/documents-native';
import type { TemplateAspect, TemplateContent, TemplatePage } from '../../../../core/contracts/api/documents-template-editor';
import { CHARTER_FONTS } from '../../../../core/documents/charter';
import { ACCENTS } from '../../../../core/documents/template-design';
import { MenuButton } from '../../../components/Menu';
import { sizedTo } from '../../../components/rich-editor/page/picture';
import type { PageEditorApi, PageSelection } from '../../../components/rich-editor/page/PageEditorCore';
import { Button } from '../../../components/ui';
import { Choose, Colors, Measure, Row, Segments, Settings, type Choice } from './EditorZones';
import { textWidth, type PaperCell } from './PaperWidget';
import { addColumn, addRow, columnWidth, lookOf, minWidth, removeColumn, removeRow, widthsOf, type TableData } from './table-steps';

const SHAPES: readonly Choice[] = [['text', 'Texte'], ['h1', 'Titre 1'], ['h2', 'Titre 2'], ['h3', 'Titre 3'], ['bullet', 'Liste à puces'], ['number', 'Liste numérotée'], ['todo', 'Case à cocher'], ['quote', 'Citation'], ['callout', 'Encadré'], ['code', 'Code']];
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];
const PLACES: readonly Choice[] = [['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']];

/* ------------------------------------------------------------------ Élément choisi */

function TextSettings({ s, page }: { s: PageSelection; page: PageEditorApi }) {
  const title = s.choice === 'title';
  const sized = !title && !/^h\d$/.test(s.choice);
  const known = s.size === undefined ? '' : s.size === null ? 'mix' : String(s.size);
  const sizes: Choice[] = [['', 'Ordinaire'], ...(s.size === null ? [['mix', 'Plusieurs'] as const] : []), ...[...new Set([...SIZES, ...(s.size ? [s.size] : [])])].filter((n) => n >= NATIVE_TEXT_SIZE.min).sort((a, b) => a - b).map((n) => [String(n), `${String(n).replace('.', ',')} points`] as const)];
  return (
    <Settings title={title ? 'Titre du document' : 'Texte choisi'} first testId="template-text-settings">
      {!title && <Choose label="Forme" value={SHAPES.some(([k]) => k === s.choice) ? s.choice : 'text'} options={SHAPES} onChange={(k) => page.setShape(k)} />}
      {sized && <Choose label="Taille" value={known} options={sizes} onChange={(v) => { if (v !== 'mix') page.setSize(v ? Number(v) : null); }} />}
      <Choose label="Place" value={s.align} options={[...PLACES.map(([k, n]) => [k, k === 'center' ? 'Au centre' : `À ${n.toLowerCase()}`] as const), ['justify', 'Justifié']]} onChange={(k) => page.setAlign(k as NativeAlign | 'left')} />
    </Settings>
  );
}

type ImageBlock = Extract<NativeBlock, { kind: 'image' }>;

/** `set` reçoit le geste, pas son résultat : deux réglages qui se suivent de près s'ajoutent, le second ne défait pas le premier. */
function ImageSettings({ block: b, width, set, remove }: { block: ImageBlock; width: number; set: (step: (now: ImageBlock) => ImageBlock) => void; remove: () => void }) {
  const place = b.wrap ?? (b.align === 'center' || b.align === 'right' ? b.align : 'left');
  const put = (to: string, around: boolean) => set(({ align: _align, wrap: _wrap, ...rest }) => (around ? { ...rest, wrap: to === 'right' ? 'right' : 'left' } : { ...rest, ...(to === 'left' ? {} : { align: to as 'center' | 'right' }) }));
  return (
    <Settings title="Image choisie" first testId="template-image-settings">
      <Measure label="Largeur" unit="cm" value={Math.round(b.width) / 10} min={0.5} max={Math.floor(width) / 10} step={0.5} onChange={(cm) => set((now) => ({ ...now, ...sizedTo(now, cm * 10) }))} />
      <Segments label="Place" value={place} options={b.wrap ? PLACES.filter(([k]) => k !== 'center') : PLACES} onChange={(k) => put(k, !!b.wrap)} />
      <Segments label="Texte autour" value={b.wrap ? 'oui' : 'non'} options={[['oui', 'Oui'], ['non', 'Non']]} onChange={(k) => put(place, k === 'oui')} />
      <Row label="Description" htmlFor="template-image-alt">
        <input id="template-image-alt" data-no-insert value={b.alt} maxLength={1000} placeholder="Ce qu’elle montre" title="Lue à qui ne voit pas l’image" onChange={(e) => { const alt = e.target.value; set((now) => ({ ...now, alt })); }} />
      </Row>
      <Button size="sm" variant="ghost" onClick={remove}>Retirer l’image</Button>
    </Settings>
  );
}

function TableSettings({ data, cell, accent, set, remove }: { data: TableData; cell: PaperCell | null; accent: string | null; set: (step: (now: TableData) => TableData) => void; remove: () => void }) {
  const { block: b } = data;
  const row = Math.min(cell?.row ?? 0, b.rows.length - 1);
  const col = Math.min(cell?.col ?? 0, b.columns.length - 1);
  const look = b.look ?? {};
  const dress = (step: (now: TableData['block']) => TableData['block']) => set((now) => ({ ...now, block: step(now.block) }));
  const off = (why: string | false) => (why ? { disabled: why } : {});
  const full = b.rows.length >= NATIVE_LIMITS.rows && `Un tableau compte au plus ${NATIVE_LIMITS.rows} lignes.`;
  const wide = b.columns.length >= NATIVE_LIMITS.columns && `Un tableau compte au plus ${NATIVE_LIMITS.columns} colonnes.`;
  const options = [...(accent && !ACCENTS.some((a) => a.value === accent) ? [{ value: accent, label: 'Couleur du modèle' }] : []), ...ACCENTS, { value: 'E5E7EB', label: 'Gris clair' }];
  return (
    <Settings title="Tableau choisi" first testId="template-table-settings">
      <div className="template-row-actions">
        <MenuButton size="sm" label="Ligne" ariaLabel="Ligne du tableau" entries={[
          { key: 'above', label: 'Ajouter une ligne au-dessus', onSelect: () => set((now) => addRow(now, Math.max(row, 0))), ...off(full || (row < 0 && 'La première ligne reste en haut.')) },
          { key: 'below', label: 'Ajouter une ligne en dessous', onSelect: () => set((now) => addRow(now, row + 1)), ...off(full) },
          { key: 'remove', label: 'Supprimer la ligne', separatorBefore: true, onSelect: () => set((now) => removeRow(now, row)), ...off(row < 0 && 'La première ligne ne se supprime pas.') },
        ]} />
        <MenuButton size="sm" label="Colonne" ariaLabel="Colonne du tableau" entries={[
          { key: 'left', label: 'Ajouter une colonne à gauche', onSelect: () => set((now) => addColumn(now, col)), ...off(wide) },
          { key: 'right', label: 'Ajouter une colonne à droite', onSelect: () => set((now) => addColumn(now, col + 1)), ...off(wide) },
          { key: 'remove', label: 'Supprimer la colonne', separatorBefore: true, onSelect: () => set((now) => removeColumn(now, col)), ...off(b.columns.length <= 1 && 'Un tableau garde au moins une colonne.') },
        ]} />
      </div>
      <Segments label="Première ligne" value={look.plain ? 'plain' : 'head'} options={[['head', 'En-tête'], ['plain', 'Ordinaire']]} onChange={(k) => dress((now) => lookOf(now, { plain: k === 'plain' ? true : undefined }))} />
      <Colors label="Fond de la première ligne" none="Aucun fond" value={look.fill ?? null} options={options} onChange={(fill) => dress((now) => lookOf(now, { fill: fill ?? undefined }))} />
      <Choose label="Traits" value={look.lines ?? ''} options={[['', 'Partout'], ['rows', 'Entre les lignes'], ['none', 'Aucun']]} onChange={(k) => dress((now) => lookOf(now, { lines: k ? (k as 'rows' | 'none') : undefined }))} />
      {b.columns.length > 1 && <Measure label={`Largeur de la colonne ${col + 1}`} unit="%" value={Math.round(widthsOf(b)[col]!)} min={minWidth(b.columns.length)} max={100 - minWidth(b.columns.length) * (b.columns.length - 1)} onChange={(w) => dress((now) => columnWidth(now, col, w))} />}
      {look.widths && <Button size="sm" variant="ghost" onClick={() => dress((now) => lookOf(now, { widths: undefined, even: true }))}>Colonnes égales</Button>}
      {!look.widths && b.columns.length > 1 && (
        <label className="checkbox">
          <input type="checkbox" checked={!look.even} onChange={(e) => dress((now) => lookOf(now, { even: e.target.checked ? undefined : true }))} />
          Adapter les colonnes et la taille du texte au contenu d’une liste
        </label>
      )}
      <Button size="sm" variant="ghost" onClick={remove}>Retirer le tableau</Button>
    </Settings>
  );
}

export function SelectionSettings({ selection: s, page, pageApi, cell, accent }: { selection: PageSelection | null; page: TemplatePage; pageApi: PageEditorApi | null; cell: PaperCell | null; accent: string | null }) {
  if (!s || !pageApi) return null;
  if (!s.widget) return <TextSettings s={s} page={pageApi} />;
  const { widget } = s;
  const { block } = widget;
  const remove = () => pageApi.removeBlock(s.key);
  if (block.kind === 'image') return <ImageSettings block={block} width={textWidth(page)} set={(step) => pageApi.setWidget(s.key, (now) => (now.block.kind === 'image' ? { ...now, block: step(now.block) } : now))} remove={remove} />;
  if (block.kind === 'table') return <TableSettings data={{ ...widget, block }} cell={cell} accent={accent} set={(step) => pageApi.setWidget(s.key, (now) => (now.block.kind === 'table' ? { ...now, ...step({ ...now, block: now.block }) } : now))} remove={remove} />;
  return null;
}

/* ------------------------------------------------------------------ Page et allure */

const FORMATS: readonly (readonly [key: string, label: string, width: number, height: number])[] = [['a4', 'A4', 210, 297], ['a3', 'A3', 297, 420], ['a5', 'A5', 148, 210], ['letter', 'Lettre US', 215.9, 279.4]];
const MARGINS: readonly (readonly [key: string, label: string, mm: number])[] = [['normal', 'Normales', 25], ['narrow', 'Étroites', 12.7], ['wide', 'Larges', 35]];
const near = (a: number, b: number) => Math.abs(a - b) < 0.6;
const SIDES = [['top', 'Haut'], ['bottom', 'Bas'], ['left', 'Gauche'], ['right', 'Droite']] as const;

export function PageSettings({ page, onChange, children }: { page: TemplatePage | null; onChange: (next: TemplatePage) => void; /** En-tête et pied de page. */ children?: ReactNode }) {
  if (!page) {
    return (
      <Settings title="Page">
        <p className="small muted">La page de ce modèle a plusieurs parties, des colonnes ou des mesures peu courantes. Elle se règle dans Word.</p>
        {children}
      </Settings>
    );
  }
  const [short, long] = [Math.min(page.width, page.height), Math.max(page.width, page.height)];
  const across = page.width > page.height;
  const format = FORMATS.find(([, , w, h]) => near(w, short) && near(h, long))?.[0] ?? '';
  const { margins } = page;
  const usual = MARGINS.find(([, , mm]) => SIDES.every(([s]) => near(margins[s], mm)))?.[0] ?? '';
  /** Une page plus petite garde au moins la place d'écrire. */
  const sized = (width: number, height: number): TemplatePage => {
    const fit = (a: number, b: number, whole: number) => Math.min(1, (whole - 30) / (a + b || 1));
    const [x, y] = [fit(margins.left, margins.right, width), fit(margins.top, margins.bottom, height)];
    const tenth = (n: number) => Math.floor(n * 10) / 10;
    return { width, height, margins: x === 1 && y === 1 ? margins : { left: tenth(margins.left * x), right: tenth(margins.right * x), top: tenth(margins.top * y), bottom: tenth(margins.bottom * y) } };
  };
  const setSide = (side: (typeof SIDES)[number][0], cm: number) => onChange({ ...page, margins: { ...margins, [side]: Math.round(cm * 100) / 10 } });
  const opposite = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
  return (
    <Settings title="Page" testId="template-page-settings">
      <Choose label="Format" value={format} options={[...(format ? [] : [['', `${page.width} × ${page.height} mm`] as const]), ...FORMATS.map(([k, n]) => [k, n] as const)]} onChange={(k) => { const f = FORMATS.find(([x]) => x === k); if (f) onChange(across ? sized(f[3], f[2]) : sized(f[2], f[3])); }} />
      <Segments label="Sens" value={across ? 'across' : 'up'} options={[['up', 'Portrait'], ['across', 'Paysage']]} onChange={(k) => { if ((k === 'across') !== across) onChange(sized(page.height, page.width)); }} />
      <Choose label="Marges" value={usual} options={[...(usual ? [] : [['', 'À ma façon'] as const]), ...MARGINS.map(([k, n]) => [k, n] as const)]} onChange={(k) => { const m = MARGINS.find(([x]) => x === k); if (m) onChange({ ...page, margins: { top: m[2], bottom: m[2], left: m[2], right: m[2] } }); }} />
      <details>
        <summary>Régler chaque marge</summary>
        {SIDES.map(([side, label]) => <Measure key={side} label={label} unit="cm" value={Math.round(margins[side]) / 10} min={0} max={Math.min(10, Math.floor((side === 'top' || side === 'bottom' ? page.height : page.width) - margins[opposite[side]] - 30) / 10)} step={0.1} onChange={(cm) => setSide(side, cm)} />)}
      </details>
      {children}
    </Settings>
  );
}

export function LookSettings({ aspect, usual, changeable, onChange, children }: { aspect: NonNullable<TemplateContent['aspect']>; /** Allure de la charte ou celle de départ, pour compléter un modèle qui n'en a pas. */ usual: TemplateAspect; changeable: boolean; onChange: (next: TemplateAspect) => void; /** Charte. */ children?: ReactNode }) {
  if (!changeable) return null;
  const full: TemplateAspect = { titleFont: aspect.titleFont, textFont: aspect.textFont, accent: aspect.accent ?? usual.accent, second: aspect.second ?? usual.second };
  const fonts = (now: string): Choice[] => [...(CHARTER_FONTS.some((f) => f === now) ? [] : [[now, now] as const]), ...CHARTER_FONTS.map((f) => [f, f] as const)];
  return (
    <Settings title="Allure" testId="template-look-settings">
      <Colors label="Couleur des titres" value={aspect.accent} options={[{ value: '000000', label: 'Noir' }, ...ACCENTS]} other="Une autre couleur" onChange={(accent) => { if (accent) onChange({ ...full, accent, second: aspect.second && aspect.second !== aspect.accent ? aspect.second : accent }); }} />
      <Choose label="Police des titres" value={aspect.titleFont} options={fonts(aspect.titleFont)} onChange={(titleFont) => onChange({ ...full, titleFont, ...(aspect.accent ? {} : { accent: '000000', second: '000000' }) })} />
      <Choose label="Police du texte" value={aspect.textFont} options={fonts(aspect.textFont)} onChange={(textFont) => onChange({ ...full, textFont, ...(aspect.accent ? {} : { accent: '000000', second: '000000' }) })} />
      {children}
    </Settings>
  );
}
