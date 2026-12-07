import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',webmanifest:'application/manifest+json',png:'image/png',json:'application/json; charset=utf-8'};
const app=new URL('./',import.meta.url);
const port=Number(process.env.PORT||4173);
createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const relative=path==='/'?'index.html':path.slice(1);
  if(!/^(?:index\.html|manifest\.webmanifest|service-worker\.js|(?:css|js|assets|integration)\/[a-z0-9./-]+)$/.test(relative)||relative.includes('..')) {
    res.writeHead(404).end();return;
  }
  try {
    const body=await readFile(fileURLToPath(new URL(relative,app)));
    res.writeHead(200,{'Content-Type':types[relative.split('.').at(-1)]??'application/octet-stream'});
    res.end(body);
  } catch {res.writeHead(404).end();}
}).listen(port,'127.0.0.1',()=>console.log('http://localhost:'+port));
