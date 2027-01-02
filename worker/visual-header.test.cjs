'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { currentRecipeMenu, editionFlagReferences } = require('./visual-header.cjs');

test('archive overlay keeps current counts and palette without changing reviewed edition navigation', () => {
  const menu = '<details class="recipe-menu"><summary>Recipes</summary><span style="background:var(--cuisine-Italian-ribbon)">879</span></details>';
  const current = '<header>' + menu + '<a href="/articles/">Articles</a></header>';
  const reviewed = '<header><details class="language-switcher">six editions</details><details class="recipe-menu">861</details><a href="/features/">Features</a></header>';
  const result = currentRecipeMenu(current, reviewed);
  assert(result.includes(menu));
  assert(!result.includes('861'));
  assert(result.includes('six editions'));
  assert(result.includes('href="/features/"'));
  assert.throws(() => currentRecipeMenu('', reviewed), /Missing/);
  assert.throws(() => currentRecipeMenu(current, '<header/>'), /Missing/);
});

test('all six edition flags reference the generated theme and missing declarations stop the build', () => {
  const names = ['white', 'jpRed', 'itGreen', 'itRed', 'usRed', 'usBlue', 'gbBlue', 'gbRed', 'frBlue', 'frRed', 'esRed', 'esYellow'];
  const css = ':root{' + names.map(n => '--edition-flag-' + n + ':#123456;').join('') + '}';
  const refs = editionFlagReferences(css);
  assert.equal(Object.keys(refs).length, names.length);
  for (const name of names) assert.equal(refs[name], 'var(--edition-flag-' + name + ')');
  assert.throws(() => editionFlagReferences(''), /regenerate the Japanese site/);
  assert.throws(() => editionFlagReferences(css.replace('--edition-flag-frRed:', '--other:')), /frRed/);
});

test('final-output validation rejects an archive count or a literal SVG color', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { execFileSync } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'visual-output-'));
  const names = ['white', 'jpRed', 'itGreen', 'itRed', 'usRed', 'usBlue', 'gbBlue', 'gbRed', 'frBlue', 'frRed', 'esRed', 'esYellow'];
  const page = '<link href="/discovery.css"><span class="recipe-menu-total">1品</span><svg class="language-flag"><rect fill="var(--edition-flag-white)"/></svg>';
  const file = path.join(root, 'recipes/example/index.html');
  const run = () => execFileSync(process.execPath, [path.join(__dirname, 'check-visual-output.cjs'), root], { stdio: 'pipe' });
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(path.join(root, 'discovery.css'), ':root{' + names.map(n => '--edition-flag-' + n + ':#123456;').join('') + '}');
    fs.writeFileSync(path.join(root, 'recipes/search-index.json'), JSON.stringify([{ slug: 'example' }]));
    fs.writeFileSync(file, page);
    assert.doesNotThrow(run);
    fs.writeFileSync(file, page.replace('1品', '861品'));
    assert.throws(run);
    fs.writeFileSync(file, page.replace('var(--edition-flag-white)', '#123456'));
    assert.throws(run);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
