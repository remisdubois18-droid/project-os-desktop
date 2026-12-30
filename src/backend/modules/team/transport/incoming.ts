/** Lots reçus d'autres ordinateurs : gardés par petites parts, et comptés pour l'écran (D-534). Sert à la boucle d'échange comme au journal. */
import type { TeamHead } from '../../../../core/contracts/team';
import type { InBase, TeamLedger } from './ledger';

/** Lots gardés d'un coup, environ un quart de seconde de travail : les gestes de la personne passent entre deux, et un arrêt ne perd que la dernière part. */
const PART_LOTS = 50;
/** En dessous, la réception est finie avant d'être lue à l'écran. */
const TOLD_LOTS = 400;
/** Une fiche n'est pas signée : un numéro démesuré ne compte pas. */
const MOST_LOTS = 1_000_000;

export interface IncomingView {
  done: number;
  total: number;
}

export async function receiveInParts(ledger: Pick<TeamLedger, 'receive'>, local: InBase, at: Pick<TeamHead, 'scope' | 'deviceId'>, from: number, envelopes: readonly Uint8Array[], told?: Incoming): Promise<void> {
  for (let i = 0; i < envelopes.length; i += PART_LOTS) {
    const part = envelopes.slice(i, i + PART_LOTS);
    await local(() => ledger.receive(at.scope, at.deviceId, from + i, part));
    told?.add(part.length);
  }
}

/** Avancement d'une réception. `isKnown` : ordinateur de l'équipe ; n'importe qui peut poser une fiche. */
export class Incoming {
  private done = 0;
  private total = 0;

  constructor(
    private readonly isKnown: (deviceId: string) => boolean,
    private readonly tell: (view: IncomingView | undefined) => void,
  ) {}

  /** Ce qui reste à recevoir d'après ces fiches. */
  async count(ledger: Pick<TeamLedger, 'next'>, local: InBase, heads: readonly TeamHead[]): Promise<void> {
    const more = await local(() => heads.filter((h) => this.isKnown(h.deviceId)).map((h) => h.seq + 1 - (ledger.next(h) ?? h.seq + 1)));
    this.total = this.done + more.filter((n) => n > 0 && n <= MOST_LOTS).reduce((a, b) => a + b, 0);
  }
  add(lots: number): void {
    this.done += lots;
    if (this.total >= TOLD_LOTS) this.tell({ done: Math.min(this.done, this.total), total: this.total });
  }
  end(): void {
    this.done = this.total = 0;
    this.tell(undefined);
  }
}
