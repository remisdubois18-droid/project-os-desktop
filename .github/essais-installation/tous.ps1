. "$PSScriptRoot/commun.ps1"
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
Scenario 'T1 pour le compte, puis pour tous, mise à jour et désinstallation' {
  Poser $V10 '/S /currentuser'
  Poser $V11 '/S /allusers'
  Etat 'après' @($ParCompte, $Tous)
  Verifier 'installation pour tous seule' (((Inscrit HKLM).Dossier -eq $Tous) -and ($null -eq (Inscrit)) -and -not (Test-Path $ParCompte))
  Verifier 'plus de raccourci du compte' (-not (Test-Path (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Project OS.lnk')))
  Dire "  droits : $((icacls $Tous) -join ' ')"
  Poser $V12 '/S'
  Verifier 'mise à jour sans choix de mode' ((Inscrit HKLM).Version -eq '0.10.13' -and $null -eq (Inscrit)) (Inscrit HKLM).Version
  Retirer $Tous '/allusers /S'
  Verifier 'tout retiré' (($null -eq (Inscrit HKLM)) -and -not (Test-Path $Tous))
}
Scenario 'T2 pour tous ailleurs en 0.10.11, données à côté, puis 0.10.12' {
  $d = 'C:\Applications\Project OS'
  Poser $V10 "/S /allusers /D=$d"; PoserDonnees "$d\Espace"
  Poser $V11 '/S /allusers'
  Etat 'après' @($d, $Tous)
  Verifier 'revenue dans Program Files' ((Inscrit HKLM).Dossier -eq $Tous) (Inscrit HKLM).Dossier
  Verifier 'données entières' ((Donnees "$d\Espace") -eq 6)
  Verifier 'ancien programme retiré' ((VersionDe $d) -eq 'absent')
  Remove-Item C:\Applications -Recurse -Force
  Poser $V11 "/S /allusers /D=$d" 3
}
Scenario 'T3 les deux à la fois, retrait de celle du compte' {
  Poser $V11 '/S /allusers'
  Poser $V11 '/S /currentuser'
  Verifier 'les deux sont là' (((Inscrit HKLM).Dossier -eq $Tous) -and ((Inscrit).Dossier -eq $ParCompte))
  Set-ItemProperty $run 'Project OS' "`"$Tous\Project OS.exe`" --background"
  Retirer $ParCompte '/currentuser /S'
  Verifier 'celle du compte retirée, l autre entière' ((-not (Test-Path $ParCompte)) -and (VersionDe $Tous) -like '0.10.12*')
  Verifier 'démarrage avec la session gardé' ([bool](Get-ItemProperty $run -EA SilentlyContinue).'Project OS')
  Remove-ItemProperty $run 'Project OS' -EA SilentlyContinue
}
foreach ($depart in $V10, $V11) {
  Scenario "T3b les deux à la fois, un fichier tenu, départ $(Split-Path $depart -Leaf)" {
    Poser $depart '/S /allusers'
    Poser $depart '/S /currentuser'
    $a = Empreinte $Tous; $b = Empreinte $ParCompte
    foreach ($tenu in $ParCompte, $Tous) {
      $f = Tenir "$tenu\resources\app.asar"
      Poser $V12 '/S /allusers' 5
      $f.Close()
      Verifier 'les deux identiques' ((Empreinte $Tous) -eq $a -and (Empreinte $ParCompte) -eq $b)
      Verifier 'les deux inscrites' ((Inscrit HKLM) -and (Inscrit))
    }
    Poser $V12 '/S /allusers'
    Verifier 'une seule ensuite' ((Inscrit HKLM).Version -eq '0.10.13' -and $null -eq (Inscrit) -and -not (Test-Path $ParCompte))
  }
}
Scenario 'T4 compte sans droits d administrateur' {
  New-Item -ItemType Directory -Force C:\essai-std\installateurs | Out-Null
  Copy-Item $V10, $V11, $V12 C:\essai-std\installateurs; Copy-Item "$PSScriptRoot\*.ps1" C:\essai-std
  $mdp = 'Aa1!' + [guid]::NewGuid().ToString('N').Substring(0, 20)
  Write-Host "::add-mask::$mdp"
  $s = ConvertTo-SecureString $mdp -AsPlainText -Force
  New-LocalUser -Name 'essaistd' -Password $s | Out-Null; Add-LocalGroupMember -Group 'Users' -Member 'essaistd'
  icacls C:\essai-std /grant 'essaistd:(OI)(CI)M' | Out-Null
  $c = New-Object Management.Automation.PSCredential("$env:COMPUTERNAME\essaistd", $s)
  $pwsh = (Get-Process -Id $PID).Path
  foreach ($partie in 'seul', 'avec-tous') {
    if ($partie -eq 'avec-tous') { Poser $V11 '/S /allusers' }
    $p = Start-Process -FilePath $pwsh -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File C:\essai-std\standard.ps1 $partie" -Credential $c -LoadUserProfile -WorkingDirectory C:\essai-std -PassThru
    $null = $p.Handle
    if (-not $p.WaitForExit(900000)) { Dire "BLOQUÉ (compte standard, $partie)"; Fenetres }
    $j = Get-Content "C:\essai-std\$partie.log" -Encoding utf8 -EA SilentlyContinue; $j | ForEach-Object { Write-Host $_ }
    Verifier "compte standard, $partie : aucun échec" ([bool]($j -match 'BILAN : 0 point'))
  }
  Verifier 'installation pour tous intacte' ((VersionDe $Tous) -like '0.10.12*')
  Get-Process | Where-Object { $_.Path -like 'C:\essai-std\*' } | Stop-Process -Force -EA SilentlyContinue
}
Bilan
