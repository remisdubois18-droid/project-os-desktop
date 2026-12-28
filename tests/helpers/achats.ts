/** Commande de l'exemple recommandé menée jusqu'à « Commandée » (D-773) : accord demandé, donné, puis commande passée. */
type Call = (method: string, params: unknown) => Promise<unknown>;

export async function passerCommande(call: Call, id: string): Promise<void> {
  for (const to of ['accord_demande', 'accordee', 'en_cours']) {
    const { rev } = (await call('items.get', { id })) as { rev: number };
    await call('items.transition', { id, rev, to });
  }
}
