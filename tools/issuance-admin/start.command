#!/bin/zsh
cd -- "${0:A:h}" || exit 1
if ! command -v node >/dev/null 2>&1; then
  export PATH="$HOME/.volta/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
fi
# Finder/Terminal may not inherit the interactive shell's nvm PATH.
if ! command -v node >/dev/null 2>&1; then
  for node_bin in "$HOME"/.nvm/versions/node/*/bin/node(NOn); do
    if "$node_bin" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)' 2>/dev/null; then
      export PATH="${node_bin:h}:$PATH"
      break
    fi
  done
fi
if ! command -v node >/dev/null 2>&1; then
  print '未找到 Node.js，请安装 Node.js 18 或更新版本。'
  read '?按回车关闭…'
  exit 1
fi
node server.cjs
if [[ $? -ne 0 ]]; then
  read '?启动未完成，按回车关闭…'
fi
