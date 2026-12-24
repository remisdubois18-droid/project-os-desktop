import type { ServerRefusal } from '../core/contracts/team-server';

/** Refus dit à l'ordinateur qui demande, avec le statut HTTP de sa raison (`SERVER_REFUSALS`). */
export class Refusal extends Error {
  constructor(
    readonly reason: ServerRefusal,
    readonly last?: number,
  ) {
    super(reason);
    this.name = 'Refusal';
  }
}
