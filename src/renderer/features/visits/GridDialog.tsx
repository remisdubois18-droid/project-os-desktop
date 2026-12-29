/**
 * « Points à contrôler… » d'une visite (D-1077) : chaque point est conforme, non conforme ou sans objet. La grille s'enregistre dans les constats
 * de la visite ; les réserves des points non conformes se créent avec elle, ou rien ne s'enregistre. Rien n'est jugé à la place de la personne.
 */
import { useId, useState } from 'react';
import type { FieldValues, Item } from '../../../core/contracts/entities';
import { countPoints, GRID_POINT_CHARS, GRID_POINTS_MAX, pastedPoints, POINT_STATES, POINT_WORDS, pointsProblem, pointsWithoutReserve, readGrid, writeGrid, type GridPoint, type VisitLine } from '../../../core/visits';
import { withBatch } from '../../api/client';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

export interface GridModel {
  /** « VI-2 Visite du chantier ». */
  label: string;
  points: readonly GridPoint[];
}

export function GridDialog({ visit, item, notesField, models, reserve, onClose }: { visit: VisitLine; /** Visite lue à l'ouverture : un changement fait entre-temps n'est pas écrasé. */ item: Item; notesField: string; /** Grilles des autres visites, à reprendre. */ models: readonly GridModel[]; /** Type et champs d'une réserve vue à cette visite ; `null` : aucune ne peut être créée ici. */ reserve: { typeKey: string; fields: FieldValues; titles: readonly string[] } | null; onClose: (saved: boolean) => void }) {
  const id = useId();
  const notes = typeof item.fields[notesField] === 'string' ? (item.fields[notesField] as string) : '';
  const [first] = useState(() => readGrid(notes).points);
  const [points, setPoints] = useState<GridPoint[]>(first);
  const [adding, setAdding] = useState('');
  const [withReserves, setWithReserves] = useState(true);
  const { run, error, busy } = useRunner({ once: true });
  const full = points.length >= GRID_POINTS_MAX;
  const missing = reserve ? pointsWithoutReserve(points, reserve.titles) : [];
  const incoming = pastedPoints(adding, points);
  const problem = pointsProblem(incoming, points);
  const add = (text: string) => setPoints((now) => [...now, ...pastedPoints(text, now)]);
  const set = (n: number, patch: Partial<GridPoint>) => setPoints((now) => now.map((p, i) => (i === n ? { ...p, ...patch } : p)));
  const save = async () => {
    // Ce qui est écrit dans le champ d'ajout et pas encore ajouté compte aussi.
    const all = [...points, ...incoming];
    const create = reserve && withReserves ? pointsWithoutReserve(all, reserve.titles) : [];
    const saved = await run(
      () =>
        withBatch(async (call) => {
          await call('items.update', { id: item.id, rev: item.rev, fields: { [notesField]: writeGrid(notes, all) } });
          for (const p of create) await call('items.create', { projectId: item.projectId, typeKey: reserve!.typeKey, title: p.text.slice(0, GRID_POINT_CHARS), fields: reserve!.fields });
          return true;
        }),
      `Points de ${visit.ref} enregistrés${create.length > 0 ? `, ${plural(create.length, 'réserve créée', 'réserves créées')}` : ''}.`,
    );
    if (saved) onClose(true);
  };
  return (
    <Modal
      wide
      unsaved={points !== first || adding.trim() !== ''}
      title={`Points à contrôler pour ${visit.ref}`}
      onClose={() => onClose(false)}
      footer={
        <>
          <Button onClick={() => onClose(false)}>Annuler</Button>
          <Button variant="primary" disabled={busy || problem !== null || (points === first && !adding.trim())} onClick={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} title="Rien n’est enregistré." />
      {points.length === 0 && models.length > 0 && (
        <FormField label="Reprendre les points d’une autre visite" htmlFor={`${id}-model`} hint="Les points reviennent, à contrôler de nouveau.">
          <select id={`${id}-model`} value="" onChange={(e) => add(models[Number(e.target.value)]!.points.map((p) => p.text).join('\n'))}>
            <option value="" disabled>
              Choisir une visite
            </option>
            {models.map((m, n) => (
              <option key={m.label} value={n}>
                {m.label} ({plural(m.points.length, 'point', 'points')})
              </option>
            ))}
          </select>
        </FormField>
      )}
      {points.length > 0 && (
        <ol className="visits-grid" data-grid>
          {points.map((p, n) => (
            <li key={`${n}-${p.text}`} data-point-state={p.state}>
              <fieldset>
                <legend>{p.text}</legend>
                <div className="visits-grid-states">
                  {POINT_STATES.map((s) => (
                    <label key={s}>
                      <input type="radio" name={`${id}-${n}`} checked={p.state === s} disabled={busy} onChange={() => set(n, { state: s })} /> {POINT_WORDS[s]}
                    </label>
                  ))}
                  <Button size="sm" variant="ghost" disabled={busy} aria-label={`Retirer le point : ${p.text}`} onClick={() => setPoints((now) => now.filter((_, i) => i !== n))}>
                    Retirer
                  </Button>
                </div>
              </fieldset>
            </li>
          ))}
        </ol>
      )}
      <form
        className="visits-grid-add"
        onSubmit={(e) => {
          e.preventDefault();
          add(adding);
          setAdding('');
        }}
      >
        <FormField label="Ajouter des points" htmlFor={`${id}-add`} hint="Un par ligne. Une liste peut se coller ici." error={problem ?? undefined}>
          <textarea id={`${id}-add`} data-autofocus={points.length === 0 ? '' : undefined} rows={points.length === 0 ? 5 : 2} disabled={busy || full} value={adding} onChange={(e) => setAdding(e.target.value)} />
        </FormField>
        <Button type="submit" size="sm" disabled={busy || full || problem !== null || !adding.trim()}>
          Ajouter
        </Button>
        {full && <p className="small muted">Une grille tient {GRID_POINTS_MAX} points au plus.</p>}
      </form>
      {points.length > 0 && (
        <p className="small" role="status">
          {plural(countPoints(points, 'ko'), 'point non conforme', 'points non conformes', 'Aucun point non conforme')}, {plural(countPoints(points, 'todo'), 'à contrôler', 'à contrôler', 'plus rien à contrôler')}.
        </p>
      )}
      {missing.length > 0 && (
        <label className="checkbox">
          <input type="checkbox" checked={withReserves} disabled={busy} onChange={(e) => setWithReserves(e.target.checked)} /> Noter aussi {missing.length === 1 ? 'une réserve pour le point non conforme' : `une réserve pour chacun des ${missing.length} points non conformes`}
        </label>
      )}
    </Modal>
  );
}
