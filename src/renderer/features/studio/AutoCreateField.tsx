/**
 * « Création dans le projet » d'un document ou d'une réunion attendus (D-767, D-768) : à la main, ou d'office. Au choix pour chacun ; la méthode n'a
 * pas de réglage d'ensemble. Une réunion créée d'office a une date proposée, que la personne vérifie ensuite dans le projet.
 */
import { useState } from 'react';
import { AUTO_AFTER_MAX, AUTO_MOMENTS, type AutoMoment } from '../../../core/contracts/method-v2';
import { AUTO_MEETING_DAYS, autoMomentLabel, type AutoElement } from '../../../core/domain/auto-create';

export interface AutoCreateValue {
  when: AutoMoment;
  after?: number | undefined;
}

export function AutoCreateField({ kind, element, onChange }: { kind: AutoElement['kind']; element: { label: string; phase: string | null; obligation: 'required' | 'optional'; autoCreate?: AutoCreateValue | undefined }; onChange: (value: AutoCreateValue | null) => void }) {
  const auto = element.autoCreate;
  const of = kind === 'meeting' ? 'de la réunion' : 'du document';
  // Saisie en cours : un nombre effacé puis retapé ne remet pas la valeur d'avant sous le curseur.
  const [typed, setTyped] = useState<string | null>(null);
  // Obligatoire depuis le début : « quand il devient obligatoire » dirait la même chose que « au début ».
  const moments = AUTO_MOMENTS.filter((w) => w === 'start' || element.obligation === 'optional' || auto?.when === w);
  const pick = (value: string) => {
    if (value === '') return onChange(null);
    const when = value as AutoMoment;
    onChange(kind === 'meeting' ? { when, after: auto?.after ?? AUTO_MEETING_DAYS } : { when });
  };
  const setAfter = (text: string) => {
    setTyped(text);
    const after = Number(text);
    if (auto && /^\d+$/.test(text) && after <= AUTO_AFTER_MAX) onChange({ when: auto.when, after });
  };
  return (
    <>
      <label className="studio-inline-label">
        Création dans le projet{' '}
        <select aria-label={`Création ${of} « ${element.label} » dans le projet`} value={auto?.when ?? ''} onChange={(e) => pick(e.target.value)}>
          <option value="">{autoMomentLabel(null, kind, element.phase)}</option>
          {moments.map((w) => (
            <option key={w} value={w}>
              {autoMomentLabel(w, kind, element.phase)}
            </option>
          ))}
        </select>
      </label>
      {kind === 'meeting' && auto && (
        <label className="studio-inline-label">
          Date proposée (jours de travail){' '}
          <input
            type="number"
            min={0}
            max={AUTO_AFTER_MAX}
            aria-label={`Date proposée de la réunion « ${element.label} », en jours de travail après la création`}
            value={typed ?? String(auto.after ?? AUTO_MEETING_DAYS)}
            onChange={(e) => setAfter(e.target.value)}
            onBlur={() => setTyped(null)}
          />
        </label>
      )}
    </>
  );
}
