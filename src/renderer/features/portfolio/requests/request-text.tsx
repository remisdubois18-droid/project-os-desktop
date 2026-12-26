/** Mots et pastilles d'une demande, communs à la liste, au tableau et à la fiche. */
import type { PortfolioRequest, RequestStatus } from '../../../../core/contracts/api/portfolio-demand';
import { REQUEST_STATUS_LABELS } from '../../../../core/contracts/api/portfolio-demand';
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { formatMoney } from '../../../../core/finance/format';
import { answerLateDays, waitingDays } from '../../../../core/portfolio/request-follow';
import { plural } from '../../../components/text';
import { lateText } from '../../../../core/domain/late-days';
import { useLateCount } from '../../../components/late-days';

export const scoreLabel = (r: Pick<PortfolioRequest, 'score' | 'rated' | 'total'>): string =>
  r.total === 0 ? 'Sans critère' : r.score === null ? `Incomplet (${r.rated}/${r.total})` : `${Math.round(r.score)} %`;

/** « 12 500,00 € », ou `null` sans coût saisi. */
export const costLabel = (r: Pick<PortfolioRequest, 'cost' | 'currency'>): string | null => (r.cost === null ? null : `${formatMoney(r.cost)} ${r.currency}`);

export function StatusTag({ status }: { status: RequestStatus }) {
  return <span className={`demand-status demand-status-${status}`}>{REQUEST_STATUS_LABELS[status]}</span>;
}

/** Réponse promise : en jaune et en jours si elle est passée ; sinon la date ; à défaut, depuis quand la demande attend. */
export function AnswerTag({ request: r, today }: { request: PortfolioRequest; today: string }) {
  const count = useLateCount();
  const late = answerLateDays(r, today);
  if (late > 0)
    return (
      <span className="badge badge-late" data-reponse="retard" title={`Réponse promise pour le ${formatDateFr(r.answerBy)}`}>
        {lateText(count(r.answerBy!, today, r.owner))}
      </span>
    );
  const waiting = waitingDays(r, toIsoDate(new Date(r.createdAt)), today);
  if (waiting === null) return <span className="muted">—</span>;
  if (r.answerBy) return <span data-reponse="date">{formatDateFr(r.answerBy)}</span>;
  return (
    <span className="muted" data-reponse="attente">
      {waiting === 0 ? 'Reçue aujourd’hui' : `Attend depuis ${plural(waiting, 'jour', 'jours')}`}
    </span>
  );
}
