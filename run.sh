#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

if [[ ! -f .env ]]; then
    echo "Error: .env no encontrado en $ROOT" >&2
    echo "Copia .env.example y configura ADMIN_* + SESSION_SECRET." >&2
    exit 1
fi

if ! command -v node >/dev/null 2>&1; then
    echo "Error: node no está instalado o no está en PATH." >&2
    exit 1
fi

if [[ ! -d node_modules ]]; then
    echo "Instalando dependencias..."
    npm install
fi

echo "Compilando Game Radar..."
npm run build

PORT="$(grep -E '^PORT=' .env 2>/dev/null | cut -d= -f2- | tr -d '[:space:]"' || true)"
PORT="${PORT:-3011}"

echo "Iniciando Game Radar en puerto ${PORT}..."
exec node server/index.js
