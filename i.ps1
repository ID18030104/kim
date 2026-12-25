# KIM for Windows. The page of an invitation gives a line that runs this:
#   $kim='<code>'; irm https://id18030104.github.io/kim/i.ps1 | iex
# It asks for no rights, changes no PATH, and puts everything in ~\.kim:
# KIM, and Node.js when this computer has none, or one with known holes. Each file is
# compared with the fingerprint written here before anything of it runs.
# To take it all out: ~\.kim\app\kim uninstall

& {
  param([string]$code)
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue' # with it, Windows PowerShell downloads ten times slower
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $fr = $env:KIM_LANG -eq 'fr'
  $e = [char]233
  function Say($en, $french) { if ($fr) { Write-Host "  $french" } else { Write-Host "  $en" } }

  $site = 'https://id18030104.github.io/kim/'
  $version = '1.0.0-draft.3.20261225084531'
  $kim = Join-Path $env:USERPROFILE '.kim'
  $own = Join-Path $kim 'node\node.exe'
  $new = Join-Path $kim ('new-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'

  function Get-Whole($url, $sum, $to) {
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $to
    # Not Get-FileHash: it is missing in a Windows PowerShell that was started from PowerShell 7.
    $bytes = [IO.File]::OpenRead($to)
    try { $is = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($bytes)).Replace('-', '') } finally { $bytes.Dispose() }
    if ($is -ne $sum) { Remove-Item -LiteralPath $to -Force; throw "$url : not the file that was expected" }
  }
  # The lines of Node.js that still get corrections, each from its last one. A line from after them is believed.
  $lines = '22.24.0 24.24.0 26.15.1'.Split(' ') | ForEach-Object { [version]$_ }
  function Test-Node($file) {
    if (-not $file -or -not (Test-Path -LiteralPath $file)) { return $false }
    try { $v = & $file -p 'process.versions.node' 2>$null } catch { return $false }
    if ($v -notmatch '^\d+\.\d+\.\d+$') { return $false }
    $v = [version]$v
    foreach ($l in $lines) { if ($l.Major -eq $v.Major) { return $v -ge $l } }
    return $v.Major -gt $lines[-1].Major
  }

  # What the page gave: letters, digits and addresses. Anything else is not of KIM.
  if ($code -and $code -notmatch '^[0-9A-Za-z][0-9A-Za-z-]{7,59}@[0-9A-Fa-fudp.:,\[\]]{3,440}$') { Say 'This is not an invitation of KIM.' "Ceci n'est pas une invitation de KIM."; return }
  if (-not (Test-Path -LiteralPath $tar)) { Say 'KIM needs Windows 10 (2018) or later.' 'KIM demande Windows 10 (2018) ou plus.'; return }

  try {
    Write-Host ''
    $node = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
    if (-not (Test-Node $node)) { $node = $own }
    $there = ''
    try { $there = (Get-Content -Raw -LiteralPath (Join-Path $kim 'app\current.json') | ConvertFrom-Json).version } catch { }
    $ready = ($there -eq $version) -and (Test-Path -LiteralPath (Join-Path $kim 'app\kim.mjs')) -and (Test-Node $node)

    if (-not $ready) {
      Say 'KIM is being set up. A minute at most.' "KIM s'installe. Une minute au plus."
      New-Item -ItemType Directory -Force -Path $new | Out-Null
      if (-not (Test-Node $node)) {
        $arm = ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') -or ($env:PROCESSOR_ARCHITEW6432 -eq 'ARM64')
        $name = if ($arm) { 'node-v24.24.0-win-arm64' } else { 'node-v24.24.0-win-x64' }
        $sum = if ($arm) { 'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f' } else { '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc' }
        $zip = Join-Path $new 'node.zip'
        Get-Whole "https://nodejs.org/dist/v24.24.0/$name.zip" $sum $zip
        # One file of it is enough.
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $all = [IO.Compression.ZipFile]::OpenRead($zip)
        try { [IO.Compression.ZipFileExtensions]::ExtractToFile($all.GetEntry("$name/node.exe"), (Join-Path $new 'node.exe'), $true) } finally { $all.Dispose() }
        if (-not (Test-Node (Join-Path $new 'node.exe'))) { throw 'Node.js does not start on this computer.' }
        New-Item -ItemType Directory -Force -Path (Split-Path $own) | Out-Null
        # The one before may be running: Windows lets it be moved aside, and KIM sweeps it later.
        if (Test-Path -LiteralPath $own) { Move-Item -LiteralPath $own -Destination (Join-Path (Split-Path $own) ('old-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))) }
        Move-Item -LiteralPath (Join-Path $new 'node.exe') -Destination $own
        $node = $own
      }
      $tgz = Join-Path $new 'kim.tgz'
      Get-Whole "$($site)kim-0caca1719739.tgz" '0caca171973977a1979dc4911120d8bcafb770b4ae33d6b300fc8481598b55b1' $tgz
      & $tar -xzf $tgz -C $new
      if ($LASTEXITCODE -ne 0) { throw 'The package could not be opened.' }
      & $node (Join-Path $new 'package\cli.mjs') install --brief
      if ($LASTEXITCODE -ne 0) { return }
    }
  } catch {
    Say "KIM could not be set up: $($_.Exception.Message)" "KIM n'a pas pu s'installer : $($_.Exception.Message)"
    return
  } finally {
    if (Test-Path -LiteralPath $new) { Remove-Item -LiteralPath $new -Recurse -Force -ErrorAction SilentlyContinue }
  }
  if ($code) { & $node (Join-Path $kim 'app\kim.mjs') join $code }
  else { & $node (Join-Path $kim 'app\kim.mjs') window }
} $kim
# This window stays open: the next line that is pasted in it must not find this invitation again.
Remove-Variable kim -ErrorAction Ignore
