p='src/backend/modules/sync/service.ts'
s=open(p).read()
def rep(old,new,count=1):
    global s
    assert s.count(old)==count, (old[:90], s.count(old))
    s=s.replace(old,new)

rep("""import type { RealignOutcome } from './realign';""","""import type { RealignOutcome } from './realign';
import { annotateRecoveryOutcome } from './recovery';""")

# reapplyAfterRealign : never replay an effect_absent op
rep("""    const rows = this.s.db.all<{ id: string; method: string; params: string | null; created_ids: string; account_id: string; account_name: string; at: string; reason: string | null }>(`SELECT * FROM sync_ops WHERE state = 'pending' ORDER BY local_seq`);""","""    // Écriture renvoyable dont le réalignement a retiré l'effet (`effect_absent`, T1c, D-SD-9 A), renvoyée depuis : jamais
    // rejouée ici — son effet n'est appliqué que si le point la sert au tirage (une valeur plus récente de l'équipe n'est
    // jamais écrasée sur ce poste).
    const rows = this.s.db
      .all<{ id: string; method: string; params: string | null; created_ids: string; account_id: string; account_name: string; at: string; reason: string | null; effect_absent?: number | null }>(`SELECT * FROM sync_ops WHERE state = 'pending' ORDER BY local_seq`)
      .filter((r) => !r.effect_absent);""")

# push results
rep("""              this.s.db.run(`UPDATE sync_ops SET state = 'applied', point_seq = ?, error = NULL, updated_at = ? WHERE id = ?`, r.seq, now, r.id);
              this.dropOpEntity(r.id);""","""              this.s.db.run(`UPDATE sync_ops SET state = 'applied', point_seq = ?, error = NULL, updated_at = ? WHERE id = ?`, r.seq, now, r.id);
              this.dropOpEntity(r.id);
              // Écriture renvoyable dont l'effet a été retiré de ce poste par un réalignement (T1c, D-SD-9 A) : `applied`, ou
              // doublon servi après l'état de cette copie → la marque reste, le tirage la rejoue à son passage ; doublon déjà
              // dans l'état servi (`seq` ≤ dernier numéro tiré) → rien n'est appliqué, marque levée, « déjà retenue ailleurs ».
              if (this.effectAbsent(r.id)) {
                if (r.status === 'duplicate') {
                  if (r.seq !== null && r.seq <= Number(this.stateGet('last_seq') ?? '0')) {
                    this.s.db.run(`UPDATE sync_ops SET effect_absent = 0 WHERE id = ?`, r.id);
                    annotateRecoveryOutcome(this.s.db, r.id, 'retained-elsewhere');
                  } else annotateRecoveryOutcome(this.s.db, r.id, 'retained-elsewhere');
                }
              }""")

rep("""              const error = r.status === 'refused' ? { code: r.code, message: r.message } : { code: r.code ?? 'CONFLICT', message: r.message ?? 'Opération déjà refusée par le point.' };
              this.s.db.run(`UPDATE sync_ops SET state = 'refused', error = ?, updated_at = ? WHERE id = ?`, JSON.stringify(error), now, r.id);""","""              const error = r.status === 'refused' ? { code: r.code, message: r.message } : { code: r.code ?? 'CONFLICT', message: r.message ?? 'Opération déjà refusée par le point.' };
              this.s.db.run(`UPDATE sync_ops SET state = 'refused', error = ?, updated_at = ? WHERE id = ?`, JSON.stringify(error), now, r.id);
              // Renvoi refusé d'une écriture dont l'effet a été retiré par un réalignement (T1c) : rien n'est appliqué, marque
              // levée, entrée annotée (jamais retirée).
              if (this.effectAbsent(r.id)) {
                this.s.db.run(`UPDATE sync_ops SET effect_absent = 0 WHERE id = ?`, r.id);
                annotateRecoveryOutcome(this.s.db, r.id, 'refused', { message: error.code });
              }""")

