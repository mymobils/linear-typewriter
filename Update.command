#!/bin/bash
set -eu
cd "$(dirname "$0")"
vault=$(osascript -e 'POSIX path of (choose folder with prompt "Выберите папку хранилища Obsidian")')
dest="${vault%/}/.obsidian/plugins/linear-typewriter"
if [[ ! -d "$dest" ]]; then echo "Не найдена папка $dest"; exit 1; fi
files=(main.js styles.css manifest.json)
for f in "${files[@]}"; do
  [[ -s "./$f" && -f "$dest/$f" && ! -L "$dest/$f" ]] || { echo "Проверьте файл $f"; exit 1; }
done
backup=$(mktemp -d "$HOME/Linear-Typewriter-backup.XXXXXX")
echo "Резервная копия: $backup"
for f in "${files[@]}"; do cp "$dest/$f" "$backup/"; done
for f in "${files[@]}"; do cp "./$f" "$dest/$f"; cmp "./$f" "$dest/$f"; done
echo 'Linear Typewriter обновлён. Перезапустите Obsidian.'
