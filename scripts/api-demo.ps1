<#
  Vorführung der REST-API des Digitalen Organizers (Windows PowerShell 5 oder PowerShell 7).

  Aufruf:
    .\scripts\api-demo.ps1 -Key org_xxxxxxxx
    .\scripts\api-demo.ps1 -Key org_xxxxxxxx -BaseUrl http://localhost:3000

  Den Schlüssel erzeugst du in der App unter Einstellungen → API-Schlüssel
  (für Schritt 3 und 5 mit „Darf auch schreiben und importieren“).
#>
param(
  [Parameter(Mandatory = $true)][string]$Key,
  [string]$BaseUrl = "https://organizer-qk5n.onrender.com"
)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$api = "$BaseUrl/api/v1"
$h = @{ Authorization = "Bearer $Key" }
function Step($t) { Write-Host "`n=== $t ===" -ForegroundColor Cyan }

Step "1. Wer bin ich, was darf ich?"
$me = (Invoke-RestMethod "$api/ich" -Headers $h).data
Write-Host "$($me.name) ($($me.role)), Schlüssel: $($me.key.name)"
$me.api.PSObject.Properties | ForEach-Object { "{0,-10} lesen: {1,-5} schreiben: {2}" -f $_.Name, $_.Value.read, $_.Value.write }

Step "2. Offene Aufgaben auslesen"
$todos = (Invoke-RestMethod "$api/aufgaben?status=OFFEN&pageSize=20" -Headers $h).data
$todos | Select-Object title, priority, dueDate, listName | Format-Table -AutoSize

Step "3. Aufgabe über die API anlegen"
$body = @{ listName = "Vorstellung"; title = "Per API angelegt um $(Get-Date -Format HH:mm)"; priority = "HOCH"; dueDate = (Get-Date).AddDays(1).ToString("yyyy-MM-dd") } | ConvertTo-Json
$new = (Invoke-RestMethod "$api/aufgaben" -Method Post -Headers $h -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($body))).data
Write-Host "Angelegt: $($new.title) in Liste „$($new.listName)“ (id $($new.id))"

Step "4. Kontakte als CSV für Excel exportieren"
$file = Join-Path $PWD "kontakte-export.csv"
Invoke-WebRequest "$api/kontakte/export?format=csv" -Headers $h -OutFile $file | Out-Null
Write-Host "Gespeichert: $file  (in Excel öffnen, ändern, über Schritt 5 wieder einlesen)"

Step "5. Kontakte aus CSV importieren"
$csv = "firstName;lastName;company;city`r`nAnna;Import;Linovation;Kiel`r`n;OhneVorname;;"
$res = Invoke-RestMethod "$api/kontakte/import" -Method Post -Headers $h -ContentType "text/csv; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($csv))
Write-Host "Neu: $($res.created), aktualisiert: $($res.updated), Fehler: $($res.failed)"
$res.results | Where-Object status -eq "error" | ForEach-Object { Write-Host "  Zeile $($_.row): $($_.error)" -ForegroundColor Yellow }

Step "Fertig. Alle Aktionen stehen im Aktivitätsprotokoll (Admin → Protokoll)."
