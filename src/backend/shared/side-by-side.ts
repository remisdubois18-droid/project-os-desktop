/** Lectures menées de front sur un serveur : chacune attend surtout le réseau. */
const LANES = 4;

/** Mène `work` sur chaque élément, `LANES` à la fois. Au premier échec, plus rien n'est commencé ; il est rendu une fois le reste fini. */
export async function sideBySide<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  const failures: unknown[] = [];
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < items.length && failures.length === 0) {
      try {
        await work(items[next++]!);
      } catch (e) {
        failures.push(e);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(LANES, items.length) }, lane));
  if (failures.length > 0) throw failures[0];
}
