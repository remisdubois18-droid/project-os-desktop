# Tient un fichier ouvert comme le ferait un autre programme, jusqu'à la fin de l'entrée standard.
# Partage : None (rien n'est permis aux autres), Read (Word : les autres lisent), ReadWriteDelete (tout est permis).
param([string]$Chemin, [string]$Partage)
$mode = if ($Partage -eq 'ReadWriteDelete') { [IO.FileShare]'ReadWrite, Delete' } else { [IO.FileShare]$Partage }
$flux = [IO.File]::Open($Chemin, 'Open', 'ReadWrite', $mode)
[Console]::Out.WriteLine('ouvert')
[Console]::Out.Flush()
[void][Console]::In.ReadToEnd()
$flux.Dispose()
