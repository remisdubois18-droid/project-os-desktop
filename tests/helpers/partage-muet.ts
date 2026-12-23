/**
 * Serveur muet, sans réseau : les gestes qui visent `racine` ne reçoivent plus de réponse, et le programme qui les portait ne finit qu'au
 * retour du serveur (`retour`). `delaiMs` : serveur lent. À poser par `sharedFolders.useProgram(partage.launch)` ; `testEnv().cleanup()`
 * arrête les programmes, et `retire()` (ou `sharedFolders.useProgram(launchHere)`) remet l'ordinaire.
 */
import { inspect } from 'node:util';
import type { GestureName } from '../../src/backend/shared/gestures';
import { sharedFolders } from '../../src/backend/shared/folders';
import { locationOf } from '../../src/backend/shared/location';
import { launchHere, type Launch } from '../../src/backend/shared/runner';

/** Seul point par lequel un geste part, contrôles compris : c'est là que son attente est fixée. */
type Envoi = { send: (at: unknown, name: GestureName, args: unknown, limit: number, signal?: AbortSignal, onMoved?: (bytes: number) => void) => unknown };
const envoi = sharedFolders as unknown as Envoi;
const envoiOrdinaire = envoi.send;

export class PartageMuet {
  muet = false;
  delaiMs = 0;
  /** Le serveur se tait à ce geste. */
  muetA: GestureName | null = null;
  /** Ce seul geste reste sans réponse ; les autres en reçoivent une. */
  muetSi: ((geste: string) => boolean) | null = null;
  /** Ce geste-là va quand même au bout : le serveur l'a fait, seule sa réponse manque. */
  faitQuandMeme = false;
  /** Ce geste ne part qu'une fois `quand` tenue : l'essai fait autre chose pendant ce temps. */
  retenu: { geste: GestureName; quand: Promise<void> } | null = null;
  /** Le serveur répond, mais refuse ce geste (fichier tenu par un logiciel). */
  refus: ((geste: string) => boolean) | null = null;
  codeRefus = 'EBUSY';
  /** Gestes demandés sur ce partage, dans l'ordre. */
  readonly gestes: string[] = [];
  lances = 0;
  private readonly fins: (() => void)[] = [];

  constructor(private readonly racine: string) {}

  private vise(args: unknown): boolean {
    // `inspect` double les barres obliques inverses d'un chemin de Windows : la racine est cherchée sous la même forme.
    return inspect(args, { depth: 6, maxStringLength: null }).includes(this.racine.replaceAll('\\', '\\\\'));
  }

  /**
   * Attente courte (`ms`) pour le seul geste qui restera sans réponse. Les autres gardent l'attente ordinaire : sur une machine chargée, un
   * geste qui répond en retard n'est pas pris pour un silence.
   */
  attenteCourte(ms: number): void {
    envoi.send = (at, name, args, limit, signal, onMoved) => {
      const muet = (this.muet || name === this.muetA) && this.vise(args);
      return envoiOrdinaire.call(sharedFolders, at, name, args, muet ? Math.min(limit, ms) : limit, signal, onMoved);
    };
  }

  /** Fin de l'essai : le serveur revient, les gestes repassent par l'ordinaire. */
  retire(): void {
    this.retour();
    envoi.send = envoiOrdinaire;
    sharedFolders.useProgram(launchHere);
  }

  readonly launch: Launch = (events) => {
    this.lances += 1;
    let bloque = false;
    const vrai = launchHere({
      message: (m) => (bloque ? undefined : events.message(m)),
      ended: (e) => (bloque && this.muet ? void this.fins.push(() => events.ended(e)) : events.ended(e)),
    });
    return {
      send: (m) => {
        const ici = 'do' in m && this.vise(m.args);
        if (ici) this.gestes.push(m.do);
        if (ici && m.do === this.muetA) this.muet = true;
        if (ici && 'do' in m && this.muetSi?.(m.do)) return;
        if (ici && this.muet) {
          bloque = true;
          if (this.faitQuandMeme) vrai.send(m);
        }
        else if (ici && 'do' in m && this.refus?.(m.do)) events.message({ id: m.id, error: { message: 'tenu', code: this.codeRefus } });
        else if (ici && 'do' in m && this.retenu?.geste === m.do) void this.retenu.quand.then(() => vrai.send(m));
        else if (ici && this.delaiMs > 0) setTimeout(() => vrai.send(m), this.delaiMs);
        else vrai.send(m);
      },
      stop: () => vrai.stop(),
    };
  };

  /** Le serveur revient : les programmes bloqués finissent. */
  retour(): void {
    this.muet = false;
    for (const fin of this.fins.splice(0)) fin();
  }

  /** Le même, une fois le dernier ordre de ces programmes fini : le produit n'y remet rien en ordre avant, et l'essai n'y regarde pas. */
  async revenu(): Promise<void> {
    this.retour();
    while (!sharedFolders.settled(locationOf(this.racine))) await new Promise((fait) => setTimeout(fait, 5));
  }
}
