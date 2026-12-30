#!/bin/sh
set -eu

home="https://github.com/VLingott/anderwald-releases/releases"
folder="$HOME/.local/opt/anderwald"
programs="$HOME/.local/bin"
share="${XDG_DATA_HOME:-$HOME/.local/share}"
entry="$share/applications/anderwald.desktop"
icon="$share/icons/hicolor/scalable/apps/anderwald.svg"
libraries="libphonon.so STEAM-AUDIO-LICENSE.txt STEAM-AUDIO-THIRDPARTY.txt"

stop() {
  echo "$1" >&2
  exit 1
}

refresh() {
  if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database -q "$share/applications" 2>/dev/null || true
  fi
}

clear() {
  for file in "$1" $libraries; do rm -f "$HOME/.local/opt/$1/$file"; done
  rm -rf "$HOME/.local/opt/$1/$1-update"
  rmdir "$HOME/.local/opt/$1" 2>/dev/null || true
  if [ -L "$programs/$1" ]; then rm -f "$programs/$1"; fi
  rm -f "$share/applications/$1.desktop" "$share/icons/hicolor/scalable/apps/$1.svg"
}

remove() {
  clear anderwald
  clear ziellos
  refresh
  echo "Anderwald is removed. Your worlds are still in $share/anderwald."
}

fetch() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --proto '=https' "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO- "$1"
  else
    stop "Anderwald needs curl or wget to be downloaded."
  fi
}

install() {
  [ "$(id -u)" -ne 0 ] || stop "Please run this as your own user, without sudo."
  [ "$(uname -s)" = Linux ] && [ "$(uname -m)" = x86_64 ] || stop "There is only a build for Linux on x86_64."
  grep -qm1 '\bavx2\b' /proc/cpuinfo || stop "This processor is too old: Anderwald needs AVX2."
  [ -e /lib64/ld-linux-x86-64.so.2 ] || stop "This system has no glibc in the usual place (Alpine, NixOS). Start Anderwald in an FHS environment such as steam-run or distrobox."

  temporary="$(mktemp -d)"
  trap 'rm -rf "$temporary"' EXIT
  fetch "$home/latest/download/SHA256SUMS" >"$temporary/sums" || stop "The download page cannot be reached."
  line="$(grep -E '^[0-9a-f]{64}  (anderwald|ziellos)-[0-9.]+-linux-x86_64\.tar\.gz$' "$temporary/sums")" || stop "The list of files looks wrong. Nothing was changed."
  package="${line#*  }"
  name="${package%%-*}"
  version="${package#"$name"-}"
  version="${version%-linux-x86_64.tar.gz}"
  echo "Downloading Anderwald $version"
  fetch "$home/download/v$version/$package" >"$temporary/$package" || stop "The download failed. Nothing was changed."
  (cd "$temporary" && echo "$line" | sha256sum -c - >/dev/null 2>&1) || stop "The download is damaged. Nothing was changed."
  tar -xzf "$temporary/$package" -C "$temporary"

  missing="$(ldd "$temporary/$name-$version-linux-x86_64/$name" 2>&1 | grep 'not found' || true)"
  case "$missing" in
    *GLIBC*) stop "This system is too old: Anderwald needs glibc 2.35 or later (Ubuntu 22.04, Debian 12, Fedora 36)." ;;
    *libasound*) stop "The sound library ALSA is missing. Install the package alsa-lib (or libasound2) and run this again." ;;
    ?*) stop "Something is missing on this system: $missing" ;;
  esac

  mkdir -p "$folder" "$programs" "${entry%/*}" "${icon%/*}"
  rm -rf "$folder/anderwald-update"
  mv "$temporary/$name-$version-linux-x86_64/$name" "$temporary/program"
  mv "$temporary/program" "$temporary/$name-$version-linux-x86_64/anderwald"
  for file in $libraries anderwald; do
    cp "$temporary/$name-$version-linux-x86_64/$file" "$folder/$file.new"
    mv -f "$folder/$file.new" "$folder/$file"
  done
  chmod +x "$folder/anderwald"
  if [ ! -e "$programs/anderwald" ] || [ -L "$programs/anderwald" ]; then ln -sfn "$folder/anderwald" "$programs/anderwald"; fi
  fetch "https://some.engineer/favicon.svg" >"$icon.new" && mv -f "$icon.new" "$icon" || rm -f "$icon.new"
  cat >"$entry" <<END
[Desktop Entry]
Type=Application
Name=Anderwald
Comment=Survival and adventure in a living voxel world
Exec="$folder/anderwald"
Icon=anderwald
Categories=Game;AdventureGame;
StartupWMClass=$name
Terminal=false
END
  clear ziellos
  refresh
  echo "Anderwald $version is installed. You find it in the menu of your desktop."
}

case "${1:-}" in
  "") install ;;
  --remove) remove ;;
  *) stop "usage: install.sh [--remove]" ;;
esac
