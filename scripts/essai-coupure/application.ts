/** Ce que l'essai de coupure (`essai-coupure.mjs`) emploie de l'application : le vrai backend, sans l'interface. */
export { BackendApp } from '../../src/backend/app/backend-app';
export { configureSqliteBinding } from '../../src/backend/db/sqlite';
export { COPY_TIMES } from '../../src/backend/modules/projectcopy/deposit';
export { SEAL_PACE } from '../../src/backend/workspace/seal-existing';
