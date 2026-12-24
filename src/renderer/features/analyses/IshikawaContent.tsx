/**
 * Contenu d'une Ishikawa (BAO-22, étape 2) : un effet, des familles de causes (six proposées d'office, modifiables) et des causes
 * dans chaque famille. Montrée en **tableau** (lisible au clavier et au lecteur d'écran, sans dépendance) ; un dessin en arêtes
 * de poisson est la question 1 au propriétaire.
 */
import { useId } from 'react';
import type { IshikawaData } from '../../../core/analyses/model';
import { Button } from '../../components/ui';
import { AnalysisViewToggle, useAnalysisView } from './AnalysisViewToggle';
import { IshikawaDrawing } from './IshikawaDrawing';

interface Props {
  data: IshikawaData;
  editable: boolean;
  onChange: (d: IshikawaData) => void;
}

export function IshikawaContent({ data, editable, onChange }: Props) {
  const effectId = useId();
  const setFamily = (i: number, f: IshikawaData['families'][number]) => onChange({ ...data, families: data.families.map((x, k) => (k === i ? f : x)) });
  const viewState = useAnalysisView();
  const drawing = viewState.view.ishikawa === 'drawing';
  const toggle = <AnalysisViewToggle kind="ishikawa" state={viewState} />;
  if (!editable) {
    return (
      <div className="analyses-ishikawa" data-analyses="ishikawa">
        {toggle}
        <p data-ishikawa="effet">
          <strong>Effet étudié : </strong>
          {data.effect === '' ? <span className="muted">non écrit</span> : data.effect}
        </p>
        {drawing ? <IshikawaDrawing data={data} /> : <div className="table-wrap">
          <table className="analyses-table" data-ishikawa="tableau">
            <caption>Ishikawa : causes par famille</caption>
            <thead>
              <tr>
                <th scope="col">Famille</th>
                <th scope="col">Causes</th>
              </tr>
            </thead>
            <tbody>
              {data.families.map((f, i) => (
                <tr key={i}>
                  <th scope="row">{f.label}</th>
                  <td>
                    {f.causes.length === 0 ? (
                      <span className="muted">Aucune cause écrite.</span>
                    ) : (
                      <ul className="analyses-lines-read">
                        {f.causes.map((c, k) => (
                          <li key={k}>{c}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
      </div>
    );
  }
  return (
    <div className="analyses-ishikawa" data-analyses="ishikawa">
      {toggle}
      {drawing && <IshikawaDrawing data={data} />}
      <div className="analyses-field">
        <label htmlFor={effectId}>Effet étudié</label>
        <input id={effectId} value={data.effect} maxLength={500} onChange={(e) => onChange({ ...data, effect: e.target.value })} />
      </div>
      {data.families.map((f, i) => (
        <fieldset key={i} className="analyses-family" data-ishikawa-family={i + 1}>
          <legend className="sr-only">Famille {i + 1}</legend>
          <div className="analyses-row">
            <input aria-label={`Nom de la famille ${i + 1}`} value={f.label} maxLength={500} onChange={(e) => setFamily(i, { ...f, label: e.target.value })} />
            <Button size="sm" aria-label={`Retirer la famille ${f.label || i + 1}`} onClick={() => onChange({ ...data, families: data.families.filter((_, k) => k !== i) })}>
              Retirer la famille
            </Button>
          </div>
          <ul className="analyses-lines">
            {f.causes.map((c, k) => (
              <li key={k} className="analyses-row">
                <input aria-label={`${f.label || `Famille ${i + 1}`}, cause ${k + 1}`} value={c} maxLength={500} onChange={(e) => setFamily(i, { ...f, causes: f.causes.map((x, j) => (j === k ? e.target.value : x)) })} />
                <Button size="sm" aria-label={`Retirer la cause ${k + 1} de ${f.label || `la famille ${i + 1}`}`} onClick={() => setFamily(i, { ...f, causes: f.causes.filter((_, j) => j !== k) })}>
                  Retirer
                </Button>
              </li>
            ))}
          </ul>
          <Button size="sm" aria-label={`Ajouter une cause à ${f.label || `la famille ${i + 1}`}`} onClick={() => setFamily(i, { ...f, causes: [...f.causes, ''] })}>
            Ajouter une cause
          </Button>
        </fieldset>
      ))}
      <Button size="sm" onClick={() => onChange({ ...data, families: [...data.families, { label: '', causes: [] }] })}>
        Ajouter une famille
      </Button>
      <p className="small muted">Les causes vides ne sont pas gardées à l’enregistrement.</p>
    </div>
  );
}
