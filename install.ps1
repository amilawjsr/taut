# Installs Taut on Windows, in PowerShell:
#   irm https://raw.githubusercontent.com/amilawjsr/taut/main/install.ps1 | iex
# It uses what you have: Node 20 or newer, or else Python. It never asks for administrator rights.
& {
  $ErrorActionPreference = 'Stop'
  $repo = 'amilawjsr/taut'
  function Has($n) { [bool](Get-Command $n -ErrorAction SilentlyContinue) }
  function Must($what) { if ($LASTEXITCODE -ne 0) { throw "$what could not install Taut. Its message is above." } }

  # The Homebrew formula changes only after a release is out, so its version always exists.
  $version = $env:TAUT_VERSION
  if (!$version) { $version = [regex]::Match((Invoke-RestMethod "https://raw.githubusercontent.com/$repo/main/Formula/taut.rb"), '/releases/download/v([^/]+)/').Groups[1].Value }
  if (!$version) { throw 'Could not find the current version. Check your connection and try again.' }
  $base = if ($env:TAUT_BASE) { $env:TAUT_BASE } else { "https://github.com/$repo/releases/download/v$version" }
  $npmFile = "$base/taut-studio-$version.tgz"
  $pyFile = "$base/taut_studio-$($version -replace '-beta\.', 'b' -replace '-alpha\.', 'a' -replace '-rc\.', 'rc')-py3-none-any.whl"
  $py = @('python', 'py') | Where-Object { (Has $_) -and $(try { & $_ -c 'import sys; print(sys.version_info >= (3, 9))' 2>$null } catch { '' }) -eq 'True' } | Select-Object -First 1

  if ((Has 'npm.cmd') -and (Has 'node') -and [int](node -p 'parseInt(process.versions.node)') -ge 20) {
    Write-Host "Installing Taut $version with npm"
    npm.cmd install -g --no-audit --no-fund --loglevel=error $npmFile; Must 'npm'
  } elseif (Has 'uv') { Write-Host "Installing Taut $version with uv"; uv tool install --force $pyFile; Must 'uv'
  } elseif (Has 'pipx') { Write-Host "Installing Taut $version with pipx"; pipx install --force $pyFile; Must 'pipx'
  } elseif ($py) { Write-Host "Installing Taut $version with pip"; & $py -m pip install --user --upgrade --disable-pip-version-check $pyFile; Must 'pip'
  } else { throw 'Taut needs Node 20 or newer, or Python 3.9 or newer. Install one, then run this again. Node: https://nodejs.org' }

  if (Has 'taut') { Write-Host "`nDone. Type: taut" }
  else { Write-Host "`nDone. Open a new terminal and type: taut"; if ($py) { Write-Host "If it is not found, type: $py -m taut_studio" } }
}
