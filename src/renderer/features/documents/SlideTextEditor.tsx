/**
 * D-288, tranche Doc-G (T-PPTX, L2bis-C1) — texte d'une présentation PowerPoint reçue, lu par `documents.readNative` : titre et
 * paragraphes de chaque diapositive (masquées comprises et signalées), cellules des tableaux, notes de l'orateur. Un paragraphe
 * verrouillé est montré avec son motif et jamais envoyé. Seuls les paragraphes modifiés sont envoyés à
 * `documents.saveNativeVersion` (`slideEdits`) ; l'enchaînement d'enregistrement, de refus et de reprise reste celui de
 * `NativeEditor`.
 *
 * Tranche b3-editeur (L2bis-B1) : en modification, chaque diapositive se monte, se descend, se duplique ou se retire. Le
 * brouillon d'ordre est la **liste finale** des parties (`slideOrder` : une partie répétée est une copie, une partie absente est
 * retirée), envoyée telle quelle à l'enregistrement ; le paquet est réécrit par le service (`restructureSlides`). Une diapositive
 * que Project OS ne sait pas recopier sans perte montre « Dupliquer » désactivé avec son motif. Une copie se lit seulement : son
 * texte se corrige après l'enregistrement. Une diapositive retirée se remet d'un clic tant que rien n'est enregistré.
 */
import type { NativeSlide, NativeSlideParagraph } from '../../../core/contracts/api/documents';
import { Badge, Button } from '../../components/ui';
import './native-office.css';

/** Brouillon : texte saisi par paragraphe (`partie#rang`). */
export type SlideDraft = Readonly<Record<string, string>>;

export const slideKey = (p: Pick<NativeSlideParagraph, 'part' | 'paragraph'>) => `${p.part}#${p.paragraph}`;

/**
 * Diapositive lue, avec le motif du verrouillage de sa duplication (`null` : se duplique ; absent : réponse d'avant b3-editeur,
 * traitée comme verrouillée par prudence).
 */
export type EditableSlide = NativeSlide & { copyLock?: string | null };

/** Ordre de départ : les parties des diapositives, dans l'ordre de la version lue. */
export const initialSlideOrder = (slides: readonly NativeSlide[]) => slides.map((s) => s.part);

/** Ordre à envoyer : la liste finale si elle diffère de l'ordre de départ, sinon `undefined` (aucun changement d'ordre). */
export function slideOrderChange(slides: readonly NativeSlide[], order: readonly string[] | null | undefined): string[] | undefined {
  if (!order) return undefined;
  const start = initialSlideOrder(slides);
  return order.length === start.length && order.every((p, i) => p === start[i]) ? undefined : [...order];
}

/**
 * Paragraphes modifiés du brouillon (texte différent du texte lu), dans l'ordre de la présentation ; jamais un verrouillé, ni un
 * paragraphe d'une diapositive retirée de l'ordre (`order`), que le service refuserait.
 */
export function slideEdits(slides: readonly NativeSlide[], draft: SlideDraft, order?: readonly string[] | null): { part: string; paragraph: number; text: string }[] {
  const kept = order ? new Set(order) : null;
  return slides
    .filter((s) => !kept || kept.has(s.part))
    .flatMap((s) => [...s.paragraphs, ...s.notes])
    .filter((p) => p.locked === null && draft[slideKey(p)] !== undefined && draft[slideKey(p)] !== p.text)
    .map((p) => ({ part: p.part, paragraph: p.paragraph, text: draft[slideKey(p)]! }));
}

/** Déplace l'entrée `at` de `delta` rangs (−1 : monter ; +1 : descendre). */
export function moveSlide(order: readonly string[], at: number, delta: -1 | 1): string[] {
  const to = at + delta;
  if (to < 0 || to >= order.length) return [...order];
  const out = [...order];
  [out[at], out[to]] = [out[to]!, out[at]!];
  return out;
}

/** Duplique l'entrée `at` : la copie est placée juste après. */
export const duplicateSlide = (order: readonly string[], at: number): string[] => [...order.slice(0, at + 1), order[at]!, ...order.slice(at + 1)];

/** Retire l'entrée `at` (une copie, ou l'original : la première copie restante devient alors l'original, à son rang). */
export const removeSlide = (order: readonly string[], at: number): string[] => (order.length <= 1 ? [...order] : order.filter((_, i) => i !== at));

