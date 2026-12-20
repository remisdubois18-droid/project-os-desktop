/**
 * Disque de l'espace « non chiffré » imposé (D-464), chargé dans la partie locale par l'aiguillage d'essai
 * `PROJECT_OS_E2E_BACKEND_REQUIRE` (sources seulement, ignoré par l'application installée) : la lecture de BitLocker
 * (`src/backend/util/disk-encryption.ts`) rend cette valeur au lieu d'interroger Windows.
 */
'use strict';
globalThis.__POS_E2E_DISK_ENCRYPTION__ = { state: 'not-encrypted', volume: 'C:' };