# pull
rep("""          const atReturn = this.s.db.get<{ x: number }>(`SELECT 1 AS x FROM sync_ops WHERE id = ? AND reason = 'at-return'`, op.id);
          const known = !atReturn && this.s.db.get<{ x: number }>('SELECT 1 AS x FROM sync_received WHERE id = ? UNION SELECT 1 FROM sync_ops WHERE id = ?', op.id, op.id);""","""          const atReturn = this.s.db.get<{ x: number }>(`SELECT 1 AS x FROM sync_ops WHERE id = ? AND reason = 'at-return'`, op.id);
          // Écriture de ce poste dont un réalignement a retiré l'effet (`effect_absent`, T1c, D-SD-9 A) : rejouée à son
          // passage malgré sa ligne au journal, qu'elle vienne de ce nœud (renvoi accepté) ou d'un autre dossier (même
          // identifiant, envoyée après l'état servi de cette copie) ; jamais tenue pour « connue ».
          const absent = this.effectAbsent(op.id);
          const known = !atReturn && !absent && this.s.db.get<{ x: number }>('SELECT 1 AS x FROM sync_received WHERE id = ? UNION SELECT 1 FROM sync_ops WHERE id = ?', op.id, op.id);""")

rep("""            if (row || r.ok) received += 1;
            else receivedFailed += 1;""","""            if (absent) {
              if (r.ok) {
                // Effet appliqué : marque levée, entrée annotée (« retenue ailleurs » déjà posée au renvoi : gardée).
                this.s.tx(() => {
                  this.s.db.run(`UPDATE sync_ops SET effect_absent = 0 WHERE id = ?`, op.id);
                  annotateRecoveryOutcome(this.s.db, op.id, 'retained', { keep: true });
                });
              } else {
                // Rejeu raté : la marque reste, l'échec est consigné (ligne « own » de la réception passée à `failed`, avec
                // son motif) et compté « reçue non appliquée » — jamais compté reçu ; entrée annotée, rien n'est retiré.
                this.s.tx(() => {
                  this.s.db.run(`UPDATE sync_received SET outcome = 'failed', error = ? WHERE id = ?`, JSON.stringify({ code: r.error.code, message: r.error.message }), op.id);
                  annotateRecoveryOutcome(this.s.db, op.id, 'replay-failed', { message: r.error.message });
                });
              }
            }
            if (absent ? r.ok : row || r.ok) received += 1;
            else receivedFailed += 1;""")

# syncNow result recovered
rep("""    let realigned: boolean | undefined;
    if (scopeDrift && this.realigner) {
      try {
        const rr = await this.realigner();
        realigned = rr.realigned;""","""    let realigned: boolean | undefined;
    let recovered: number | undefined;
    if (scopeDrift && this.realigner) {
      try {
        const rr = await this.realigner();
        realigned = rr.realigned;
        if (rr.recovered !== undefined) recovered = rr.recovered;""")
rep("""...(scopeDrift ? { needsRealign: true } : {}), ...(realigned === undefined ? {} : { realigned }) };
  }""","""...(scopeDrift ? { needsRealign: true } : {}), ...(realigned === undefined ? {} : { realigned }), ...(recovered === undefined ? {} : { recovered }) };
  }

  /** Marque `effect_absent` d'une écriture de ce poste (T1c) ; faux sans la colonne (espace non migré). */
  private effectAbsent(opId: string): boolean {
    try {
      return !!this.s.db.get<{ x: number }>(`SELECT 1 AS x FROM sync_ops WHERE id = ? AND effect_absent = 1`, opId);
    } catch {
      return false;
    }
  }""")

# conflicts: recoveryItemId
rep("""      .all<ConflictRow>('SELECT * FROM sync_conflicts WHERE state = ? AND (account_id IS NULL OR account_id = ?) ORDER BY detected_at DESC, id LIMIT ?', state, this.s.actor.id, limit)
      .map((r) => toConflict(r, this.originParams(r)));""","""      .all<ConflictRow>('SELECT * FROM sync_conflicts WHERE state = ? AND (account_id IS NULL OR account_id = ?) ORDER BY detected_at DESC, id LIMIT ?', state, this.s.actor.id, limit)
      .map((r) => this.withRecoveryItem(toConflict(r, this.originParams(r))));
  }

  /** Conflit reporté par un réalignement (T1c) : entrée du dossier de récupération qui garde la valeur de ce poste. */
  private withRecoveryItem(c: SyncConflict): SyncConflict {
    if (c.resolution !== 'realigned') return c;
    let id: string | null = null;
    try {
      id = this.s.db.get<{ id: string }>(`SELECT id FROM sync_recovery_items WHERE kind = 'refused-value' AND origin_operation_id = ? AND item_key = ?`, c.opId, c.id)?.id ?? null;
    } catch {
      id = null;
    }
    return { ...c, recoveryItemId: id };""")
open(p,'w').write(s)
print('ok')
