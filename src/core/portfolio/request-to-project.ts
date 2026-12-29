/**
 * Fiche du projet préremplie depuis une demande acceptée (audit du 2026-12-16, FUN-N16) — logique pure.
 *
 * À la conversion d'une demande en projet, ce que la demande a recueilli remplit les champs **de même nom** de la fiche de la méthode
 * choisie, s'ils existent avec un type compatible (texte pour les textes, date pour la date) : `besoin` (besoin exprimé et résultat
 * attendu), `contraintes`, `parties_prenantes` (demandeur, direction, sponsor pressenti), `contexte` (référence de la demande, urgence),
 * `moyens` (première estimation, coût et charge prévus) et `date_fin` (date souhaitée). Une méthode sans ces champs ne reçoit rien ; rien n'est inventé, tout
 * reste modifiable dans l'assistant avant la création. Le coût prévu va dans l'enveloppe du budget (`envelope`, D-867) si la méthode en suit une dans
 * la même monnaie ; sinon il reste écrit dans `moyens`.
 *
 * `withOrigin: false` (D-543) : la personne est dans une équipe et le projet pourra être partagé. La fiche ne dit alors ni la référence de la
 * demande ni qu'il en est issu, et ne reprend ni l'estimation, ni le coût, ni la charge, ni l'urgence : les demandes et leurs budgets restent entre
 * administrateurs. Ce que la demande a recueilli du besoin est gardé.
 */
import type { FieldValue } from '../contracts/entities';
import type { FieldDef } from '../contracts/method';
import { formatAmount, formatMoney } from '../finance/format';
import { REQUEST_URGENCY_LABELS, type PortfolioRequest } from '../contracts/api/portfolio-demand';

type RequestPart = Pick<PortfolioRequest, 'ref' | 'requester' | 'direction' | 'sponsor' | 'need' | 'expectedResult' | 'constraints' | 'desiredDate' | 'urgency' | 'estimate' | 'cost' | 'currency' | 'loadDays'>;

const TEXT_TYPES: readonly FieldDef['type'][] = ['text', 'longtext'];

const lines = (...parts: (string | false | null | undefined)[]): string => parts.filter((p): p is string => typeof p === 'string' && p.trim() !== '').join('\n');

/** Valeurs proposées pour la fiche, par clé de champ ; seulement les champs présents dans `projectFields` avec un type compatible. */
export function requestProjectFields(request: RequestPart, projectFields: readonly FieldDef[], { withOrigin = true, envelope = null }: { withOrigin?: boolean; envelope?: { field: string; currency: string } | null } = {}): Record<string, FieldValue> {
  const t = (s: string) => s.trim();
  const cost = withOrigin ? request.cost : null;
  const target = cost !== null && envelope?.currency === request.currency ? projectFields.find((f) => f.key === envelope.field && f.type === 'number' && !f.formula) : undefined;
  const proposals: Record<string, { value: string; types: readonly FieldDef['type'][] }> = {
    besoin: { value: lines(t(request.need), t(request.expectedResult) && `Résultat attendu : ${t(request.expectedResult)}`), types: TEXT_TYPES },
    contraintes: { value: t(request.constraints), types: TEXT_TYPES },
    parties_prenantes: {
      value: lines(
        t(request.requester) && `Demandeur : ${t(request.requester)}${t(request.direction) ? ` (${t(request.direction)})` : ''}`,
        !t(request.requester) && t(request.direction) && `Direction demandeuse : ${t(request.direction)}`,
        t(request.sponsor) && `Sponsor pressenti : ${t(request.sponsor)}`,
      ),
      types: TEXT_TYPES,
    },
    contexte: { value: lines(withOrigin && `Projet issu de la demande ${request.ref}.`, withOrigin && `Urgence indiquée : ${REQUEST_URGENCY_LABELS[request.urgency].toLowerCase()}.`), types: TEXT_TYPES },
    moyens: {
      value: lines(
        withOrigin && t(request.estimate) && `Première estimation (demande ${request.ref}) : ${t(request.estimate)}`,
        cost !== null && !target && `Coût prévu à la demande : ${formatMoney(cost)} ${request.currency}`,
        withOrigin && request.loadDays !== null && `Charge prévue à la demande : ${formatAmount(request.loadDays)} j`,
      ),
      types: TEXT_TYPES,
    },
    date_fin: { value: request.desiredDate ?? '', types: ['date'] },
  };
  const out: Record<string, FieldValue> = {};
  for (const f of projectFields) {
    const p = proposals[f.key];
    if (!p || !p.value || !p.types.includes(f.type) || f.formula) continue;
    out[f.key] = f.type === 'text' ? p.value.replace(/\n/g, ' ; ') : p.value;
  }
  if (target) out[target.key] = cost!;
  return out;
}
