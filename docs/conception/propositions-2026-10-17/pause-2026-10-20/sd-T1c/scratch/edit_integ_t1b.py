p='tests/integration/sync-realign-sauvegardes-magasin.test.ts'
s=open(p).read()
def rep(old,new,count=1):
    global s
    assert s.count(old)==count, (old[:90], s.count(old))
    s=s.replace(old,new)

rep(""" * porte une marque confidentielle d'un projet non lu. Seule exception, écrite : `files/backup/auto/`, sauvegardes
 * automatiques **du poste** (jamais servies), gardées par R-14 et la limite Q-16 (« les sauvegardes déjà faites gardent
 * les données ») — leur contenu n'est pas lu ici.
 */""",""" * porte une marque confidentielle d'un projet non lu. Exceptions, écrites : `files/backup/auto/`, sauvegardes
 * automatiques **du poste** (jamais servies), gardées par R-14 et la limite Q-16 (« les sauvegardes déjà faites gardent
 * les données ») — leur contenu n'est pas lu ici ; `files/recovery/<entrée>/` (tranche T1c, D-SD-9 A), le **travail de ce
 * poste** jamais accepté par le point, gardé pour la personne : chaque fichier doit y appartenir à une entrée présente du
 * dossier, et aucun n'y porte une donnée du point d'un projet non lu (marque `VIVE_BETA`) ; la marque du travail en
 * attente de ce poste (`ATTENTE_BETA`) y est permise.
 */""")

rep("""    let ok = false;
    if (top === '.contents') {""","""    let ok = false;
    if (top === 'recovery') {
      ok = !!db.get('SELECT 1 AS x FROM sync_recovery_items WHERE id = ? AND erased_at IS NULL', id);
      if (!ok) violations.push(rel);
      const own = readFileSync(join(directory, rel)).toString('latin1');
      if (own.includes(VIVE_BETA)) violations.push(`${rel} (contient « ${VIVE_BETA} »)`);
      continue;
    }
    if (top === '.contents') {""")

rep("""    // Constat 2 (T1b) : (1) contenu de la pièce vivante de Beta retiré ; (4) contenu de la pièce en attente sur Beta non
    // reporté ; (2) contenu joint aussi à Alpha gardé ; (3) contenu de la pièce en attente sur Alpha reporté.""","""    // Constat 2 (T1b) : (1) contenu de la pièce vivante de Beta retiré ; (4) contenu de la pièce en attente sur Beta non
    // reporté au magasin (T1c : gardé au dossier de récupération, ci-dessous) ; (2) contenu joint aussi à Alpha gardé ;
    // (3) contenu de la pièce en attente sur Alpha reporté.""")

rep("""    // Bilan : les deux contenus de Beta comptés, dont celui du travail de ce poste non accepté par le point (D-SD-9) ; le
    // contenu en attente d'Alpha reporté depuis la copie d'origine (absent de l'état servi : son écriture n'y est pas).
    const trace = JSON.parse(dbB().get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned' ORDER BY seq DESC LIMIT 1`)!.data) as Record<string, unknown>;
    expect.soft(trace, 'trace sync.realigned').toMatchObject({ contentsCarried: 1, contentsDropped: 2, contentsUnsentDropped: 1, autoBackupsCarried: 2 });
    expect.soft(res.message, 'bilan').toContain('2 contenu(s) du magasin');
    expect.soft(res.message, 'bilan').toContain('dont 1 d’une écriture de ce poste non acceptée par le point');""","""    // Bilan : le contenu vivant de Beta compté retiré ; celui du travail de ce poste non accepté par le point gardé au
    // dossier de récupération (T1c, D-SD-9 A : plus compté retiré) ; le contenu en attente d'Alpha reporté depuis la copie
    // d'origine (absent de l'état servi : son écriture n'y est pas).
    const trace = JSON.parse(dbB().get<{ data: string }>(`SELECT data FROM events WHERE action = 'sync.realigned' ORDER BY seq DESC LIMIT 1`)!.data) as Record<string, unknown>;
    expect.soft(trace, 'trace sync.realigned').toMatchObject({ contentsCarried: 1, contentsDropped: 1, recoveredByKind: { contents: 1 }, autoBackupsCarried: 2 });
    expect.soft(res.message, 'bilan').toContain('1 contenu(s) du magasin');
    expect.soft(res.message, 'bilan').toContain('gardé(s) dans le dossier de récupération');
    expect.soft(dbB().all(`SELECT item_key FROM sync_recovery_items WHERE kind = 'contents'`), 'dossier de récupération').toEqual([{ item_key: pendingBeta.sha256 }]);""")

rep("""    // Bilan : vivants de Beta et de Delta, en attente sur Beta et sur Delta — dont 2 d'une écriture non acceptée (D-SD-9).
    expect.soft(lastRealigned(dbB()), 'trace sync.realigned').toMatchObject({ contentsCarried: 1, contentsDropped: 4, contentsUnsentDropped: 2, autoBackupsCarried: 2 });
    expect.soft(res.message, 'bilan').toContain('4 contenu(s) du magasin');""","""    // Bilan : vivants de Beta et de Delta comptés retirés ; en attente sur Beta et sur Delta (écritures non acceptées) gardés
    // au dossier de récupération (T1c, D-SD-9 A).
    expect.soft(lastRealigned(dbB()), 'trace sync.realigned').toMatchObject({ contentsCarried: 1, contentsDropped: 2, recoveredByKind: { contents: 2 }, autoBackupsCarried: 2 });
    expect.soft(res.message, 'bilan').toContain('2 contenu(s) du magasin');""")
open(p,'w').write(s)
print('ok')
