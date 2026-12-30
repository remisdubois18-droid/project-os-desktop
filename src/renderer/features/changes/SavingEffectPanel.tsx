/**
 * Panneau « Effet de l’économie » (mandat D-288, tranche x-d2 : EXT-D2 ; décision D-290, Q10 « au choix de la personne »). Trois choix :
 * « Constater plus tard » (coché par défaut : aucun bouton n'écrit, rien n'est écrit), « Libérer » (baisse de l'enveloppe ; la ligne choisie
 * porte la trace, et son prévu ne baisse que si la case « Baisser aussi le prévu » est cochée, décochée par défaut), « Réaffecter » (d'une
 * ligne qui couvre l'économie vers une autre ligne existante). Un choix non offert est inactif, avec la phrase
 * de son cas prudent. L'aperçu dit chaque montant avant toute écriture ; seul « Confirmer l’effet » écrit (par la section). Rien n'est lu ici :
 * l'aperçu reçu a été préparé à l'ouverture (`savingPreviewOf`, éléments et fiche du projet déjà chargés).
 */
import { plannedShown } from '../../../core/changes/report-budget';
import { Button } from '../../components/ui';
import { envelopeAlreadySentence, lowerPlannedWhy, money, savingChoicesOf, savingPreviewSentences, savingSourcesOf, savingWriteOf, type SavingChoice, type SavingPreviewData } from './report-budget';

export const SAVING_CHOICE_LABELS: Record<SavingChoice, string> = { later: 'Constater plus tard', release: 'Libérer', reallocate: 'Réaffecter' };
const SAVING_CHOICE_HINTS: Record<SavingChoice, string> = {
  later: 'par défaut : aucun montant changé.',
  release: 'baisse l’enveloppe du projet ; la ligne choisie porte la trace, son prévu ne baisse que si vous cochez la case.',
  reallocate: 'baisse le prévu de la ligne qui porte l’économie et monte d’autant une autre ligne ; enveloppe inchangée.',
};

export function SavingEffectPanel({
  preview,
  choice,
  sourceId,
  targetId,
  lowerPlanned,
  busy,
  onChoice,
  onSource,
  onTarget,
  onLowerPlanned,
  onConfirm,
  onClose,
}: {
  preview: SavingPreviewData;
  choice: SavingChoice;
  sourceId: string;
  targetId: string;
  /** « Libérer » : baisser aussi le prévu de la ligne choisie (case décochée par défaut). */
  lowerPlanned: boolean;
  busy: boolean;
  onChoice: (c: SavingChoice) => void;
  onSource: (id: string) => void;
  onTarget: (id: string) => void;
  onLowerPlanned: (v: boolean) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = preview.change.ref;
  const id = `changes-economie-${preview.change.id}`;
  const offers = savingChoicesOf(preview);
  const blockedOf: Record<SavingChoice, string | null> = { later: null, release: offers.release, reallocate: offers.reallocate };
  const result = savingWriteOf('', preview, choice, sourceId, targetId, lowerPlanned);
  const line = (l: SavingPreviewData['lines'][number]) => `${l.ref} ${l.title} (prévu ${money(plannedShown(l.planned, l), preview.currency)})`;
  const sources = savingSourcesOf(preview, choice);
  const targets = preview.lines.filter((l) => l.id !== sourceId);
  const source = preview.lines.find((l) => l.id === sourceId);
  const lowerWhy = source ? lowerPlannedWhy(preview, source.id) : null;
  const already = choice === 'release' ? envelopeAlreadySentence(preview.already, -preview.amount, preview.currency) : null;
  return (
    <div className="changes-report-preview changes-saving-panel" role="region" aria-label={`Effet de l’économie de ${ref}`} data-changes="economie-panneau">
      <h3>
        Effet de l’économie de {ref} : {money(preview.amount, preview.currency)}
      </h3>
      <fieldset className="changes-saving-choices" disabled={busy}>
        <legend>Effet choisi</legend>
        {(['later', 'release', 'reallocate'] as const).map((c) => (
          <p key={c} data-economie-choix={c}>
            <label>
              <input type="radio" name={`${id}-choix`} value={c} checked={choice === c} disabled={blockedOf[c] !== null} onChange={() => onChoice(c)} />
              {` ${SAVING_CHOICE_LABELS[c]}`}
            </label>{' '}
            <span className="small muted">{SAVING_CHOICE_HINTS[c]}</span>
            {blockedOf[c] !== null && (
              <span className="small muted" data-economie-raison={c}>
                {' '}
                {blockedOf[c]}
              </span>
            )}
          </p>
        ))}
      </fieldset>
      {!!preview.otherBasis && (
        <p className="small muted" data-economie-tva>
          Lignes écrites dans l’autre base, HT ou TTC, donc pas proposées : {preview.otherBasis}. Changez leur montant depuis leur fiche.
        </p>
      )}
      {choice === 'later' ? (
        <p data-economie-rien>{result.ok ? '' : result.why}</p>
      ) : (
        <>
          <p>
            <label htmlFor={`${id}-source`}>Ligne qui porte l’économie</label>{' '}
            <select id={`${id}-source`} value={sourceId} disabled={busy} onChange={(e) => onSource(e.target.value)}>
              <option value="">— Choisir —</option>
              {sources.map((l) => (
                <option key={l.id} value={l.id}>
                  {line(l)}
                </option>
              ))}
            </select>
          </p>
          {choice === 'release' && source && (
            <p data-economie-prevu>
              <label>
                <input type="checkbox" checked={lowerPlanned && lowerWhy === null} disabled={busy || lowerWhy !== null} onChange={(e) => onLowerPlanned(e.target.checked)} />
                {` Baisser aussi le prévu de ${source.ref} de ${money(preview.amount, preview.currency)}`}
              </label>
              {lowerWhy !== null && (
                <span className="small muted" data-economie-raison="prevu">
                  {' '}
                  {lowerWhy}
                </span>
              )}
            </p>
          )}
          {choice === 'reallocate' && (
            <p>
              <label htmlFor={`${id}-cible`}>Ligne qui reçoit l’économie</label>{' '}
              <select id={`${id}-cible`} value={targetId} disabled={busy} onChange={(e) => onTarget(e.target.value)}>
                <option value="">— Choisir —</option>
                {targets.map((l) => (
                  <option key={l.id} value={l.id}>
                    {line(l)}
                  </option>
                ))}
              </select>
            </p>
          )}
          {result.ok ? (
            <ul data-economie-apercu>
              {savingPreviewSentences(result.write, preview.currency).map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ) : (
            <p className="small text-warning" data-economie-manque>
              {result.why}
            </p>
          )}
        </>
      )}
      {already && (
        <p className="text-warning" role="note" data-economie-deja>
          {already}
        </p>
      )}
      <div className="changes-report-actions">
        {choice !== 'later' && (
          <Button size="sm" disabled={busy || !result.ok} onClick={onConfirm}>
            Confirmer l’effet
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={onClose}>
          Fermer
        </Button>
      </div>
    </div>
  );
}
