#!/bin/sh
# KIM for macOS and Linux. The page of an invitation gives a line that runs this:
#   curl -fsSL https://id18030104.github.io/kim/i.sh | sh -s '<code>'
# It asks for no rights, changes no profile, and puts everything in ~/.kim:
# KIM, and Node.js when this computer has none, or one with known holes. Each file is
# compared with the fingerprint written here before anything of it runs.
# To take it all out: ~/.kim/app/kim uninstall
# Only what every sh has, and the tools of macOS too: its grep counts to 255.

main() {
  set -eu
  code=${1-}
  kim="$HOME/.kim"
  own="$kim/node/node"
  case "${KIM_LANG-}" in fr*) fr=1 ;; *) fr= ;; esac
  say() { if [ -n "$fr" ]; then printf '  %s\n' "$2"; else printf '  %s\n' "$1"; fi; }
  stop() { say "KIM could not be set up: $1" "KIM n'a pas pu s'installer : $1"; exit 1; }
  sum() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }
  whole() { curl -fsSL "$1" -o "$3" || stop "$1"; [ "$(sum "$3")" = "$2" ] || stop "$1: not the file that was expected"; }
  # The lines of Node.js that still get corrections, each from its last one. A line from after them is believed.
  good() {
    [ -n "$1" ] && [ -x "$1" ] && "$1" -e '
      var cut = function (x) { return x.split(".").map(Number); };
      var v = cut(process.versions.node), all = "22.24.0 24.24.0 26.15.1".split(" ").map(cut);
      var l = all.filter(function (x) { return x[0] === v[0]; })[0];
      var after = l ? v[1] - l[1] || v[2] - l[2] : v[0] - all[all.length - 1][0] - 1;
      process.exit(v.length === 3 && v.every(isFinite) && after >= 0 ? 0 : 1);' >/dev/null 2>&1
  }

  # What the page gave: letters, digits and addresses. Anything else is not of KIM.
  case $code in
    '') ;;
    *[!]0-9A-Za-z@.:,[-]* | *@*@* | -* | @* | *@) bad=1 ;;
    *@*) [ ${#code} -le 501 ] || bad=1 ;;
    *) bad=1 ;;
  esac
  if [ -n "${bad-}" ]; then say 'This is not an invitation of KIM.' "Ceci n'est pas une invitation de KIM."; exit 1; fi
  [ "$(id -u)" != 0 ] || stop 'not as root: KIM is for one person'

  printf '\n'
  node=$(command -v node 2>/dev/null || true)
  good "$node" || node=$own
  if ! { good "$node" && [ -f "$kim/app/kim" ] && grep -q '"version": "1.0.0-draft.3.20261225084531"' "$kim/app/current.json" 2>/dev/null; }; then
    say 'KIM is being set up. A minute at most.' "KIM s'installe. Une minute au plus."
    mask=$(umask)
    umask 077
    mkdir -p "$kim"
    new=$(mktemp -d "$kim/new-XXXXXX")
    trap 'rm -rf "$new"' EXIT INT TERM
    if ! good "$node"; then
      case "$(uname -s)-$(uname -m)" in
        Darwin-arm64) name=darwin-arm64; is=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14 ;;
        Darwin-x86_64) name=darwin-x64; is=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272 ;;
        Linux-x86_64) name=linux-x64; is=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937 ;;
        Linux-aarch64 | Linux-arm64) name=linux-arm64; is=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8 ;;
        *) stop "it needs Node.js 24.24.0 or later (https://nodejs.org), and there is none to bring for $(uname -sm)" ;;
      esac
      whole "https://nodejs.org/dist/v24.24.0/node-v24.24.0-$name.tar.gz" "$is" "$new/node.tgz"
      # One file of it is enough.
      tar -xzf "$new/node.tgz" -C "$new" "node-v24.24.0-$name/bin/node"
      good "$new/node-v24.24.0-$name/bin/node" || stop 'Node.js does not start on this computer (https://nodejs.org)'
      mkdir -p "$kim/node"
      mv -f "$new/node-v24.24.0-$name/bin/node" "$own"
      node=$own
    fi
    whole "https://id18030104.github.io/kim/kim-0caca1719739.tgz" 0caca171973977a1979dc4911120d8bcafb770b4ae33d6b300fc8481598b55b1 "$new/kim.tgz"
    tar -xzf "$new/kim.tgz" -C "$new"
    "$node" "$new/package/cli.mjs" install --brief </dev/null || exit 1
    rm -rf "$new"
    trap - EXIT INT TERM
    umask "$mask" # what their agent makes from here on is as they are used to
  fi
  # Our own standard input is this text: the person is at the terminal.
  if [ -r /dev/tty ] && (: </dev/tty) 2>/dev/null; then exec </dev/tty; else exec </dev/null; fi
  if [ -z "$code" ]; then exec "$node" "$kim/app/kim.mjs" window; else exec "$node" "$kim/app/kim.mjs" join "$code"; fi
}
# Called once it is here to its last line: a download that was cut runs nothing.
main "$@"
