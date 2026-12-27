/**
 * Recherches de noms (DNS) de Chromium coupées (SAP-10, V-21 de l'audit du 21/12/2026). Une session sans réseau
 * (`noNetworkProxy`) n'arrête pas tout : le nom d'un serveur WebRTC ou d'un lien `dns-prefetch` était encore cherché, donc
 * envoyé au serveur de noms du réseau, et un nom peut porter des données. Ce réglage vaut pour toute l'application, fenêtres
 * des extensions, de l'impression et des PDF comprises : les noms ne sont demandés qu'à un serveur qui n'existe pas (port 9 de
 * la boucle locale), sans repli. La partie locale (connecteurs, assistant IA) cherche ses noms par Node : rien n'y change.
 *
 * Deux usages lisent le réseau par Chromium : la mise à jour, et le proxy réglé dans Windows (D-652, `proxy-finder.ts`), dont le
 * script se télécharge. `withNameLookups` rouvre la recherche le temps d'obtenir la réponse. Pendant ce court moment, une page
 * pourrait faire chercher un nom.
 */
import { app } from 'electron';

const CUT: Electron.ConfigureHostResolverOptions = { secureDnsMode: 'secure', secureDnsServers: ['https://127.0.0.1:9/dns-query'] };
/** Réglage d'origine d'Electron : le serveur de noms du poste. */
const OPEN: Electron.ConfigureHostResolverOptions = { secureDnsMode: 'automatic', secureDnsServers: [] };

let open = 0;
const apply = (): void => app.configureHostResolver(open > 0 ? OPEN : CUT);

/** À appeler une fois l'application prête, avant la première fenêtre. */
export const cutNameLookups = (): void => apply();

/** Recherche de noms rouverte pendant `work`, puis recoupée, même s'il échoue ; plusieurs lectures peuvent se chevaucher. */
export async function withNameLookups<T>(work: () => Promise<T>): Promise<T> {
  open++;
  apply();
  try {
    return await work();
  } finally {
    open--;
    apply();
  }
}
