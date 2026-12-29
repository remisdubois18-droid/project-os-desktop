/** Ce qui est compris d'une phrase d'ajout (D-563) : un morceau mal compris se retire d'un clic. Commun à « Ma journée » et à la petite fenêtre (D-747). */
import { minutesText, type QuickAdd, type QuickPart } from '../../../core/domain/quick-add';
import { repeatText } from '../../../core/domain/quick-repeat';
import { dayInWords } from '../../components/dates';
import { Sign } from '../../components/icons';
import { NEEDS_PROJECT, needsProject, partOf } from './phrase';

const WORDS: Record<QuickPart['kind'], string> = { date: 'Échéance', project: 'Projet', person: 'Responsable', priority: 'Priorité', minutes: 'Durée', repeat: 'Répétition' };
const valueOf = (p: QuickPart, today: string): string => (p.kind === 'date' ? dayInWords(p.date) : p.kind === 'minutes' ? minutesText(p.minutes) : p.kind === 'priority' ? 'haute' : p.kind === 'repeat' ? `${repeatText(p.rule)}, ${p.first === today ? 'dès aujourd’hui' : `à partir du ${dayInWords(p.first)}`}` : p.name);

export function QuickAddRead({ id, text, read, today, onRefuse }: { id: string; text: string; read: QuickAdd; today: string; onRefuse: (words: string) => void }) {
  return (
    <div id={id} className="quick-add-read" aria-live="polite">
      {text.trim() !== '' && (
        <>
          {read.parts.map((p) => (
            <button key={p.kind} type="button" className="quick-add-part" data-part={p.kind} aria-label={`${WORDS[p.kind]} : ${valueOf(p, today)}. Ne pas comprendre « ${text.slice(p.start, p.end).trim()} » ainsi`} title="Laisser ces mots dans le titre" onClick={() => onRefuse(text.slice(p.start, p.end))}>
              {WORDS[p.kind]} : <strong>{valueOf(p, today)}</strong> <Sign kind="no" />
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
