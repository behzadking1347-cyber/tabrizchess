#!/usr/bin/env bash
set -euo pipefail
rm -rf dist
mkdir -p dist/public
cp index.html styles.css app.js embed.html analysis.html analysis.css analysis.js manus-routes.json dist/
cp public/manus-routes.json dist/public/
cp -r admin dist/admin
cp -r vendor dist/vendor
