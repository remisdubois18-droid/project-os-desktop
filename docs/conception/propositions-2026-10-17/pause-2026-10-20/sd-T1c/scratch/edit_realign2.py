p='src/backend/modules/sync/realign.ts'
s=open(p).read()
def rep(old,new,count=1):
    global s
    assert s.count(old)==count, (old[:80], s.count(old))
    s=s.replace(old,new)

rep(""" * Un même contenu désigné aussi par une ligne d'un projet perdu reste. Tout autre contenu désigné (ligne de la copie
 * d'origine, ou écriture non acceptée par le point) n'est pas reporté : compté (`contentsDropped`), à part pour une
 * écriture non acceptée (`contentsUnsentDropped`, D-SD-9). Un contenu déjà présent dans la copie servie n'est ni recopié
 * ni compté ; un contenu que rien ne désigne (orphelin) ni un élément qui n'est pas un fichier empreinte ne sont reportés
 * ni comptés. La copie d'origine n'est jamais modifiée : elle reste entière tant que l'échange n'a pas eu lieu.
 */""",""" * Un même contenu désigné aussi par une ligne d'un projet perdu reste. **Nouveau (d)** (T1c, D-SD-9 A) : le contenu d'une
 * écriture de ce poste non acceptée par le point et non reporté est **copié au dossier de récupération** (sorte
 * `contents`, `RecoveryPlanner.addContents`) au lieu d'être compté retiré ; déjà gardé (ou effacé par la personne) : ni
 * copié de nouveau ni compté. Tout autre contenu désigné (ligne de la copie d'origine seulement) n'est pas reporté :
 * compté (`contentsDropped`). Un contenu déjà présent dans la copie servie n'est ni recopié ni compté ; un contenu que
 * rien ne désigne (orphelin) ni un élément qui n'est pas un fichier empreinte ne sont reportés ni comptés. La copie
 * d'origine n'est jamais modifiée : elle reste entière tant que l'échange n'a pas eu lieu.
 */""")

rep("""  toSendRefs: ReadonlySet<string>,
  unacceptedRefs: ReadonlySet<string>,
  report: RealignReport,
): FileCopy[] {""","""  toSendRefs: ReadonlySet<string>,
  unacceptedRefs: ReadonlyMap<string, UnacceptedRef>,
  recovery: RecoveryPlanner,
  report: RealignReport,
): FileCopy[] {""")

rep("""    if (carry.has(name)) {
      out.push({ kind: 'file', from, to });
      report.contentsCarried += 1;
    } else if (designatedBefore.has(name) || unacceptedRefs.has(name)) {
      report.contentsDropped += 1;
      if (unacceptedRefs.has(name)) report.contentsUnsentDropped += 1;
    }""","""    if (carry.has(name)) {
      out.push({ kind: 'file', from, to });
      report.contentsCarried += 1;
    } else if (unacceptedRefs.has(name)) {
      recovery.addContents(name, from, unacceptedRefs.get(name)!);
    } else if (designatedBefore.has(name)) {
      report.contentsDropped += 1;
    }""")

rep("""/** Contenus du magasin non reportés, pour la trace et le bilan (T1b) ; `report.contentsDropped` > 0. */
function contentsDroppedText(report: RealignReport): string {
  const unsent = report.contentsUnsentDropped ? `, dont ${report.contentsUnsentDropped} d’une écriture de ce poste non acceptée par le point` : '';
  return `${report.contentsDropped} contenu(s) du magasin non reporté(s) (projet retiré de votre portée, ou portée non prouvée)${unsent}`;
}""","""/** Contenus du magasin non reportés, pour la trace et le bilan (T1b) ; `report.contentsDropped` > 0. */
function contentsDroppedText(report: RealignReport): string {
  return `${report.contentsDropped} contenu(s) du magasin non reporté(s) (projet retiré de votre portée, ou portée non prouvée)`;
}

/** Travail non retenu gardé au dossier de récupération (T1c, D-SD-9 A), pour la trace et le bilan ; `report.recovered` > 0. */
function recoveredText(report: RealignReport): string {
  const k = report.recoveredByKind;
  const why = [k.contents + k.operation ? 'accès au projet retiré ou écriture non acceptée' : '', k.refusedValue ? `${k.refusedValue} valeur(s) du point rétablie(s)` : ''].filter(Boolean).join(' ; ');
  return `${report.recovered} élément(s) de votre travail non retenu, gardé(s) dans le dossier de récupération (${why})`;
}

/** Écriture de ce poste non acceptée par le point qui désigne un contenu du magasin (T1b, T1c). */
interface UnacceptedRef {
  id: string;
  method: string;
  accountId: string;
  at: string;
  projectId: string | null;
  ref: FileRef | null;
}""")

