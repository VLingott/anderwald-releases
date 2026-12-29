#!/bin/sh
set -eu

home="https://github.com/VLingott/ziellos-releases/releases"
folder="$HOME/.local/opt/ziellos"
programs="$HOME/.local/bin"
share="${XDG_DATA_HOME:-$HOME/.local/share}"
entry="$share/applications/ziellos.desktop"
icon="$share/icons/hicolor/scalable/apps/ziellos.svg"
files="ziellos libphonon.so STEAM-AUDIO-LICENSE.txt STEAM-AUDIO-THIRDPARTY.txt"

stop() {
  echo "$1" >&2
  exit 1
}

refresh() {
  if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database -q "$share/applications" 2>/dev/null || true
  fi
}

remove() {
  for file in $files; do rm -f "$folder/$file"; done
  rm -rf "$folder/ziellos-update"
  rmdir "$folder" 2>/dev/null || true
  if [ -L "$programs/ziellos" ]; then rm -f "$programs/ziellos"; fi
  rm -f "$entry" "$icon"
  refresh
  echo "Ziellos is removed. Your worlds are still in $share/ziellos."
}

fetch() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --proto '=https' "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO- "$1"
  else
    stop "Ziellos needs curl or wget to be downloaded."
  fi
}

install() {
  [ "$(id -u)" -ne 0 ] || stop "Please run this as your own user, without sudo."
  [ "$(uname -s)" = Linux ] && [ "$(uname -m)" = x86_64 ] || stop "There is only a build for Linux on x86_64."
  grep -qm1 '\bavx2\b' /proc/cpuinfo || stop "This processor is too old: Ziellos needs AVX2."
  [ -e /lib64/ld-linux-x86-64.so.2 ] || stop "This system has no glibc in the usual place (Alpine, NixOS). Start Ziellos in an FHS environment such as steam-run or distrobox."

  temporary="$(mktemp -d)"
  trap 'rm -rf "$temporary"' EXIT
  fetch "$home/latest/download/SHA256SUMS" >"$temporary/sums" || stop "The download page cannot be reached."
  line="$(grep -E '^[0-9a-f]{64}  ziellos-[0-9.]+-linux-x86_64\.tar\.gz$' "$temporary/sums")" || stop "The list of files looks wrong. Nothing was changed."
  package="${line#*  }"
  version="${package#ziellos-}"
  version="${version%-linux-x86_64.tar.gz}"
  echo "Downloading Ziellos $version"
  fetch "$home/download/v$version/$package" >"$temporary/$package" || stop "The download failed. Nothing was changed."
  (cd "$temporary" && echo "$line" | sha256sum -c - >/dev/null 2>&1) || stop "The download is damaged. Nothing was changed."
  tar -xzf "$temporary/$package" -C "$temporary"

  missing="$(ldd "$temporary/ziellos-$version-linux-x86_64/ziellos" 2>&1 | grep 'not found' || true)"
  case "$missing" in
    *GLIBC*) stop "This system is too old: Ziellos needs glibc 2.35 or later (Ubuntu 22.04, Debian 12, Fedora 36)." ;;
    *libasound*) stop "The sound library ALSA is missing. Install the package alsa-lib (or libasound2) and run this again." ;;
    ?*) stop "Something is missing on this system: $missing" ;;
  esac

  mkdir -p "$folder" "$programs" "${entry%/*}" "${icon%/*}"
  rm -rf "$folder/ziellos-update"
  for file in $files; do
    cp "$temporary/ziellos-$version-linux-x86_64/$file" "$folder/$file.new"
    mv -f "$folder/$file.new" "$folder/$file"
  done
  chmod +x "$folder/ziellos"
  if [ ! -e "$programs/ziellos" ] || [ -L "$programs/ziellos" ]; then ln -sfn "$folder/ziellos" "$programs/ziellos"; fi
  cat >"$icon" <<'END'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#f1b07a" d="M0 0h16v16H0z"/><path fill="#1f2a4a" d="M3 2h10v4h-2v2H9v2H7v2h6v2H3v-4h2V8h2V6h2V4H3z"/></svg>
END
  cat >"$entry" <<END
[Desktop Entry]
Type=Application
Name=Ziellos
Comment=Survival and adventure in a living voxel world
Exec="$folder/ziellos"
Icon=ziellos
Categories=Game;AdventureGame;
StartupWMClass=ziellos
Terminal=false
END
  refresh
  echo "Ziellos $version is installed. You find it in the menu of your desktop."
}

case "${1:-}" in
  "") install ;;
  --remove) remove ;;
  *) stop "usage: install.sh [--remove]" ;;
esac
