# Digitaler Organizer auf Hetzner: Windows-Variante von deploy/hetzner.sh
# Braucht nur Windows-PowerShell (kein Git, kein WSL, kein hcloud).
#
#   organizer up        Server anlegen, Organizer starten, Adresse ausgeben
#   organizer status    Adresse, ob die App antwortet, wie viele Server laufen
#   organizer update    neueste Version laden und neu starten
#   organizer down      Server LOESCHEN (Daten weg, keine Kosten mehr)
#
# Hetzner-Token: Umgebungsvariable HCLOUD_TOKEN oder Datei hetzner-token.txt (hier oder im Ordner darueber).
# Nur bei privatem Image: GHCR_TOKEN bzw. Datei github-token.txt (GitHub-Token nur mit read:packages).
# Optional: SERVER_TYPE (cx23), LOCATION (nbg1, sonst fsn1), DOMAIN (eigene Domain statt sslip.io)
param(
  [Parameter(Position = 0)][string]$Befehl = "",
  [Parameter(Position = 1)][string]$Name = "organizer"
)
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = "https://raw.githubusercontent.com/ThomasCustomSolutions/digitaler-organizer/main/deploy"
$Api = "https://api.hetzner.cloud/v1"
$ServerType = if ($env:SERVER_TYPE) { $env:SERVER_TYPE } else { "cx23" }
$Location = if ($env:LOCATION) { $env:LOCATION } else { "nbg1" }
$KeyFile = Join-Path $HOME ".ssh\id_ed25519"

function Read-Secret([string]$envName, [string]$fileName) {
  $v = [Environment]::GetEnvironmentVariable($envName)
  if ($v) { return $v.Trim() }
  foreach ($dir in @($PSScriptRoot, (Split-Path $PSScriptRoot -Parent))) {
    $f = Join-Path $dir $fileName
    if (Test-Path $f) { return (Get-Content -Raw $f).Trim() }
  }
  return $null
}

$Token = Read-Secret "HCLOUD_TOKEN" "hetzner-token.txt"
if (-not $Token) { Write-Host "Kein Hetzner-Token gefunden (HCLOUD_TOKEN oder hetzner-token.txt)."; exit 1 }
$H = @{ Authorization = "Bearer $Token" }

function Invoke-Hetzner([string]$Method, [string]$Path, $Body = $null) {
  $p = @{ Method = $Method; Uri = "$Api$Path"; Headers = $H; ContentType = "application/json; charset=utf-8" }
  if ($Body) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Depth 6)) }
  Invoke-RestMethod @p
}

function Get-Server { (Invoke-Hetzner GET "/servers?name=$Name").servers | Select-Object -First 1 }
function Get-Url($srv) {
  if ($env:DOMAIN) { "https://$($env:DOMAIN)" } else { "https://" + ($srv.public_net.ipv4.ip -replace '\.', '-') + ".sslip.io" }
}
function Test-App([string]$url) {
  try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "$url/login"; return $r.StatusCode -eq 200 } catch { return $false }
}
function Show-Count {
  $all = (Invoke-Hetzner GET "/servers").servers
  Write-Host "Server im Hetzner-Projekt insgesamt: $(@($all).Count)" $(if (@($all).Count) { "(" + ((@($all) | ForEach-Object { $_.name }) -join ", ") + ")" })
}

function New-CloudInit([string]$ghcrToken) {
  $wc = New-Object Net.WebClient
  $lines = @("#cloud-config", "package_update: true", "packages: [curl, ca-certificates]", "write_files:")
  foreach ($f in @("docker-compose.yml", "Caddyfile", ".env.example", "setup.sh")) {
    $bytes = $wc.DownloadData("$Repo/$f")
    $lines += "  - path: /opt/organizer/$f"
    if ($f -eq "setup.sh") { $lines += "    permissions: '0755'" }
    $lines += "    encoding: b64"
    $lines += "    content: " + [Convert]::ToBase64String($bytes)
  }
  $lines += "runcmd:"
  $lines += "  - curl -fsSL https://get.docker.com | sh"
  if ($ghcrToken) {
    $user = if ($env:GHCR_USER) { $env:GHCR_USER } else { "ThomasCustomSolutions" }
    $lines += "  - echo '$ghcrToken' | docker login ghcr.io -u '$user' --password-stdin"
  }
  $lines += "  - cd /opt/organizer && DOMAIN='$($env:DOMAIN)' ./setup.sh > /var/log/organizer-setup.log 2>&1"
  ($lines -join "`n") + "`n"
}

