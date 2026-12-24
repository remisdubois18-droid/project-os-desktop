/**
 * Autorités de certification de Windows (D-617). Node ne connaît que la liste livrée avec lui. Une organisation pose la sienne dans Windows : ses
 * serveurs s'ouvrent dans le navigateur, et Node les refuse. Les autorités de Windows sont donc **ajoutées** à la liste de Node, qui reste entière.
 * Chaque certificat reste contrôlé : signature, dates et nom du serveur.
 */
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { errorFieldsOf, logTech } from '../app/tech-log';

/**
 * `NODE_TLS_REJECT_UNAUTHORIZED=0`, parfois posée sur un poste pour passer un proxy, couperait tout contrôle des certificats. Elle est retirée : Node la
 * relit à chaque liaison, et les processus lancés ensuite n'en héritent pas.
 */
export function keepCertificateChecks(): void {
  delete process.env['NODE_TLS_REJECT_UNAUTHORIZED'];
}

/** À appeler avant tout échange : une liaison déjà ouverte garde l'ancienne liste. `lists` : essais. */
export function trustWindowsAuthorities(platform: NodeJS.Platform = process.platform, lists = { getCACertificates, setDefaultCACertificates }): void {
  if (platform !== 'win32') return;
  try {
    lists.setDefaultCACertificates([...lists.getCACertificates('default'), ...lists.getCACertificates('system')]);
  } catch (e) {
    // Magasin de Windows illisible : la liste de Node reste en place, l'application démarre.
    logTech({ code: 'WINDOWS_AUTHORITIES_UNREAD', process: 'backend', ...errorFieldsOf(e) });
  }
}
