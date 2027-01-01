// Run against the assembled site after worker/review-pages.cjs.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = process.argv[2] || '.';
const read = route => fs.readFileSync(path.join(root,route,'index.html'),'utf8');
const catalogs = ['en/recipes','uk/recipes','it/ricette','fr/recettes','es/recetas'];
const cuisines = ['italian','french','spanish','japanese'];
const links = (html,pattern) => Array.from(html.matchAll(pattern),match=>match[1]);
const categories = html=>links(html,/<a class="(?:course|region)-card" href="([^"]+)"/g);
const dishes = html=>links(html,/<a class="recipe-card" href="([^"]+)"/g);
let count = 0;
for (const folder of catalogs) {
  const base = '/'+folder+'/';
  for (const key of ['',...cuisines]) {
    const suffix = key ? key+'/' : '';
    const route = base+suffix;
    const jp = read('/recipes/'+suffix);
    const html = read(route);
    const visible = html.split('<template data-search-index>')[0];
    assert(visible.includes('id="recipe-results" hidden'),route);
    assert(!visible.includes('data-catalog-item='),route);
    assert.equal(visible.includes('id="hub-seasonal"'),jp.includes('id="hub-seasonal"'),route);
    let cursor = 0;
    for (const section of ['recipe-hub-hero','hub-discovery',...(!key?['cuisine-grid']:[]),'hub-principles',
      ...(!key?['hub-hodie','hub-saved']:[]),'hub-notes',...(key?['course-grid','region-grid','feature-grid','hub-main-dishes']:[]),'chef-intro','app-cta']) {
      cursor = visible.indexOf('"'+section+'"',cursor);
      assert(cursor>=0,route+' missing or out of order: '+section);
    }
    assert((visible.match(/class="note-card"/g)||[]).length>=3,route);
    assert.equal(links(visible,/class="feature-card" href="([^"]+)"/g).length,links(jp,/class="feature-card" href="([^"]+)"/g).length,route);
    const local = new Set(links(html,/data-catalog-item="([^"]+)"/g));
    assert.equal(local.size,Number(html.match(/class="recipe-hub-stat"><strong>(\d+)/)[1]),route);
    assert.deepEqual(categories(html),categories(jp).map(url=>url.replace('/recipes/',base)),route);
    for(const url of [route,...categories(html),...(!key?[base+'hodie/']:[])]) {
      const page = read(url);
      const sub = url.slice(base.length);
      assert(page.includes('rel="canonical" href="https://tabelia.app'+url+'"'),url);
      const picker = page.match(/<details class="language-switcher">[\s\S]*?<\/details>/)[0];
      for(const dir of ['recipes',...catalogs])assert(picker.includes('href="/'+dir+'/'+sub+'"'),url+' → '+dir);
      if(url!==route && key) {
        const expected = dishes(read('/recipes/'+sub)).map(href=>href.split('/')[2]).filter(slug=>local.has(slug));
        const actual = dishes(page).map(href=>href.slice(base.length,-1));
        assert.deepEqual(actual.sort(),expected.sort(),url);
      }
      count++;
    }
  }
}
console.log('Checked '+count+' recipe directories across five editions.');
