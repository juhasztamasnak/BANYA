import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

test('both local launchers allow all application modules', async () => {
  const app = await readFile(new URL('../app.js',import.meta.url),'utf8');
  const modules = [...app.matchAll(/from '\.\/([^']+)'/g)].map(match=>match[1]);
  for (const server of ['server.js','server-windows.ps1']) {
    const source=await readFile(new URL('../'+server,import.meta.url),'utf8');
    for (const path of [...modules,'theme.js','pwa.js','sw.js','manifest.webmanifest']) assert.ok(source.includes("'/"+path+"'"),server+' must serve '+path);
  }
});

test('server delivers public cloud modules with JavaScript MIME type', {timeout:15000}, async (t) => {
  const child=spawn(process.execPath,['server.js'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'28780'},stdio:['ignore','pipe','pipe']});
  t.after(()=>child.kill());
  const base=await new Promise((resolve,reject)=>{
    child.stdout.on('data',data=>{
      const match=String(data).match(/http:\/\/127\.0\.0\.1:\d+\//);
      if(match)resolve(match[0]);
    });
    child.on('error',reject);
    child.on('exit',code=>reject(new Error('Server exited: '+code)));
  });
  for (const path of ['theme.js','app.js','model.js','cloud.js','cloud-config.js','pwa.js','schedule.js','stays.js','expenses.js','expense-form.js','activities.js','activity-form.js','meals.js','meal-form.js','shopping.js','shopping-form.js','trip-navigation.js','sw.js']) {
    const res=await fetch(base+path);
    assert.equal(res.status,200,path);
    assert.match(res.headers.get('content-type'),/javascript/);
    await res.text();
  }
  assert.equal((await fetch(base+'supabase/sprint2.sql')).status,404);
});

