# KIM for Windows. The page of an invitation gives a line that runs this:
#   $kim='<code>'; irm https://id18030104.github.io/kim/i.ps1 | iex
# It asks for no rights, changes no PATH, and puts everything in ~\.kim:
# KIM, and Node.js when this computer has none (22 or later). Each file is
# compared with the fingerprint written here before anything of it runs.
# To take it all out: ~\.kim\app\kim uninstall

& {
  param([string]$code)
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue' # with it, Windows PowerShell downloads ten times slower
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $fr = (Get-UICulture).TwoLetterISOLanguageName -eq 'fr'
  if ($env:KIM_LANG) { $fr = $env:KIM_LANG -eq 'fr' }
  $e = [char]233
  function Say($en, $french) { if ($fr) { Write-Host "  $french" } else { Write-Host "  $en" } }

  $site = 'https://id18030104.github.io/kim/'
  $version = '1.0.0-draft.2.20261223101022'
  $kim = Join-Path $env:USERPROFILE '.kim'
  $own = Join-Path $kim 'node\node.exe'
  $new = Join-Path $kim ('new-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'

  function Get-Whole($url, $sum, $to) {
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $to
    if ((Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash -ne $sum) { Remove-Item -LiteralPath $to -Force; throw "$url : not the file that was expected" }
  }
  function Test-Node($file) {
    if (-not $file -or -not (Test-Path -LiteralPath $file)) { return $false }
    try { $v = & $file -p 'process.versions.node' 2>$null } catch { return $false }
    return ($v -match '^(\d+)\.') -and ([int]$Matches[1] -ge 22)
  }

  # What the page gave: letters, digits and addresses. Anything else is not of KIM.
  if ($code -and $code -notmatch '^[0-9A-Za-z-]{8,60}@[0-9A-Fa-fudp.:,\[\]]{3,440}$') { Say 'This is not an invitation of KIM.' "Ceci n'est pas une invitation de KIM."; return }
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
        try {
          New-Item -ItemType Directory -Force -Path (Split-Path $own) | Out-Null
          [IO.Compression.ZipFileExtensions]::ExtractToFile($all.GetEntry("$name/node.exe"), $own, $true)
        } finally { $all.Dispose() }
        $node = $own
        if (-not (Test-Node $node)) { throw 'Node.js does not start on this computer.' }
      }
      $tgz = Join-Path $new 'kim.tgz'
      Get-Whole "$($site)kim-01f53322acbb.tgz" '01f53322acbb4e5cab1fd1e3abb3d23885d3515f6d813a1d19eacfc8e8e400cd' $tgz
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
  else {
    # The short word, when it is ours.
    $word = Get-Command kim -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($word -and (Select-String -LiteralPath $word.Source -SimpleMatch 'Written by KIM.' -Quiet)) { $word = 'kim' } else { $word = '~/.kim/app/kim' }
    Write-Host ''
    Say "Now type:  $word <e-mail address of somebody>" "Tape maintenant :  $word <adresse e-mail de quelqu'un>"
  }
} $kim