rep("""    contentsCarried: 0,
    contentsDropped: 0,
    contentsUnsentDropped: 0,
    autoBackupsCarried: 0,""","""    contentsCarried: 0,
    contentsDropped: 0,
    recovered: 0,
    recoveredByKind: { contents: 0, operation: 0, refusedValue: 0 },
    autoBackupsCarried: 0,""")

rep("""  const toSendRefs = new Set<string>();
  const unacceptedRefs = new Set<string>();""","""  const toSendRefs = new Set<string>();
  // Première écriture non acceptée (ordre du journal) qui désigne chaque contenu : origine de son entrée `contents` (T1c).
  const unacceptedRefs = new Map<string, UnacceptedRef>();""")

rep("""    const eventCols = common('events').filter((c) => c !== 'seq');
    prepDb.exec('PRAGMA foreign_keys = OFF');""","""    const eventCols = common('events').filter((c) => c !== 'seq');
    // Dossier de récupération (T1c, D-SD-9 A) : table et marque `effect_absent` présentes dans la copie préparée avant le
    // report du journal (copie servie par un point plus ancien que ce poste : créées ici, comme la migration).
    const recovery = new RecoveryPlanner({ oldDb, prepDb, oldPresent, oldFiles: oldPaths.files, prepFiles: prepPaths.files, objectDirs, now });
    prepDb.exec('PRAGMA foreign_keys = OFF');""")

rep("""            const refs = opFileRefs(r.params);
            if (!refs.length) continue;
            const stillToSend = row.state === 'pending' || (row.state === 'local' && (row.reason === 'old-node' || row.reason === 'not-registered'));
            if (stillToSend && !opBearsOnLostProject(oldDb, lookup, r as unknown as OpRowLike, kept, pointServed, accountId)) for (const h of refs) toSendRefs.add(h);
            if (row.state !== 'applied' && row.reason !== 'in-point-state') for (const h of refs) unacceptedRefs.add(h);""","""            const refs = opFileRefsOf(r.params);
            if (!refs.length) continue;
            const stillToSend = row.state === 'pending' || (row.state === 'local' && (row.reason === 'old-node' || row.reason === 'not-registered'));
            if (stillToSend && !opBearsOnLostProject(oldDb, lookup, r as unknown as OpRowLike, kept, pointServed, accountId)) for (const h of refs) toSendRefs.add(h.sha256);
            if (row.state !== 'applied' && row.reason !== 'in-point-state') {
              const projectId = projectParamOf(r.params);
              for (const h of refs) {
                if (unacceptedRefs.has(h.sha256)) continue;
                unacceptedRefs.set(h.sha256, { id: String(r.id), method: String(r.method), accountId: String(r.account_id), at: String(r.at), projectId, ref: h });
              }
            }""")

rep("""        // 6. Tables propres au poste des modules : lignes sans `project_id` ou des projets encore en portée""","""        // 5 bis. Dossier de récupération (T1c, D-SD-9 A), à partir de la copie d'origine encore entière : entrées déjà
        // gardées reportées entières ; valeurs du poste des conflits reportés remplacées par l'état servi
        // (`refused-value`, conflit marqué `realigned`) ; écritures ni acceptées ni réappliquées (`operation`, renvoyables
        // d'un projet gardé marquées `effect_absent`, jamais rejouées). Les contenus suivent au point 9 a.
        recovery.carryExisting();
        recovery.addRefusedValues();
        recovery.addOperations();
        // 6. Tables propres au poste des modules : lignes sans `project_id` ou des projets encore en portée""")

