#!/bin/sh
# Use a process-local configuration. Leave global MCP settings unchanged.
set -eu
cli=${CODEX_BIN:-codex}
if ! command -v "$cli" >/dev/null 2>&1 && [ -x /Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex ]; then
  cli=/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex
fi
case "${1:-check}" in
  check) set -- mcp get sketch_tools ;;
  login) set -- mcp login sketch_tools ;;
  studio) set -- 'Use Sketch Tools with the open, approved Sketch project. First check the guide, read the current scene and preview it. Ask which visual to prototype. Use only procedural elements and the project audio. Do not send repository files or recordings. Preview the result and describe the frequency mappings and layers for a native Soundroom implementation.' ;;
  *) echo 'Usage: sh scripts/sketch-tools.sh [check|login|studio]' >&2; exit 2 ;;
esac
exec "$cli" -c 'mcp_servers.sketch_tools.url="https://tools.sketchdesign.club/mcp"' "$@"
