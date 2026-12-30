param([ValidateRange(1,65535)][int]$Port = 8780, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$assets = @{
  '/' = 'index.html'
  '/index.html' = 'index.html'
  '/styles.css' = 'styles.css'
  '/theme.js' = 'theme.js'
  '/app.js' = 'app.js'
  '/model.js' = 'model.js'
  '/cloud.js' = 'cloud.js'
  '/cloud-config.js' = 'cloud-config.js'
  '/pwa.js' = 'pwa.js'
  '/schedule.js' = 'schedule.js'
  '/stays.js' = 'stays.js'
  '/expenses.js' = 'expenses.js'
  '/expense-form.js' = 'expense-form.js'
  '/activities.js' = 'activities.js'
  '/activity-form.js' = 'activity-form.js'
  '/meals.js' = 'meals.js'
  '/meal-form.js' = 'meal-form.js'
  '/shopping.js' = 'shopping.js'
  '/shopping-form.js' = 'shopping-form.js'
  '/photos.js' = 'photos.js'
  '/dashboard.js' = 'dashboard.js'
  '/balaton.jpg' = 'balaton.jpg'
  '/trip-sync.js' = 'trip-sync.js'
  '/trip-navigation.js' = 'trip-navigation.js'
  '/sw.js' = 'sw.js'
  '/manifest.webmanifest' = 'manifest.webmanifest'
  '/icons/icon-192.png' = 'icons/icon-192.png'
  '/icons/icon-512.png' = 'icons/icon-512.png'
}
$types = @{
  '.html' = 'text/html; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'
  '.webmanifest' = 'application/manifest+json'
  '.jpg' = 'image/jpeg'
  '.png' = 'image/png'
}
$requestedPort = $Port
$listener = $null
for ($candidatePort = $requestedPort; $candidatePort -le [Math]::Min(65535, $requestedPort + 99); $candidatePort++) {
  $candidate = New-Object System.Net.Sockets.TcpListener ([System.Net.IPAddress]::Loopback), $candidatePort
  try {
    $candidate.Start()
    $listener = $candidate
    $Port = $candidatePort
    break
  } catch {
    $candidate.Stop()
    Write-Host "A(z) $candidatePort port nem elerheto, a kovetkezo portot probalom." -ForegroundColor Yellow
  }
}
if ($null -eq $listener) {
  Write-Host "Nem talalhato szabad port a(z) $requestedPort porttol kezdve." -ForegroundColor Red
  exit 1
}
$url = "http://127.0.0.1:$Port/"
Write-Host ""
Write-Host "BANYA fut: $url" -ForegroundColor Green
Write-Host "Hagyd nyitva ezt az ablakot, amig hasznalod az alkalmazast."
Write-Host "Leallitas: Ctrl+C"
if (-not $NoBrowser) {
  try { Start-Process $url } catch { Write-Host "Nyisd meg a fenti cimet a bongeszoben." }
}
try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $client.ReceiveTimeout = 4000
      $client.SendTimeout = 4000
      $stream = $client.GetStream()
      $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
      $line = $reader.ReadLine()
      if (-not $line) { continue }
      for ($i = 0; $i -lt 100; $i++) {
        $header = $reader.ReadLine()
        if ([string]::IsNullOrEmpty($header)) { break }
      }
      $method = ''
      $status = '400 Bad Request'
      $contentType = 'text/plain; charset=utf-8'
      [byte[]]$body = [Text.Encoding]::UTF8.GetBytes('Bad request')
      if ($line -match '^(GET|HEAD) ([^ ]+) HTTP/1\.[01]$') {
        $method = $Matches[1]
        $path = ($Matches[2] -split '\?',2)[0]
        if ($assets.ContainsKey($path)) {
          $file = Join-Path $root $assets[$path]
          if (Test-Path -LiteralPath $file -PathType Leaf) {
            $body = [IO.File]::ReadAllBytes($file)
            $contentType = $types[[IO.Path]::GetExtension($file)]
            $status = '200 OK'
          } else {
            $status = '404 Not Found'
            $body = [Text.Encoding]::UTF8.GetBytes('Not found')
          }
        } else {
          $status = '404 Not Found'
          $body = [Text.Encoding]::UTF8.GetBytes('Not found')
        }
      }
      $response = "HTTP/1.1 $status`r`nContent-Type: $contentType`r`nContent-Length: $($body.Length)`r`nCache-Control: no-cache`r`nX-Content-Type-Options: nosniff`r`nConnection: close`r`n`r`n"
      $bytes = [Text.Encoding]::ASCII.GetBytes($response)
      $stream.Write($bytes, 0, $bytes.Length)
      if ($method -ne 'HEAD') { $stream.Write($body, 0, $body.Length) }
      $stream.Flush()
    } catch {
      # A closed browser connection should not stop the server.
    } finally { $client.Close() }
  }
} finally { $listener.Stop() }



