import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join,extname} from 'node:path';
import {spawn} from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
const files = new Set(['/index.html','/styles.css','/theme.js','/app.js','/model.js','/cloud.js','/cloud-config.js','/pwa.js','/schedule.js','/stays.js','/expenses.js','/expense-form.js','/activities.js','/activity-form.js','/meals.js','/meal-form.js','/shopping.js','/shopping-form.js','/photos.js','/dashboard.js','/balaton.jpg','/trip-sync.js','/trip-navigation.js','/sw.js','/manifest.webmanifest','/icons/icon-192.png','/icons/icon-512.png']);
const types = {'.jpg':'image/jpeg','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};
const server = http.createServer(async (req,res) => {
  try {
    if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405).end();return;}
    let path = new URL(req.url,'http://localhost').pathname;
    if (path === '/') path = '/index.html';
    if (!files.has(path)) {res.writeHead(404).end('Not found');return;}
    const body = await readFile(join(root,path.slice(1)));
    res.writeHead(200,{'Content-Type':types[extname(path)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {res.writeHead(404).end('Not found');}
});
let port = Number(process.env.PORT || 8780);
const firstPort = port;
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
server.on('error', error => {
  if (error.code === 'EADDRINUSE' && port < Math.min(firstPort + 99, 65535)) {port++;server.listen(port,'127.0.0.1');}
  else {console.error(error.message);process.exitCode = 1;}
});
server.on('listening', () => {
  const url = 'http://127.0.0.1:' + port + '/';
  console.log('BANYA: ' + url + '\nLeallitas: Ctrl+C');
  if (process.argv.includes('--open') && process.platform === 'win32') {
    const browser = spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{detached:true,stdio:'ignore',windowsHide:true});
    browser.on('error',() => console.log('Nyisd meg a fenti cimet a bongeszoben.'));
    browser.unref();
  }
});
server.listen(port,'127.0.0.1');

