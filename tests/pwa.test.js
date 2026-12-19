import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const scope = 'https://juhasztamasnak.github.io/BANYA/';

async function worker(site = scope) {
  const handlers = {}, assets = [], removed = [], matches = [];
  let claimed = false, activated = false;
  const old = 'banya-shell:' + site + ':0.2.0';
  const other = 'gymtime-shell-0.5.0';
  const cache = {
    addAll: async requests => { assets.push(...requests.map(r => r.url)); },
    match: async path => { matches.push(path); return 'cached-shell'; }
  };
  runInNewContext(await read('sw.js'), {
    URL, Request, Set,
    self: {
      registration: {scope:site},
      addEventListener: (name, callback) => handlers[name] = callback,
      clients: {claim: async () => {claimed = true;}},
      skipWaiting: async () => {activated = true;}
    },
    caches: {
      open: async () => cache, keys: async () => [old, other,'banya-shell:'+site+':0.4.0'],
      delete: async key => removed.push(key)
    },
    fetch: async () => 'network'
  });
  const lifecycle = async (name, data) => {
    let task;
    handlers[name]({data, waitUntil:p => task=p});
    await task;
  };
  const fetchEvent = async (url, opts={}) => {
    let result;
    handlers.fetch({
      request: {url, method: 'GET', mode:'cors', headers:new Headers(), ...opts},
      respondWith:p => result=p
    });
    return await result;
  };
  return {assets,removed,matches,lifecycle,fetchEvent,claimed:()=>claimed,activated:()=>activated};
}

test('manifest, icon, shell and version are consistent and relative to GitHub Pages subpath', async () => {
  const manifest = JSON.parse(await read('manifest.webmanifest'));
  const pkg = JSON.parse(await read('package.json'));
  const html = await read('index.html');
  assert.equal(manifest.display,'standalone');
  for (const key of ['start_url','scope','id']) assert.equal(new URL(manifest[key],scope).href,scope);
  for(const size of ['192x192','512x512']) {
    const icon = manifest.icons.find(i=>i.sizes===size);
    assert.ok(icon); await access(new URL(icon.src,root));
  }
  assert.ok(html.includes('v'+pkg.version));
  assert.ok((await read('sw.js')).includes("VERSION = '"+pkg.version+"'"));
  const w = await worker();
  await w.lifecycle('install');
  assert.ok(w.assets.includes(scope+'index.html'));
  for (const url of w.assets) {
    assert.ok(url.startsWith(scope));
    await access(new URL(url.slice(scope.length),root));
  }
  for(const filename of [...html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map(m=>m[1])) {
    assert.ok(w.assets.includes(scope+filename), filename);
  }
});

test('worker caches only public shell, ignores API and unrelated same-origin apps', async () => {
  const w = await worker();
  assert.equal(await w.fetchEvent(scope,{mode:'navigate'}),'cached-shell');
  assert.equal(await w.fetchEvent(scope+'?code=test',{mode:'navigate'}),'cached-shell');
  assert.equal(await w.fetchEvent(scope+'app.js'),'cached-shell');
  assert.equal(await w.fetchEvent(scope+'app.js?secret=1'),undefined);
  assert.equal(await w.fetchEvent(scope+'app.js',{headers:new Headers({authorization:'Bearer token'})}),undefined);
  assert.equal(await w.fetchEvent('https://project.supabase.co/rest/v1/rpc/banya_list_trips',{method:'POST'}),undefined);
  assert.equal(await w.fetchEvent('https://project.supabase.co/auth/v1/user'),undefined);
  assert.equal(await w.fetchEvent('https://juhasztamasnak.github.io/GymTime/app.js'),undefined);
  assert.deepEqual(w.matches,[scope+'index.html',scope+'index.html',scope+'app.js']);
});

test('activation removes only older caches for this scope; update waits for explicit message', async () => {
  const w = await worker();
  await w.lifecycle('install');
  assert.equal(w.activated(),false);
  await w.lifecycle('message',{type:'OTHER'}); assert.equal(w.activated(),false);
  await w.lifecycle('message',{type:'BANYA_ACTIVATE_UPDATE'}); assert.equal(w.activated(),true);
  await w.lifecycle('activate');
  assert.deepEqual(w.removed,['banya-shell:'+scope+':0.2.0','banya-shell:'+scope+':0.4.0']);
  assert.equal(w.claimed(),true);
});

test('local development never uses a stale cache', async () => {
  const local = 'http://127.0.0.1:8780/';
  const w = await worker(local);
  await w.lifecycle('install');
  assert.equal(w.assets.length,0);
  assert.equal(await w.fetchEvent(local,{mode:'navigate'}),undefined);
  assert.equal(await w.fetchEvent(local+'app.js'),undefined);
});

