import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const read = name => readFile(new URL('../'+name, import.meta.url), 'utf8');
const source = await read('theme.js');

function boot(initial = null, blocked = false) {
  const values = new Map(initial === null ? [] : [['banya-theme', initial]]);
  const root = {dataset:{}};
  const meta = {setAttribute(name,value){this[name]=value;}};
  const toggle = {setAttribute(name,value){this[name]=value;}, addEventListener(name,fn){this[name]=fn;}};
  const handlers = {};
  runInNewContext(source, {
    document: {
      documentElement: root,
      querySelector: selector => selector === '#theme-toggle' ? toggle : meta,
      addEventListener: (name,fn) => {handlers[name]=fn;}
    },
    window: {addEventListener: (name,fn) => {handlers[name]=fn;}},
    localStorage: {
      getItem(key){if(blocked) throw Error('blocked');return values.get(key) ?? null;},
      setItem(key,value){if(blocked) throw Error('blocked');values.set(key,value);}
    }
  });
  return {root,meta,toggle,values,handlers,ready:()=>handlers.DOMContentLoaded()};
}

test('existing light theme is the default; stored dark is applied before page render', () => {
  for (const [value,expected] of [[null,'light'],['wrong','light'],['light','light'],['dark','dark']]) {
    const {root,meta,toggle,ready}=boot(value);
    assert.equal(root.dataset.theme,expected);
    assert.equal(meta.content,expected==='dark'?'#111d1a':'#174d46');
    ready();
    assert.equal(toggle['aria-checked'],String(expected==='dark'));
  }
});

test('switch updates the whole document, browser chrome, accessibility and persistence', () => {
  const app=boot(); app.ready(); app.toggle.click();
  assert.equal(app.root.dataset.theme,'dark');
  assert.equal(app.toggle['aria-checked'],'true');
  assert.equal(app.meta.content,'#111d1a');
  assert.equal(boot(app.values.get('banya-theme')).root.dataset.theme,'dark');
  app.toggle.click();
  assert.equal(app.root.dataset.theme,'light');
  assert.equal(app.values.get('banya-theme'),'light');
});

test('switch still works when storage is denied, and syncs other tabs without writing back', () => {
  const app=boot(null,true); app.ready(); app.toggle.click();
  assert.equal(app.root.dataset.theme,'dark');
  assert.equal(app.values.size,0);
  app.handlers.storage({key:'other',newValue:'light'});
  assert.equal(app.root.dataset.theme,'dark');
  app.handlers.storage({key:'banya-theme',newValue:'light'});
  assert.equal(app.toggle['aria-checked'],'false');
});

test('theme loads before CSS and switch remains outside the dynamic view',async () => {
  const html=await read('index.html');
  assert.ok(html.indexOf('src="./theme.js"') < html.indexOf('href="./styles.css"'));
  assert.match(html, /id="theme-toggle"[^>]+role="switch"[^>]+aria-checked="false"/);
  assert.ok(html.indexOf('id="theme-toggle"') < html.indexOf('id="view"'));
  assert.match(await read('styles.css'), /:root\[data-theme=dark\]/);
});
