p='tests/unit/realign-magasin-sauvegardes.test.ts'
s=open(p).read()
def rep(old,new,count=1):
    global s
    assert s.count(old)==count, (old[:90], s.count(old))
    s=s.replace(old,new)

rep("""    // Bilan : 9 contenus non reportés, dont 5 d'une écriture de ce poste non acceptée par le point (D-SD-9) : sur Beta
    // (en attente, hors portée avant ou par ce report), sur Delta (en attente) et sur Alpha (refusée).
    expect(report.contentsDropped).toBe(9);
    expect(report.contentsUnsentDropped).toBe(5);
    withDb(prepDir, (db) => {
      const trace = JSON.parse(db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned'`)!.data) as { summary: string; contentsDropped: number; contentsUnsentDropped: number };
      expect(trace).toMatchObject({ contentsDropped: 9, contentsUnsentDropped: 5 });
      expect(trace.summary).toContain('9 contenu(s) du magasin');
      expect(trace.summary).toContain('dont 5 d’une écriture de ce poste non acceptée par le point');""","""    // Bilan : 4 contenus d'une ligne seulement non reportés ; les 5 d'une écriture de ce poste non acceptée par le point —
    // sur Beta (en attente, hors portée avant ou par ce report), sur Delta (en attente) et sur Alpha (refusée) — ne sont
    // plus comptés retirés : copiés au dossier de récupération (tranche T1c, D-SD-9 A, qui remplace le compte provisoire
    // `contentsUnsentDropped` de T1b).
    expect(report.contentsDropped).toBe(4);
    expect(report.recoveredByKind.contents).toBe(5);
    withDb(prepDir, (db) => {
      const trace = JSON.parse(db.get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned'`)!.data) as { summary: string; contentsDropped: number; recoveredByKind: { contents: number } };
      expect(trace).toMatchObject({ contentsDropped: 4, recoveredByKind: { contents: 5 } });
      expect(trace.summary).toContain('4 contenu(s) du magasin');
      expect(trace.summary).toContain('gardé(s) dans le dossier de récupération');
      expect(db.all<{ item_key: string }>(`SELECT item_key FROM sync_recovery_items WHERE kind = 'contents' ORDER BY item_key`).map((r) => r.item_key)).toEqual(
        [C.envoiBeta, C.horsPortee, C.perdueAuReport, C.envoiDelta, C.refuseeAlpha].sort(),
      );""")

rep("""    expect(report).toMatchObject({ contentsCarried: 1, contentsDropped: 1, contentsUnsentDropped: 1 });""","""    // T1c (D-SD-9 A) : le contenu de l'écriture non acceptée sur Epsilon, perdu, est gardé au dossier de récupération.
    expect(report).toMatchObject({ contentsCarried: 1, contentsDropped: 0, recoveredByKind: { contents: 1 } });""")

rep("""    expect(report).toMatchObject({ contentsCarried: 0, contentsDropped: 0, contentsUnsentDropped: 0, autoBackupsCarried: 0 });""","""    expect(report).toMatchObject({ contentsCarried: 0, contentsDropped: 0, recovered: 0, autoBackupsCarried: 0 });""")
open(p,'w').write(s)
print('ok')
