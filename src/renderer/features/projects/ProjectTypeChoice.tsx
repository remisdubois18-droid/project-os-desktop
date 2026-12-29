/** Première question de « Nouveau projet » (D-990) : quel projet, puis comment le commencer quand il y a plusieurs façons. */
import type { OfferedType, ProjectStart } from '../../../core/project-types';
import { plural } from '../../../core/domain/text';

export const startId = (s: ProjectStart): string => (s.kind === 'template' ? `modele:${s.id}` : `methode:${s.key}`);

function startWords(s: ProjectStart): { title: string; note: string } {
  if (s.kind === 'template') return { title: `Modèle « ${s.title} »`, note: `${plural(s.items, 'élément déjà préparé', 'éléments déjà préparés')}, avec les durées, les enchaînements et les rôles.` };
  return { title: s.own ? `Projet vide, avec votre méthode « ${s.name} »` : 'Projet vide', note: s.own ? 'La méthode que vous avez adaptée au Studio.' : 'Les rubriques utiles à ce projet, à remplir au fur et à mesure.' };
}

export function ProjectTypeChoice({ types, chosen, start, disabled, onType, onStart }: {
  types: readonly OfferedType[];
  /** Type coché. */
  chosen: OfferedType | undefined;
  /** Façon de commencer cochée ; `null` : une méthode prise dans la liste des autres méthodes. */
  start: string | null;
  disabled: boolean;
  onType: (t: OfferedType) => void;
  onStart: (s: ProjectStart) => void;
}) {
  const starts = chosen?.starts ?? [];
  return (
    <>
      <fieldset className="method-choices project-types" data-testid="wizard-types">
        <legend>Quel est votre projet ?</legend>
        {types.map((t) => {
          const templates = t.starts.filter((s) => s.kind === 'template').length;
          // Une méthode prise dans la liste ne coche aucun type : chacun reste à portée d'un clic.
          const isChosen = start !== null && t.type.key === chosen?.type.key;
          return (
            <label key={t.type.key} className={isChosen ? 'method-choice selected' : 'method-choice'} data-project-type={t.type.key}>
              <input type="radio" name="project-type" value={t.type.key} checked={isChosen} disabled={disabled} onChange={() => onType(t)} />
              <span className="method-choice-body">
                <span className="method-choice-title">{t.type.label}</span>
                <span className="muted small">{t.type.hint}</span>
                {templates > 0 && <span className="small">{plural(templates, 'modèle prêt', 'modèles prêts')}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>
      {starts.length > 1 && (
        <fieldset className="method-choices project-starts" data-testid="wizard-starts">
          <legend>Comment le commencer ?</legend>
          {starts.map((s) => {
            const id = startId(s);
            const { title, note } = startWords(s);
            return (
              <label key={id} className={id === start ? 'method-choice selected' : 'method-choice'} data-project-start={s.kind}>
                <input type="radio" name="project-start" value={id} checked={id === start} disabled={disabled} onChange={() => onStart(s)} />
                <span className="method-choice-body">
                  <span className="method-choice-title">{title}</span>
                  <span className="muted small">{note}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
      )}
    </>
  );
}
