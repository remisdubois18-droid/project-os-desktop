# Ouvre en lecture seule les fichiers d'essai du dossier « fichiers » et range PDF, copies et relevé dans « sortie ». Ne touche à rien d'autre.
param([Parameter(Mandatory)][string]$Dossier)
$ErrorActionPreference = 'Stop'
$entree = Join-Path $Dossier 'fichiers'; $sortie = Join-Path $Dossier 'sortie'
New-Item -ItemType Directory -Force $sortie | Out-Null
$releve = [ordered]@{}
$debut = Get-Date
$avant = @(Get-Process WINWORD, EXCEL, POWERPNT -ErrorAction SilentlyContinue | ForEach-Object ProcessName)
$releve.dejaOuverts = $avant
function Note($nom, [scriptblock]$faire) {
  try { $releve[$nom] = & $faire } catch { $releve[$nom] = @{ erreur = $_.Exception.Message } }
  Write-Host "$nom : $(if ($releve[$nom].erreur) { 'ERREUR ' + $releve[$nom].erreur } else { 'ouvert' })"
}
$word = New-Object -ComObject Word.Application
$word.DisplayAlerts = 0
foreach ($f in Get-ChildItem $entree -Filter *.docx) {
  Note $f.Name {
    $d = $word.Documents.Open($f.FullName, $false, $true, $false)
    try {
      $r = [ordered]@{ version = $word.Version; pages = $d.ComputeStatistics(2); tableaux = $d.Tables.Count; imagesLigne = $d.InlineShapes.Count; imagesPosees = $d.Shapes.Count; largeur = $d.PageSetup.PageWidth; sens = $d.PageSetup.Orientation; mode = $d.CompatibilityMode; controles = $d.ContentControls.Count }
      $r.entete = $d.Sections.Item(1).Headers.Item(1).Range.Text; $r.pied = $d.Sections.Item(1).Footers.Item(1).Range.Text
      $r.paragraphes = @(foreach ($p in $d.Paragraphs) { '{0}|{1}|{2}|{3}|{4}' -f $p.Range.Text.Trim(), $p.Range.Font.Size, $p.Range.Font.Name, $p.Range.Font.Color, $p.Range.ListFormat.ListString })
      $d.ExportAsFixedFormat((Join-Path $sortie "$($f.BaseName).pdf"), 17)
      $d.SaveAs2((Join-Path $sortie "$($f.BaseName)-reenregistre.docx"), 16)
      $r
    } finally { $d.Close(0) }
  }
}
if ('WINWORD' -notin $avant -and $word.Documents.Count -eq 0) { $word.Quit(0) }
$excel = New-Object -ComObject Excel.Application
$excel.DisplayAlerts = $false
function Cases($b) { $o = [ordered]@{}; foreach ($s in $b.Worksheets) { foreach ($c in $s.UsedRange.Cells) { if ($c.HasFormula) { $o["$($s.Name)!$($c.Address($false, $false))"] = @{ f = $c.FormulaLocal; v = "$($c.Value2)"; t = $c.Text } } } }; $o }
foreach ($f in Get-ChildItem $entree -Filter *.xlsx) {
  Note $f.Name {
    $b = $excel.Workbooks.Open($f.FullName, 0, $true)
    try {
      $r = [ordered]@{ version = $excel.Version; avant = Cases $b }
      $excel.CalculateFullRebuild(); $r.apres = Cases $b
      $r.feuilles = @(foreach ($s in $b.Worksheets) { [ordered]@{ nom = $s.Name; sens = $s.PageSetup.Orientation; regles = $s.Cells.FormatConditions.Count; images = $s.Shapes.Count
        graphiques = @(foreach ($g in $s.ChartObjects()) { [ordered]@{ type = $g.Chart.ChartType; titre = $(if ($g.Chart.HasTitle) { $g.Chart.ChartTitle.Text }); series = @(foreach ($x in $g.Chart.SeriesCollection()) { @{ formule = $x.Formula; valeurs = @($x.Values | ForEach-Object { "$_" }) } }); place = $g.TopLeftCell.Address($false, $false) } }) } })
      $b.ExportAsFixedFormat(0, (Join-Path $sortie "$($f.BaseName).pdf"))
      $b.SaveAs((Join-Path $sortie "$($f.BaseName)-reenregistre.xlsx"), 51)
      $r
    } finally { $b.Close($false) }
  }
}
if ('EXCEL' -notin $avant -and $excel.Workbooks.Count -eq 0) { $excel.Quit() }
$ppt = New-Object -ComObject PowerPoint.Application
foreach ($f in Get-ChildItem $entree -Filter *.pptx) {
  Note $f.Name {
    $p = $ppt.Presentations.Open($f.FullName, -1, 0, 0)
    try {
      $r = [ordered]@{ version = $ppt.Version }
      $r.diapositives = @(foreach ($s in $p.Slides) { [ordered]@{ n = $s.SlideIndex; formes = @(foreach ($x in $s.Shapes) { '{0}|{1}|{2}|{3}' -f $x.Name, $x.Type, $x.HasChart, $(if ($x.HasTextFrame) { $x.TextFrame.TextRange.Text }) }) } })
      $p.SaveAs((Join-Path $sortie "$($f.BaseName).pdf"), 32)
      $p.SaveCopyAs((Join-Path $sortie "$($f.BaseName)-reenregistre.pptx"))
      $r
    } finally { $p.Close() }
  }
}
if ('POWERPNT' -notin $avant -and $ppt.Presentations.Count -eq 0) { $ppt.Quit() }
# Excel répare sans le dire quand les messages sont coupés : il laisse alors un compte rendu dans le dossier temporaire.
$releve.reparations = @(Get-ChildItem $env:TEMP -Filter 'error*.xml' -ErrorAction SilentlyContinue | Where-Object LastWriteTime -ge $debut | ForEach-Object { Get-Content $_.FullName -Raw })
$releve | ConvertTo-Json -Depth 12 | Set-Content -Encoding utf8 (Join-Path $sortie 'releve.json')
Write-Host "Fini. Réparations signalées par Excel : $($releve.reparations.Count)"
