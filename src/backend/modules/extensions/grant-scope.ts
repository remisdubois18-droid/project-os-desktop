import { extensionScopeSchema, type ExtensionScope } from '../../../core/contracts/api/extensions';

/** Accord corrompu : diagnostic visible et révocable, jamais une autorisation ni une réparation implicite. */
export function parseGrantScope(text: string): ExtensionScope | null {
  try {
    const raw: unknown = JSON.parse(text);
    const parsed = extensionScopeSchema.safeParse(raw);
    if (!parsed.success) return null;
    // Le schéma d’entrée normalise certaines chaînes. Ne pas étendre une permission persistée en la normalisant.
    if (Object.entries(parsed.data).some(([key, value]) => (raw as Record<string, unknown>)[key] !== value)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
