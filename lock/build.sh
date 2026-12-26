#!/bin/sh
# Vercel build: put the finished site (the gh-pages branch) in public/, without the login's own source files.
set -e
rm -rf public
git clone --depth 1 --branch gh-pages https://github.com/Tanmayd02/F1iQ.git public
cd public
rm -rf .git .nojekyll _headers api lock middleware.js vercel.json package.json
cp ../lock/admin.html admin.html
