/**
 * D-288, tranche Doc-G (T-PPTX, L2bis-C1) — texte d'une présentation PowerPoint reçue, lu par `documents.readNative` : titre et
 * paragraphes de chaque diapositive (masquées comprises et signalées), cellules des tableaux, notes de l'orateur. Un paragraphe
 * verrouillé est montré avec son motif et jamais envoyé. Seuls les paragraphes modifiés sont envoyés à
 * `documents.saveNativeVersion` (`slideEdits`) ; l'enchaînement d'enregistrement, de refus et de reprise reste celui de
 * `NativeEditor`.
 */
import type { NativeSlide, NativeSlideParagraph } from '../../../core/contracts/api/documents';
import { Badge } from '../../components/ui';
import './native-office.css';

/** Brouillon : texte saisi par paragraphe (`partie#rang`). */
export type SlideDraft = Readonly<Record<string, string>>;

export const slideKey = (p: Pick<NativeSlideParagraph, 'part' | 'paragraph'>) => `${p.part}#${p.paragraph}`;

/** Paragraphes modifiés du brouillon (texte différent du texte lu), dans l'ordre de la présentation ; jamais un verrouillé. */
export function slideEdits(slides: readonly NativeSlide[], draft: SlideDraft): { part: string; paragraph: number; text: string }[] {
  return slides
    .flatMap((s) => [...s.paragraphs, ...s.notes])
    .filter((p) => p.locked === null && draft[slideKey(p)] !== undefined && draft[slideKey(p)] !== p.text)
    .map((p) => ({ part: p.part, paragraph: p.paragraph, text: draft[slideKey(p)]! }));
}

interface Props {
  slides: readonly NativeSlide[];
  draft: SlideDraft;
  /** Faux : lecture seule (aucun champ de saisie). */
  editing: boolean;
  onChange: (key: string, text: string) => void;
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
    <input aria-label={label} value={value} onChange={(e) => onChange(slideKey(p), e.target.value)} style={p.title ? { fontWeight: 600 } : undefined} />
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

export function SlideTextEditor({ slides, draft, editing, onChange }: Props) {
  return (
    <div className="native-slides" data-testid="native-slides">
      {slides.map((s) => {
        const free = s.paragraphs.filter((p) => p.cell === null);
        return (
          <section key={s.part} className="native-slide" data-native-slide={s.number} aria-label={`Diapositive ${s.number}`}>
            <h4>
              Diapositive {s.number} {s.hidden && <Badge tone="warning" title="Diapositive masquée : elle n’est pas montrée en séance ; son texte se modifie comme les autres.">masquée</Badge>}
            </h4>
            {free.length === 0 && s.paragraphs.length === 0 && <p className="muted small">Aucun texte sur cette diapositive (le texte hérité du masque ne se modifie pas ici).</p>}
            {free.map((p) => {
              // Paragraphes numérotés hors titre (1, 2… dans l'ordre de la diapositive).
              const n = free.filter((q) => !q.title && q.paragraph <= p.paragraph).length;
              return (
                <div key={p.paragraph} className="native-slide-paragraph">
                  <span className="small muted">{p.title ? 'Titre' : `Paragraphe ${n}`}</span>
                  <Paragraph p={p} label={p.title ? `Titre de la diapositive ${s.number}` : `Diapositive ${s.number}, paragraphe ${n}`} draft={draft} editing={editing} onChange={onChange} />
                </div>
              );
            })}
            <Tables slide={s} draft={draft} editing={editing} onChange={onChange} />
            {s.notes.length > 0 && (
              <div className="native-slide-notes" data-native-notes={s.number}>
                <span className="small muted">Notes de l’orateur</span>
                {s.notes.map((p, i) => (
                  <div key={p.paragraph} className="native-slide-paragraph">
                    <Paragraph p={p} label={`Notes de la diapositive ${s.number}, paragraphe ${i + 1}`} draft={draft} editing={editing} onChange={onChange} />
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
