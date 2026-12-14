/**
 * Texte de la migration `workcal.0005_leave_requests` — chantier BAO-27 (D-259, « Sans motif, sur un poste »). Appelé depuis `migrations.ts`.
 * Ne jamais modifier une migration livrée : en ajouter une nouvelle. La table est retirée par `workcal.0006_drop_leave_requests` (D-313).
 */
export const LEAVE_REQUESTS_DESCRIPTION =
  'Demandes d’absence et leur validation (BAO-27) : table propre au poste, dates seules, aucun motif, rien de supprimé';

export const LEAVE_REQUESTS_SQL = `
  -- Demande d'absence d'un compte et sa décision (D-259). **Propre au poste** : jamais répliquée, jamais servie par le point, absente de l'export.
  -- Dates et partie de journée seulement : **aucune colonne de texte libre** (ni motif, ni commentaire, ni note ; D-136 Q2 et Q6 gardées) :
  -- chaque colonne de texte est bornée par une contrainte (identifiant, date, horodatage, liste fermée), une phrase n'y entre pas.
  -- Les comptes sont désignés par leur identifiant (account, decided_by, created_by, updated_by) : jamais un nom recopié. Le responsable (N+1)
  -- et le droit de valider ne sont pas gardés ici : ils sont relus à chaque appel. Rien n'est supprimé (D-64) : une demande retirée ou refusée
  -- reste, marquée par son état. Aucune marque « inscrite » : elle se calcule en relisant workcal_person_days.
  CREATE TABLE workcal_leave_requests (
    id TEXT PRIMARY KEY NOT NULL CHECK (length(id) BETWEEN 1 AND 100 AND id NOT GLOB '*[^0-9A-Za-z_-]*'),
    account TEXT NOT NULL CHECK (length(account) BETWEEN 1 AND 100 AND account NOT GLOB '*[^0-9A-Za-z_-]*'),
    from_day TEXT NOT NULL CHECK (from_day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    to_day TEXT NOT NULL CHECK (to_day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    part TEXT NOT NULL DEFAULT 'day' CHECK (part IN ('day', 'am', 'pm')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'refused', 'withdrawn')),
    decided_by TEXT CHECK (length(decided_by) BETWEEN 1 AND 100 AND decided_by NOT GLOB '*[^0-9A-Za-z_-]*'),
    decided_at TEXT CHECK (length(decided_at) <= 30 AND decided_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z' AND decided_at NOT GLOB '*[^0-9TZ:.-]*'),
    rev INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL CHECK (length(created_at) <= 30 AND created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z' AND created_at NOT GLOB '*[^0-9TZ:.-]*'),
    created_by TEXT NOT NULL CHECK (length(created_by) BETWEEN 1 AND 100 AND created_by NOT GLOB '*[^0-9A-Za-z_-]*'),
    updated_at TEXT NOT NULL CHECK (length(updated_at) <= 30 AND updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z' AND updated_at NOT GLOB '*[^0-9TZ:.-]*'),
    updated_by TEXT NOT NULL CHECK (length(updated_by) BETWEEN 1 AND 100 AND updated_by NOT GLOB '*[^0-9A-Za-z_-]*'),
    CHECK (to_day >= from_day),
    CHECK ((status IN ('approved', 'refused')) = (decided_by IS NOT NULL AND decided_at IS NOT NULL))
  );
  CREATE INDEX workcal_leave_requests_account ON workcal_leave_requests (account, status);
`;