rep("""        filePlan.push(...planContents(oldDb, prepDb, oldPresent, prepPresent, modules, oldPaths.contents, prepPaths.contents, kept, toSendRefs, unacceptedRefs, report));""","""        filePlan.push(...planContents(oldDb, prepDb, oldPresent, prepPresent, modules, oldPaths.contents, prepPaths.contents, kept, toSendRefs, unacceptedRefs, recovery, report));
        // Fichiers du dossier de récupération (contenus, fichiers des objets créés, valeurs bornées) : copiés avec les
        // autres, avant l'échange ; un échec refuse toute la copie préparée (la copie d'origine reste entière).
        filePlan.push(...recovery.files.map((c) => ({ kind: 'recovery' as const, from: c.from ?? '', to: c.to, recovery: c })));
        report.recoveredByKind = { ...recovery.counts };
        report.recovered = recovery.total;""")

rep("""          const contentsText = report.contentsDropped ? ` ; ${contentsDroppedText(report)}` : '';""","""          const contentsText = (report.contentsDropped ? ` ; ${contentsDroppedText(report)}` : '') + (report.recovered ? ` ; ${recoveredText(report)}` : '');""")

rep("""            contentsDropped: report.contentsDropped,
            contentsUnsentDropped: report.contentsUnsentDropped,""","""            contentsDropped: report.contentsDropped,
            recovered: report.recovered,
            recoveredByKind: report.recoveredByKind,""")

rep("""      if (c.kind === 'file') copyFileSync(c.from, c.to);
      else if (c.kind === 'linked-tree') carryLinkedTree(c.from, c.to);""","""      if (c.kind === 'recovery') runRecoveryCopy(c.recovery!);
      else if (c.kind === 'file') copyFileSync(c.from, c.to);
      else if (c.kind === 'linked-tree') carryLinkedTree(c.from, c.to);""")

rep("""  if (report.contentsDropped) parts.push(contentsDroppedText(report));
  if (report.autoBackupsCarried) parts.push(autoBackupsText(report));""","""  if (report.contentsDropped) parts.push(contentsDroppedText(report));
  if (report.recovered) parts.push(recoveredText(report));
  if (report.autoBackupsCarried) parts.push(autoBackupsText(report));""")

rep("""      return { realigned: true, message: realignMessage(report, reapply, measure) + retiredLeft, lastSeq: snap.seq, ...measure };""","""      return { realigned: true, message: realignMessage(report, reapply, measure) + retiredLeft, lastSeq: snap.seq, ...measure, recovered: report.recovered };""")
rep("""        return { realigned: true, message: `réalignement effectué ${measureText(measure)}, mais l’espace n’a pas pu être rouvert : ${err.message} Ouvrez-le de nouveau${retiredLeft}`, lastSeq: snap.seq, ...measure };""","""        return { realigned: true, message: `réalignement effectué ${measureText(measure)}, mais l’espace n’a pas pu être rouvert : ${err.message} Ouvrez-le de nouveau${retiredLeft}`, lastSeq: snap.seq, ...measure, recovered: report.recovered };""")

rep("""/** Empreintes des références de fichier (`fileRef`, `fileRefs`, premier niveau) des paramètres d'une opération. */
function opFileRefs(params: unknown): string[] {
  try {
    return fileRefsOf(typeof params === 'string' ? JSON.parse(params) : null).map((r) => r.sha256);
  } catch {
    return []; // paramètres illisibles : aucune référence prouvée
  }
}""","""/** Projet déclaré par les paramètres d'une opération (`projectId`), sinon `null` (information de l'entrée `contents`). */
function projectParamOf(params: unknown): string | null {
  try {
    const p = typeof params === 'string' ? (JSON.parse(params) as { projectId?: unknown } | null) : null;
    return typeof p?.projectId === 'string' ? p.projectId : null;
  } catch {
    return null; // paramètres illisibles
  }
}""")
open(p,'w').write(s)
print("ok")
