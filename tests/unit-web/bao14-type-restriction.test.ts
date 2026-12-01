/**
 * BAO-14 M5 (UC-25 ; passage CH-279) — côté écran, la restriction des listes est le type `ListRestriction` du contrat :
 * `pvDialogProps(...).restrictLists[number]`, `GenerateDocumentRequest['restrictLists'][number]` et la prop `restrictLists`
 * de `GenerateDialog`. Vérifié par `npm run typecheck` (tsconfig.web inclut `tests/unit-web`) ; sans effet à l'exécution.
 */
import type { ComponentProps } from 'react';
import { describe, expectTypeOf, it } from 'vitest';
import type { ListRestriction } from '../../src/core/contracts/api/documents';
import type { pvDialogProps } from '../../src/core/quality/proces-verbal';
import type { GenerateDialog } from '../../src/renderer/features/documents/GenerateDialog';
import type { GenerateDocumentRequest } from '../../src/renderer/features/types';

describe('BAO-14 M5 — un seul type ListRestriction côté écran', () => {
  it('pvDialogProps, GenerateDocumentRequest et GenerateDialog emploient le type du contrat', () => {
    expectTypeOf<ReturnType<typeof pvDialogProps>['restrictLists'][number]>().toEqualTypeOf<ListRestriction>();
    expectTypeOf<GenerateDocumentRequest['restrictLists'][number]>().toEqualTypeOf<ListRestriction>();
    expectTypeOf<NonNullable<ComponentProps<typeof GenerateDialog>['restrictLists']>[number]>().toEqualTypeOf<ListRestriction>();
  });
});