switch ($Befehl) {
  "up" {
    $srv = Get-Server
    if ($srv) { Write-Host "Server '$Name' gibt es schon: $(Get-Url $srv)"; Show-Count; exit 0 }

    # SSH-Schluessel (fuer 'update' und Fehlersuche) einmalig erzeugen und bei Hetzner hinterlegen
    if (-not (Test-Path "$KeyFile.pub")) {
      New-Item -ItemType Directory -Force (Split-Path $KeyFile) | Out-Null
      & ssh-keygen -q -t ed25519 -f $KeyFile -N '""' -C "organizer-deploy" | Out-Null
    }
    $pub = (Get-Content -Raw "$KeyFile.pub").Trim()
    $keys = (Invoke-Hetzner GET "/ssh_keys").ssh_keys
    $existing = @($keys) | Where-Object { $_.public_key.Trim() -eq $pub } | Select-Object -First 1
    if ($existing) { $keyName = $existing.name }
    else { $keyName = "$Name-key"; Invoke-Hetzner POST "/ssh_keys" @{ name = $keyName; public_key = $pub } | Out-Null }

    $ghcr = Read-Secret "GHCR_TOKEN" "github-token.txt"
    Write-Host "-> Lege Server '$Name' an ($ServerType, $Location, Ubuntu 24.04) ..."
    $res = Invoke-Hetzner POST "/servers" @{
      name = $Name; server_type = $ServerType; location = $Location; image = "ubuntu-24.04"
      user_data = (New-CloudInit $ghcr); ssh_keys = @($keyName); labels = @{ app = "organizer" }
    }
    $url = Get-Url $res.server
    Write-Host "-> Server laeuft, IP $($res.server.public_net.ipv4.ip). Warte auf den Organizer (meist 3-5 Minuten): $url"
    for ($i = 0; $i -lt 120; $i++) {
      if (Test-App $url) { Write-Host ""; Write-Host "FERTIG: $url   (das erste angelegte Konto wird Admin)"; Show-Count; exit 0 }
      Write-Host -NoNewline "."; Start-Sleep 5
    }
    Write-Host ""; Write-Host "Noch nicht erreichbar. Log ansehen: ssh root@$($res.server.public_net.ipv4.ip) cat /var/log/organizer-setup.log"; exit 1
  }
  "status" {
    $srv = Get-Server
    if (-not $srv) { Write-Host "Kein Server '$Name'." ; Show-Count; exit 0 }
    $url = Get-Url $srv
    Write-Host "Server: $Name   Typ: $($srv.server_type.name)   IP: $($srv.public_net.ipv4.ip)   URL: $url"
    if (Test-App $url) { Write-Host "App: laeuft" } else { Write-Host "App: antwortet (noch) nicht" }
    Show-Count
  }
  "update" {
    $srv = Get-Server
    if (-not $srv) { Write-Host "Kein Server '$Name'."; exit 1 }
    & ssh -i $KeyFile -o StrictHostKeyChecking=accept-new "root@$($srv.public_net.ipv4.ip)" "cd /opt/organizer && docker compose pull && docker compose up -d && docker image prune -f"
  }
  "down" {
    $srv = Get-Server
    if (-not $srv) { Write-Host "Kein Server '$Name'."; Show-Count; exit 0 }
    Invoke-Hetzner DELETE "/servers/$($srv.id)" | Out-Null
    $k = (Invoke-Hetzner GET "/ssh_keys?name=$Name-key").ssh_keys | Select-Object -First 1
    if ($k) { Invoke-Hetzner DELETE "/ssh_keys/$($k.id)" | Out-Null }
    Write-Host "Server '$Name' geloescht. Es entstehen keine weiteren Kosten."
    Start-Sleep 3; Show-Count
  }
  default { Get-Content $PSCommandPath -TotalCount 12 | ForEach-Object { $_ -replace '^# ?', '' }; exit 1 }
}
