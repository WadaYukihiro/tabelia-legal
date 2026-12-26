import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { teacherRecipe } from './teacher-recipes.mjs';

const url = 'https://tabelia.app/kit-recipes/v1/insalata-di-ceci';
const page = readFileSync(new URL('../recipes/insalata-di-ceci/index.html',import.meta.url),'utf8');

test('serves the public ingredient and step data to a local file, excluding page metadata', async () => {
  const request = new Request(url,{headers:{Origin:'null',Cookie:'private=1'}});
  const response = await teacherRecipe(request,{fetch:r=>{
    assert.equal(r.url,'https://tabelia.app/recipes/insalata-di-ceci/');
    assert.equal(r.headers.get('cookie'),null);
    return new Response(page);
  }});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('access-control-allow-origin'),'*');
  assert.equal(response.headers.get('access-control-allow-credentials'),null);
  const d=await response.json();
  assert.equal(d.slug,'insalata-di-ceci');
  assert(d.servings>0 && d.ingredients[0].quantity>0 && d.steps[0].stepNumber===1);
  assert.doesNotMatch(JSON.stringify(d), /imageHtml|https?:\/\/|substitutionOptions|supabase|affiliate|<script/i);
});

test('only looks up canonical published recipes', async () => {
  let accessed=false;
  const never={fetch:()=>{accessed=true;}};
  for(const path of [url+'/other',url+'?q=123',url+'%2Fother',url+'.html']){
    assert.equal((await teacherRecipe(new Request(path),never)).status,404);
  }
  assert.equal((await teacherRecipe(new Request(url,{method:'POST'}),never)).status,405);
  assert(!accessed);
  for(const html of ['<title>test</title>',page.replaceAll('insalata-di-ceci','not-the-same')]){
    assert.equal((await teacherRecipe(new Request(url),{fetch:()=>new Response(html)})).status,404);
  }
  const response=await teacherRecipe(new Request(url),{fetch:()=>new Response('unavailable',{status:503})});
  assert.equal(response.status,503);
  assert.equal(await response.text(),'{}');
});