interface Props {
  slides: readonly EditableSlide[];
  draft: SlideDraft;
  /** Faux : lecture seule (aucun champ de saisie). */
  editing: boolean;
  onChange: (key: string, text: string) => void;
  /** b3-editeur : brouillon d'ordre (liste finale des parties) ; absent : ordre de la version lue, sans boutons d'ordre. */
  order?: readonly string[] | null | undefined;
  onOrder?: ((order: string[]) => void) | undefined;
}

function Locked({ p }: { p: NativeSlideParagraph }) {
  return (
    <span className="native-locked-text" data-native-locked="true" title={`Verrouillé : ${p.locked}`}>
      {p.text || <span className="muted">(vide)</span>} <span className="muted small">— verrouillé : {p.locked}</span>
    </span>
  );
}

function Paragraph({ p, label, draft, editing, onChange }: { p: NativeSlideParagraph; label: string; draft: SlideDraft; editing: boolean; onChange: Props['onChange'] }) {
  if (p.locked !== null) return <Locked p={p} />;
  const value = draft[slideKey(p)] ?? p.text;
  if (!editing) return <span style={{ whiteSpace: 'pre-wrap' }}>{p.text}</span>;
  const multi = value.includes('\n');
  return multi ? (
    <textarea aria-label={label} value={value} rows={Math.min(6, value.split('\n').length)} onChange={(e) => onChange(slideKey(p), e.target.value)} />
  ) : (
    <input aria-label={label} value={value} onChange={(e) => onChange(slideKey(p), e.target.value)} style={p.title ? { fontWeight: 'var(--weight-strong)' } : undefined} />
  );
}

