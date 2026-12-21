// Local HTTPS staging. No public network path can enable the refusal simulator.
import {createServer} from 'node:https';
import {execFileSync} from 'node:child_process';
import {join,resolve,extname,sep} from 'node:path';
import {readFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createHash,X509Certificate} from 'node:crypto';

export const hash = data => createHash('sha256').update(data).digest('hex');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
  '.json':'application/json','.png':'image/png','.wasm':'application/wasm','.ogg':'audio/ogg',
  '.mp3':'audio/mpeg','.ico':'image/x-icon','.bin':'application/octet-stream'};
const base = '/bookwormdutch/';
export async function serve(oldRoot,newRoot,{refuse=()=>null}={}) {
  const folder=mkdtempSync(join(tmpdir(),'bw-https-'));
  const key=join(folder,'key.pem'),cert=join(folder,'cert.pem');
  execFileSync('openssl',['req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
    '-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1',
    '-keyout',key,'-out',cert],{stdio:'ignore'});
  const publicKey = new X509Certificate(readFileSync(cert)).publicKey.export({format:'der',type:'spki'});
  const spki=createHash('sha256').update(publicKey).digest('base64');
  const trace=[], state={current:!oldRoot,rev:0};
  const server=createServer({key:readFileSync(key),cert:readFileSync(cert)},(req,res)=>{
    const pathname = new URL(req.url,'https://localhost').pathname;
    const relative=pathname.startsWith(base)?pathname.slice(base.length):pathname.slice(1);
    const file=relative.endsWith('/')||!relative ? relative+'index.html':relative;
    const dirs=(state.current?[newRoot,oldRoot]:[oldRoot]).filter(Boolean).map(d=>resolve(d));
    const filename=dirs.map(dir=>resolve(dir,file)).find((p,i)=>p.startsWith(dirs[i]+sep)&&existsSync(p));
    const range=req.headers.range, ifRange=req.headers['if-range'];
    const entry={path:pathname,current:state.current,range,ifRange,ifNoneMatch:req.headers['if-none-match']};
    trace.push(entry);
    function finish(code,body,headers={}) {
      Object.assign(entry,{code,bytes:body.length,etag:headers.ETag,modified:headers['Last-Modified'],
        contentRange:headers['Content-Range'],sha256:hash(body)});
      res.writeHead(code,{...(code===304?{}:{'Content-Length':body.length}),'Cache-Control':'no-store',...headers});
      res.end(body);
    }
    const error=refuse(pathname,entry);
    if(error) return finish(error.code,Buffer.from('<html>Even wachten</html>'),
      {'Content-Type':'text/html',...(error.retry?{'Retry-After':error.retry}:{})});
    if(!filename) return finish(404,Buffer.from('Not found'));
    const bytes=readFileSync(filename);
    const etag='"'+hash(bytes).slice(0,20)+'-'+state.rev+'"';
    const modified=new Date(Date.UTC(2026,10,1+state.rev)).toUTCString();
    const headers={'Content-Type':types[extname(file)]??'application/octet-stream',
      ETag:etag,'Last-Modified':modified,'Accept-Ranges':'bytes',
      'Cache-Control':'no-cache'};
    if (req.headers['if-none-match']===etag && !range) return finish(304,Buffer.alloc(0),headers);
    if (range && (!ifRange || ifRange===etag || ifRange===modified)) {
      const match=/^bytes=(\d+)-(\d*)$/.exec(range);
      const start=Number(match?.[1]),end=Math.min(match?.[2]?Number(match[2]):bytes.length-1,bytes.length-1);
      if (!match||start>end) return finish(416,Buffer.alloc(0),{'Content-Range':'bytes */'+bytes.length});
      return finish(206,bytes.subarray(start,end+1),{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+bytes.length});
    }
    finish(200,bytes,headers);
  });
  rmSync(folder,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {spki,url:'https://127.0.0.1:'+server.address().port+base,state,trace,
    close(){server.closeAllConnections();server.close();}};
}
