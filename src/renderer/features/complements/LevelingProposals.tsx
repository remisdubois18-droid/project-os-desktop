/**
 * Propositions d'un lissage (BAO-26, étape 4 et sa relance 1, D-274) : tableaux « Dans les marges » puis « Repoussent la fin du projet », surcharges
 * qui restent, bouton « Appliquer les propositions cochées ». Rendu seul, sans lecture ni écriture.
 *
 * Un choix de cases qui ne tiendrait plus une dépendance le dit avant l'enregistrement, et propose de cocher ce qui manque (D-1237).
 *
 * Sans `can` (copie ou projet clos), **rien** n'est rendu — ni ligne, ni case, ni bouton.
 */
import { unheldText } from '../../../core/domain/link-holds';
import { LEVEL_MAX, type LevelingResult, type LevelProposal, type UnheldChoice } from '../../../core/leveling/leveling';
import { EXCLUSION_WORDS, LEVEL_STARTED_NOTE, MARGIN_WORDS, levelBounded } from '../../../core/leveling/messages';
import { Button } from '../../components/ui';
import * as M from './leveling-messages';

function ProposalRows({ list, checked, toggle, disabled }: { list: readonly LevelProposal[]; checked: ReadonlySet<string>; toggle: (id: string) => void; disabled: boolean }) {
  return (
    <div className="table-wrap">
      <table aria-label="Dates proposées" className="table complements-leveling-table">
        <thead>
          <tr>
            <th scope="col">{M.COL_APPLY}</th>
            <th scope="col">{M.COL_ITEM}</th>
            <th scope="col">{M.COL_BEFORE}</th>
            <th scope="col">{M.COL_AFTER}</th>
            <th scope="col">{M.COL_REASON}</th>
            <th scope="col">{M.COL_MARGIN}</th>
          </tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id} data-leveling-item={p.ref} data-margin={p.margin}>
              <td>
                <input type="checkbox" checked={checked.has(p.id)} onChange={() => toggle(p.id)} disabled={disabled} aria-label={M.checkLabel(p.ref)} />
              </td>
              <th scope="row">
                <span className="ref">{p.ref}</span> {p.title}
                {p.started && <span className="muted small complements-leveling-note" data-leveling="commencee">{LEVEL_STARTED_NOTE}</span>}
                {p.followers.length > 0 && <span className="muted small complements-leveling-followers">{M.followersText(p.followers)}</span>}
              </th>
              <td>{M.span(p.before)}</td>
              <td>
                {M.span(p.after)} <span className="muted small">(+ {M.workdays(p.days)})</span>
              </td>
              <td>{p.reason}</td>
              <td>{MARGIN_WORDS[p.margin]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface LevelingProposalsProps {
  can: boolean;
  result: Extract<LevelingResult, { status: 'ok' }>;
  checked: ReadonlySet<string>;
  toggle: (id: string) => void;
  /** Dépendances que les cases cochées, seules, ne tiendraient plus. */
  unheld: readonly UnheldChoice[];
  refOf: (id: string) => string;
  onAdd: (ids: readonly string[]) => void;
  busy: boolean;
  onApply: () => void;
}

export function LevelingProposals({ can, result, checked, toggle, unheld, refOf, onAdd, busy, onApply }: LevelingProposalsProps) {
  if (!can) return null;
  const inMargins = result.proposals.filter((p) => p.margin !== 'end');
  const pushesEnd = result.proposals.filter((p) => p.margin === 'end');
  const missing = [...new Set(unheld.flatMap((u) => u.add))];
  return (
    <>
      {result.bounded && <p role="note">{levelBounded(LEVEL_MAX)}</p>}
      {inMargins.length > 0 && (
        <>
          <h3>{M.IN_MARGINS_TITLE}</h3>
          <ProposalRows list={inMargins} checked={checked} toggle={toggle} disabled={busy} />
        </>
      )}
      {pushesEnd.length > 0 && (
        <>
          <h3>{M.END_TITLE}</h3>
          <ProposalRows list={pushesEnd} checked={checked} toggle={toggle} disabled={busy} />
        </>
      )}
      {result.remaining.length > 0 && (
        <div data-leveling="restantes">
          <h3>{M.REMAINING_TITLE}</h3>
          <ul className="finance-alerts">
            {result.remaining.map((o) => (
              <li key={`${o.resource}:${o.period}`} className="finance-alert-danger">
                {o.text}
                {o.kept.length > 0 && <> — {o.kept.map((k) => `${k.ref} : ${EXCLUSION_WORDS[k.reason]}`).join(' ; ')}</>}.
              </li>
            ))}
          </ul>
        </div>
      )}
      <div role="status" data-leveling="choix">
        {unheld.length > 0 && (
          <p className="field-error">
            {M.UNHELD_LEAD(unheld.length)} {unheldText(unheld, refOf)}{' '}
            {missing.length > 0 && (
              <Button size="sm" onClick={() => onAdd(missing)} disabled={busy}>
                {M.addMissing(missing.map(refOf))}
              </Button>
            )}
          </p>
        )}
      </div>
      {result.proposals.length > 0 && (
        <Button onClick={onApply} disabled={busy || checked.size === 0}>
          {busy ? M.WORKING : M.APPLY}
        </Button>
      )}
    </>
  );
}
