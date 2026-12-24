/** Certificats des serveurs, pour toute la partie locale : leur contrôle ne dépend d'aucun réglage du poste. À appeler avant tout échange. */
export function keepCertificateChecks(): void {
  delete process.env['NODE_TLS_REJECT_UNAUTHORIZED'];
}
