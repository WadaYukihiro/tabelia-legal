'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { editionFlagReferences } = require('./visual-header.cjs');
const root = process.argv[2] || '.';
const css = fs.readFileSync(path.join(root, 'discovery.css'), 'utf8');
editionFlagReferences(css);
const rows = JSON.parse(fs.readFileSync(path.join(root, 'recipes/search-index.json'), 'utf8'));
for (const { slug } of rows) {
  const html = fs.readFileSync(path.join(root, 'recipes', slug, 'index.html'), 'utf8');
  const total = html.match(/class="recipe-menu-total">(\d+)品</)?.[1];
  assert.equal(Number(total), rows.length, slug + ': stale Japanese recipe menu');
  assert(html.includes('href="/discovery.css"'), slug + ': missing shared stylesheet');
  for (const svg of html.matchAll(/<svg\b[^>]*class="(?:region-map|language-flag)"[^>]*>[\s\S]*?<\/svg>/g)) {
    for (const [, color] of svg[0].matchAll(/\b(?:fill|stroke)="([^"]+)"/g)) {
      const variable = color.match(/^var\((--(?:region-map|edition-flag)-[\w-]+)\)$/)?.[1];
      assert(variable && css.includes(variable + ':'), slug + ': undeclared or literal SVG color ' + color);
    }
  }
}
console.log('Checked final visual references and current menu counts for ' + rows.length + ' Japanese recipes.');
