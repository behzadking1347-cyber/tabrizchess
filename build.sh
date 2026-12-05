#!/usr/bin/env bash
set -euo pipefail
rm -rf dist
mkdir -p dist/public
mkdir -p dist/.well-known
cp index.html styles.css comments.css comments.js comments-config.js app.js embed.html analysis.html analysis.css analysis.js online.html online.css manus-routes.json SECURITY.md dist/
cp public/manus-routes.json dist/public/
cp .well-known/security.txt dist/.well-known/
cp -r admin dist/admin
cp -r vendor dist/vendor
