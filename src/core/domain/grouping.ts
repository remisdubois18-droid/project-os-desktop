/** Ranger des éléments par groupe (D-1329) : chaque ajout prend place à la fin, sans recopier la liste déjà rangée. */
export function pushTo<K, V>(groups: Map<K, V[]>, key: K, value: V): void {
  const list = groups.get(key);
  if (list) list.push(value);
  else groups.set(key, [value]);
}
