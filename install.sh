#!/bin/sh
# Installs Taut on a Mac or Linux:
#   curl -fsSL https://raw.githubusercontent.com/amilawjsr/taut/main/install.sh | sh
# It uses what you have: Node 20 or newer, or else Python. It never asks for sudo.
set -eu
repo=amilawjsr/taut bin="$HOME/.local/bin"
has() { command -v "$1" >/dev/null 2>&1; }
say() { printf '%s\n' "$*"; }

if [ -z "${TAUT_BASE:-}" ] && has brew && brew list --formula taut >/dev/null 2>&1; then
  say "Taut is here from Homebrew, so it is updated there."
  brew update --quiet && brew upgrade taut; say "Done. Type: taut"; exit 0
fi

# The Homebrew formula changes only after a release is out, so its version always exists.
version="${TAUT_VERSION:-$(curl -fsSL "https://raw.githubusercontent.com/$repo/main/Formula/taut.rb" | sed -n 's|.*/releases/download/v\([^/]*\)/.*|\1|p' | head -n 1)}"
[ -n "$version" ] || { say "Could not find the current version. Check your connection and try again."; exit 1; }
base="${TAUT_BASE:-https://github.com/$repo/releases/download/v$version}"
npm_file="$base/taut-studio-$version.tgz"
py_file="$base/taut_studio-$(printf %s "$version" | sed 's/-beta\./b/; s/-alpha\./a/; s/-rc\./rc/')-py3-none-any.whl"

if has npm && has node && [ "$(node -p 'parseInt(process.versions.node)')" -ge 20 ]; then
  say "Installing Taut $version with npm"
  dir="$(npm prefix -g)"
  if [ -w "$dir/lib/node_modules" ] || { [ ! -e "$dir/lib" ] && [ -w "$dir" ]; }; then bin="$dir/bin"; npm install -g --no-audit --no-fund --loglevel=error "$npm_file"
  else npm install -g --no-audit --no-fund --loglevel=error --prefix "$HOME/.local" "$npm_file"; fi
elif has uv; then say "Installing Taut $version with uv"; bin="$(uv tool dir --bin)"; uv tool install --force "$py_file"
elif has pipx; then say "Installing Taut $version with pipx"; bin="$(pipx environment --value PIPX_BIN_DIR)"; pipx install --force "$py_file"
elif has python3 && python3 -c 'import sys, venv, ensurepip; sys.exit(sys.version_info < (3, 9))' 2>/dev/null; then
  say "Installing Taut $version with Python"
  home="$HOME/.local/share/taut-studio"
  python3 -m venv "$home"; "$home/bin/python" -m pip install --quiet --disable-pip-version-check --upgrade "$py_file"
  mkdir -p "$bin"; ln -sf "$home/bin/taut" "$bin/taut"
else say "Taut needs Node 20 or newer, or Python 3.9 or newer. Install one, then run this again. Node: https://nodejs.org"; exit 1; fi

say ""
if [ "$(command -v taut || true)" = "$bin/taut" ]; then say "Done. Type: taut"
elif has taut; then say "Done, but another Taut comes first: $(command -v taut)"; say "Remove that one, or type: $bin/taut"
else say "Done. Type: $bin/taut"; say "To type only taut, add this line to your shell profile, then open a new terminal:"; say "  export PATH=\"$bin:\$PATH\""; fi
