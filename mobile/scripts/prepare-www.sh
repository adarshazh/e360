#!/bin/sh
# Stamp the build number and copy the current chapters into the app. Usage: prepare-www.sh <build number>
set -e
cd "$(dirname "$0")/../.."
W=mobile/www
cp lessons.js search.json refs.json $W/data/
cp lessons/*.json $W/data/lessons/
echo "window.E360_BUILD = $1;" > $W/build.js