/** Tableaux d'une diapositive : cellules rangées par ligne et colonne. */
function Tables({ slide, draft, editing, onChange }: { slide: NativeSlide } & Omit<Props, 'slides'>) {
  const cells = slide.paragraphs.filter((p) => p.cell !== null);
  const tables = [...new Set(cells.map((p) => p.cell!.table))];
  return (
    <>
      {tables.map((t) => {
        const own = cells.filter((p) => p.cell!.table === t);
        const rows = Math.max(...own.map((p) => p.cell!.row)) + 1;
        const cols = Math.max(...own.map((p) => p.cell!.col)) + 1;
        return (
          <div className="table-wrap" key={t}>
            <table className="table native-slide-table" data-native-slide-table={t}>
              <caption className="small muted">Tableau {t + 1}</caption>
              <tbody>
                {Array.from({ length: rows }, (_, r) => (
                  <tr key={r}>
                    {Array.from({ length: cols }, (_, c) => {
                      const ps = own.filter((p) => p.cell!.row === r && p.cell!.col === c);
                      return (
                        <td key={c}>
                          {ps.map((p, k) => (
                            <div key={k}>
                              <Paragraph p={p} label={`Tableau ${t + 1} de la diapositive ${slide.number}, ligne ${r + 1}, colonne ${c + 1}${ps.length > 1 ? `, paragraphe ${k + 1}` : ''}`} draft={draft} editing={editing} onChange={onChange} />
                            </div>
                          ))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </>
  );
}

function SlideBody({ s, n, draft, editing, onChange }: { s: EditableSlide; n: number } & Pick<Props, 'draft' | 'editing' | 'onChange'>) {
  const free = s.paragraphs.filter((p) => p.cell === null);
  return (
    <>
      {free.length === 0 && s.paragraphs.length === 0 && <p className="muted small">Aucun texte sur cette diapositive (le texte hérité du masque ne se modifie pas ici).</p>}
      {free.map((p) => {
        // Paragraphes numérotés hors titre (1, 2… dans l'ordre de la diapositive).
        const k = free.filter((q) => !q.title && q.paragraph <= p.paragraph).length;
        return (
          <div key={p.paragraph} className="native-slide-paragraph">
            <span className="small muted">{p.title ? 'Titre' : `Paragraphe ${k}`}</span>
            <Paragraph p={p} label={p.title ? `Titre de la diapositive ${n}` : `Diapositive ${n}, paragraphe ${k}`} draft={draft} editing={editing} onChange={onChange} />
          </div>
        );
      })}
      <Tables slide={{ ...s, number: n }} draft={draft} editing={editing} onChange={onChange} />
      {s.notes.length > 0 && (
        <div className="native-slide-notes" data-native-notes={n}>
          <span className="small muted">Notes de l’orateur</span>
          {s.notes.map((p, i) => (
            <div key={p.paragraph} className="native-slide-paragraph">
              <Paragraph p={p} label={`Notes de la diapositive ${n}, paragraphe ${i + 1}`} draft={draft} editing={editing} onChange={onChange} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** Boutons d'ordre d'une diapositive (rang `at` de la liste finale, affichée sous le numéro `at + 1`). */
function OrderButtons({ s, at, order, onOrder }: { s: EditableSlide; at: number; order: readonly string[]; onOrder: (order: string[]) => void }) {
  const n = at + 1;
  const lock = s.copyLock === undefined ? 'motif inconnu (version lue sans ce renseignement)' : s.copyLock;
  return (
    <span className="native-slide-order" style={{ display: 'inline-flex', gap: 4, marginLeft: 'auto' }}>
      <Button size="sm" variant="ghost" disabled={at === 0} onClick={() => onOrder(moveSlide(order, at, -1))} aria-label={`Monter la diapositive ${n}`}>
        Monter
      </Button>
      <Button size="sm" variant="ghost" disabled={at === order.length - 1} onClick={() => onOrder(moveSlide(order, at, 1))} aria-label={`Descendre la diapositive ${n}`}>
        Descendre
      </Button>
      <Button size="sm" variant="ghost" disabled={lock !== null} title={lock !== null ? `Ne se duplique pas dans Project OS : ${lock}` : undefined} onClick={() => onOrder(duplicateSlide(order, at))} aria-label={`Dupliquer la diapositive ${n}`}>
        Dupliquer
      </Button>
      <Button size="sm" variant="ghost" disabled={order.length <= 1} title={order.length <= 1 ? 'Une présentation garde au moins une diapositive.' : undefined} onClick={() => onOrder(removeSlide(order, at))} aria-label={`Retirer la diapositive ${n}`}>
        Retirer
      </Button>
    </span>
  );
}

export function SlideTextEditor({ slides, draft, editing, onChange, order, onOrder }: Props) {
  const byPart = new Map(slides.map((s) => [s.part, s]));
  const ordering = editing && !!onOrder;
  const list = ordering && order ? order : initialSlideOrder(slides);
  const seen = new Map<string, number>();
  const removed = ordering ? slides.filter((s) => !list.includes(s.part)) : [];
  return (
    <div className="native-slides" data-testid="native-slides">
      {list.map((part, at) => {
        const s = byPart.get(part)!;
        const copy = seen.get(part) ?? 0;
        seen.set(part, copy + 1);
        const n = at + 1;
        return (
          <section key={`${part}#${copy}`} className="native-slide" data-native-slide={n} data-native-copy={copy > 0 ? s.number : undefined} aria-label={`Diapositive ${n}`}>
            <h4>
              Diapositive {n}
              {copy > 0 ? <span className="muted small">— copie de la diapositive {s.number} de la version lue</span> : n !== s.number && <span className="muted small">(diapositive {s.number} de la version lue)</span>}{' '}
              {s.hidden && <Badge tone="warning" title="Diapositive masquée : elle n’est pas montrée en séance ; son texte se modifie comme les autres.">masquée</Badge>}
              {ordering && s.copyLock !== null && s.copyLock !== undefined && (
                <Badge tone="neutral" title={`Ne se duplique pas dans Project OS : ${s.copyLock}`}>
                  verrouillée pour la duplication : {s.copyLock}
                </Badge>
              )}
              {ordering && <OrderButtons s={s} at={at} order={list} onOrder={onOrder!} />}
            </h4>
            {copy > 0 ? (
              <p className="muted small" data-native-copy-note="">
                Copie de la diapositive {s.number} (texte et notes compris) : son texte se modifie après l’enregistrement.
              </p>
            ) : (
              <SlideBody s={s} n={n} draft={draft} editing={editing} onChange={onChange} />
            )}
          </section>
        );
      })}
      {removed.length > 0 && (
        <div className="native-slide-notes" data-native-removed="">
          <span className="small muted">Diapositives retirées à l’enregistrement (la version lue reste intacte)</span>
          <ul>
            {removed.map((s) => (
              <li key={s.part}>
                Diapositive {s.number} de la version lue{s.paragraphs[0]?.text ? ` — « ${s.paragraphs[0].text.slice(0, 80)} »` : ''}{' '}
                <Button size="sm" variant="ghost" onClick={() => onOrder!([...list, s.part])} aria-label={`Remettre la diapositive ${s.number} de la version lue`}>
                  Remettre (à la fin)
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
