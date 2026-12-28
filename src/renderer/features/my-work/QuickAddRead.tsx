/** Ce qui est compris d'une phrase d'ajout (D-563) : un morceau mal compris se retire d'un clic. Commun à « Ma journée » et à la petite fenêtre (D-747). */
import { minutesText, type QuickAdd, type QuickPart } from '../../../core/domain/quick-add';
import { dayInWords } from '../../components/dates';
import { Sign } from '../../components/icons';
import { NEEDS_PROJECT, needsProject, partOf } from './phrase';

const WORDS: Record<QuickPart['kind'], string> = { date: 'Échéance', project: 'Projet', person: 'Responsable', priority: 'Priorité', minutes: 'Durée' };
const valueOf = (p: QuickPart): string => (p.kind === 'date' ? dayInWords(p.date) : p.kind === 'minutes' ? minutesText(p.minutes) : p.kind === 'priority' ? 'haute' : p.name);

export function QuickAddRead({ id, text, read, onRefuse }: { id: string; text: string; read: QuickAdd; onRefuse: (words: string) => void }) {
  return (
    <div id={id} className="quick-add-read" aria-live="polite">
      {text.trim() !== '' && (
        <>
          {read.parts.map((p) => (
            <button key={p.kind} type="button" className="quick-add-part" data-part={p.kind} aria-label={`${WORDS[p.kind]} : ${valueOf(p)}. Ne pas comprendre « ${text.slice(p.start, p.end).trim()} » ainsi`} title="Laisser ces mots dans le titre" onClick={() => onRefuse(text.slice(p.start, p.end))}>
              {WORDS[p.kind]} : <strong>{valueOf(p)}</strong> <Sign kind="no" />
            </button>
          ))}
          {!partOf(read, 'project') && (needsProject(read) ? <span className="small quick-add-unknown">{NEEDS_PROJECT}</span> : <span className="muted small">Tâche personnelle, visible de vous seul</span>)}
          {read.unknown.map((u) => (
            <span key={u} className="small quick-add-unknown">
              « {u} » ne désigne pas un seul {u.startsWith('#') ? 'projet' : 'nom'} : précisez.
            </span>
          ))}
        </>
      )}
    </div>
  );
}
