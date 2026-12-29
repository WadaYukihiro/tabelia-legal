import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { deliveryResponse, variantKey } from './media.mjs';
import worker from './index.js';

const path = 'learn-images/articles/sample/meal.webp';
const query = 'width=720&resize=contain&quality=72';
const root = 'https://tabelia.app/img/';
const url = root + path + '?' + query;
const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;
const data = new Map();
let reads, upstream, env;
const ctx = { waitUntil() {} };
const request = (method = 'GET', accept = 'image/webp', src = url) =>
  worker.fetch(new Request(src, {method, headers: {Accept:accept}}), env, ctx);
beforeEach(() => {
  reads = []; upstream = []; data.clear();
  globalThis.caches = { default: {
    match(r) { return data.get(r.url)?.clone(); },
    put(r, response) { data.set(r.url, response); }
  }};
  globalThis.fetch = async src => {
    upstream.push(src);
    return new Response('old', {headers:{'Content-Type':'image/webp'}});
  };
  env = { ASSETS:{fetch:()=>new Response('static')}, MEDIA_DELIVERY:{get: async key => {
    reads.push(key);
    return {body:new Response('new').body,size:3,httpMetadata:{contentType:key.endsWith('.png')?'image/png':'image/webp'}};
  }}};
});
afterEach(() => {globalThis.fetch=originalFetch;globalThis.caches=originalCaches;});
test('mobile format selects WebP without Accept and stays separate from PNG on rollback', async () => {
  env.MEDIA_SOURCE = 'r2-first';
  for (const width of [160,240,320,480,640,800,1024]) {
    const src = url.replace('width=720', 'width=' + width);
    const webp = await request('GET', '*/*', src + '&format=webp');
    assert.equal(webp.headers.get('Content-Type'), 'image/webp');
    const png = await request('GET', 'image/webp;q=0, */*', src);
    assert.equal(png.headers.get('Content-Type'), 'image/png');
    assert.equal(reads.at(-2), 'public/v1/' + path + '/' + query.replace('720',width) + '.webp');
  }
  assert.equal(upstream.length, 0);
  delete env.MEDIA_SOURCE;
  const fallback = await request('GET','*/*',url + '&format=webp');
  assert.equal(await fallback.text(),'old');
  assert.ok(upstream[0].endsWith(path + '?' + query));
});
test('a stalled R2 lookup falls back and discards any late stream', async () => {
  let finish;
  const bucket = { get: () => new Promise(resolve => { finish = resolve; }) };
  assert.equal(await deliveryResponse(bucket,'image.png',5),null);
  let cancelled = false;
  const body = new ReadableStream({ cancel() { cancelled = true; } });
  finish({body, size:1, httpMetadata:{contentType:'image/png'}});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(cancelled,true);
});
test('disabled by default, old URL and old cache are preserved across rollback', async () => {
  assert.equal(await (await request()).text(), 'old');
  assert.deepEqual(reads, []);
  assert.equal(upstream.length,1);
  assert.ok(upstream[0].endsWith('/render/image/public/' + path + '?' + query));
  env.MEDIA_SOURCE = 'r2-first';
  assert.equal(await (await request()).text(),'new');
  assert.equal(await (await request()).text(),'new');
  assert.deepEqual(reads,['public/v1/' + path + '/' + query + '.webp']);
  delete env.MEDIA_SOURCE;
  assert.equal(await (await request()).text(),'old');
  assert.equal(upstream.length,1);
});
test('GET WebP and HEAD PNG use different variants and keep Vary; static assets bypass storage', async () => {
  env.MEDIA_SOURCE='r2-first';
  const get = await request();
  assert.equal(get.headers.get('Vary'),'Accept');
  assert.equal(get.headers.get('Content-Type'),'image/webp');
  const head=await request('HEAD','*/*');
  assert.equal(head.headers.get('Content-Type'),'image/png');
  assert.equal(head.body,null);
  assert.equal(reads[1],'public/v1/' + path + '/' + query + '.png');
  assert.equal(await (await request('GET','*/*','https://tabelia.app/')).text(),'static');
  assert.equal(upstream.length,0);
});
test('R2 error, missing object, mismatched MIME type and unbound bucket fall back safely', async () => {
  env.MEDIA_SOURCE='r2-first';
  for (const get of [async()=>{throw Error('down')},async()=>null,async()=>({body:'wrong',size:5,httpMetadata:{contentType:'text/html'}})]) {
    data.clear(); env.MEDIA_DELIVERY={get};
    const response = await request();
    assert.equal(await response.text(),'old');
    assert.equal(response.headers.get('Cache-Control'),'public, max-age=60');
  }
  delete env.MEDIA_DELIVERY;
  assert.equal(await (await request()).text(),'old');
  assert.equal(upstream.length,4);
});
test('rejects unapproved buckets and methods and does not cache upstream failures', async () => {
  env.MEDIA_SOURCE='r2-first';
  assert.equal((await request('GET','*/*',root+'drafts/secret.jpg?'+query)).status,404);
  assert.equal((await request('PUT')).status,405);
  assert.deepEqual(reads,[]);
  env.MEDIA_DELIVERY.get=async()=>null;
  globalThis.fetch=async()=>new Response('error',{status:400});
  assert.equal((await request()).status,404);
  assert.equal(data.size,0);
  for (const bad of ['../recipe-images/a.png','recipe-images/%2e%2e/a.png','drafts/x.png']) {
    assert.equal(variantKey(bad,new URLSearchParams(query),true),null);
  }
});

test('a body timeout cancels the pending read before returning the fallback signal', async () => {
  let cancelled = false;
  const body = new ReadableStream({ cancel() { cancelled = true; } });
  const get = () => ({body, size:3, httpMetadata:{contentType:'image/webp'}});
  assert.equal(await deliveryResponse({get},'test.webp',5),null);
  assert.equal(cancelled,true);
});
test('stream errors and lengths outside the declared size never cache broken bodies', async () => {
  env.MEDIA_SOURCE = 'r2-first';
  for (const size of [2,4,0,8388609,'bad',3]) {
    data.clear();
    const body = size === 3 ? new ReadableStream({start(c){c.error(Error('broken'));}}) : new Response('new').body;
    env.MEDIA_DELIVERY.get = () => ({body,size,httpMetadata:{contentType:'image/webp'}});
    assert.equal(await (await request()).text(),'old');
    assert.equal(await (await request()).text(),'old');
  }
  assert.equal(upstream.length,6);
});
test('the browser rechecks within a minute while the Worker can reuse verified delivery data', async () => {
  env.MEDIA_SOURCE = 'r2-first';
  for (const method of ['GET','GET','HEAD']) {
    assert.equal((await request(method)).headers.get('cache-control'),'public, max-age=60');
  }
  assert.equal(data.values().next().value.headers.get('cache-control'),'public, max-age=604800');
  assert.equal(reads.length,1);
  delete env.MEDIA_SOURCE;
  assert.equal((await request()).headers.get('cache-control'),'public, max-age=604800');
});
