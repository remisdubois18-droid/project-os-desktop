/**
 * Service du module « ui » (ADR-U1 v3) : préférences d'interface (menu, « Mon travail », tableaux de bord, favoris). La dernière
 * écriture gagne, sans événement. Un document illisible n'est pas montré, et jamais effacé.
 */
import { PosError } from '../../../core/contracts/errors';
import type { UiPreferenceEntry, UiResults } from '../../../core/contracts/api/ui';
import { documentFitsScope, MAX_DOCUMENT_BYTES, readDocument, type UiDocument } from '../../../core/ui/layout';
import type { ModuleContext } from '../types';

/** Clé des lignes de `ui_preferences` : la table date d'avant D-428, la même valeur relit les préférences déjà gardées. */
const KEY = 'local';

interface PrefRow {
  scope: string;
  data: string;
  rev: number;
  updated_at: string;
}

export class UiService {
  constructor(private readonly ctx: ModuleContext) {}

  private get s() {
    return this.ctx.requireSession();
  }

  getPreferences(): UiResults['ui.getPreferences'] {
    const entries: UiPreferenceEntry[] = [];
    for (const row of this.s.db.all<PrefRow>('SELECT scope, data, rev, updated_at FROM ui_preferences WHERE account_key = ?', KEY)) {
      const data = readDocument(row.scope, row.data);
      if (data) entries.push({ scope: row.scope, data, rev: row.rev, updatedAt: row.updated_at } as UiPreferenceEntry);
    }
    return { entries: entries.sort((a, b) => a.scope.localeCompare(b.scope)) };
  }

  setPreferences(scope: string, data: UiDocument): UiResults['ui.setPreferences'] {
    if (!documentFitsScope(scope, data)) throw new PosError('VALIDATION', `Ce document ne convient pas à la portée « ${scope} ».`);
    const json = JSON.stringify(data);
    if (Buffer.byteLength(json, 'utf8') > MAX_DOCUMENT_BYTES) throw new PosError('VALIDATION', 'Disposition trop grande (64 Kio au plus).');
    return this.s.tx(() => {
      const now = this.s.now();
      const prev = this.s.db.get<{ rev: number }>('SELECT rev FROM ui_preferences WHERE account_key = ? AND scope = ?', KEY, scope);
      const rev = (prev?.rev ?? 0) + 1;
      this.s.db.run(
        `INSERT INTO ui_preferences (account_key, scope, data, rev, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (account_key, scope) DO UPDATE SET data = excluded.data, rev = excluded.rev, updated_at = excluded.updated_at`,
        KEY, scope, json, rev, now,
      );
      return { scope, rev, updatedAt: now };
    });
  }

  resetPreferences(scope: string): UiResults['ui.resetPreferences'] {
    this.s.tx(() => this.s.db.run('DELETE FROM ui_preferences WHERE account_key = ? AND scope = ?', KEY, scope));
    return { scope };
  }
}
