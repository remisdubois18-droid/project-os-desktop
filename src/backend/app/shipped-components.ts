/**
 * Licence de Project OS (D-1252), composants tiers livrés et leurs licences (EFC-13, audit du 21/12/2026) : quatre fichiers écrits
 * dans `dist/` par `scripts/build.mjs`, lus tels quels pour l'onglet « Licences » de l'Aide. `null` hors application construite.
 * Application installée : electron-builder place en clair dans `resources/` les fichiers de `extraResources` et les retire de
 * app.asar ; ils sont donc cherchés là d'abord, puis à côté de la partie locale (`dist/`, application construite non installée).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ShippedComponent, ShippedComponents } from '../../core/contracts/entities';

/** Composant de la liste CycloneDX (`scripts/composants-livres.mjs`), champs lus ici. */
interface ListedComponent {
  name: string;
  version?: string;
  description?: string;
  licenses?: { expression?: string; license?: { name?: string } }[];
  components?: { type?: string }[];
  properties?: { name: string; value: string }[];
}

const toShipped = (c: ListedComponent): ShippedComponent => ({
  name: c.name,
  version: c.version ?? '',
  license: c.licenses?.map((l) => l.expression ?? l.license?.name).filter(Boolean).join(', ') ?? '',
  role: c.description ?? null,
  // Les fichiers d'un modèle ne sont pas des bibliothèques.
  parts: c.components?.filter((p) => p.type !== 'file').length ?? 0,
  note: c.properties?.find((p) => p.name === 'project-os:note')?.value ?? null,
});

/** `dirs` : dossiers où chercher chaque fichier, dans l'ordre. Un seul fichier absent : `null`, jamais une liste partielle. */
export function shippedComponents(dirs: readonly string[] = [...(process.resourcesPath ? [process.resourcesPath] : []), join(__dirname, '..')]): ShippedComponents | null {
  const read = (name: string): string | null => {
    const file = dirs.map((d) => join(d, name)).find((f) => existsSync(f));
    return file === undefined ? null : readFileSync(file, 'utf8');
  };
  const list = read('composants.cdx.json');
  const licence = read('LICENCE-PROJECT-OS.txt');
  const freeSoftware = read('LOGICIELS-LIBRES.txt');
  const notices = read('THIRD_PARTY_NOTICES.txt');
  if (list === null || licence === null || freeSoftware === null || notices === null) return null;
  return { components: (JSON.parse(list) as { components: ListedComponent[] }).components.map(toShipped), licence, freeSoftware, notices };
}
