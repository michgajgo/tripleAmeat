// Local static build only. No network binding, project root or repository access.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'

const root=fileURLToPath(new URL('../dist/',import.meta.url))
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json',
  '.wasm':'application/wasm','.webp':'image/webp','.glb':'model/gltf-binary','.woff2':'font/woff2',
  '.woff':'font/woff','.svg':'image/svg+xml','.png':'image/png','.txt':'text/plain','.ico':'image/x-icon'}
const server=createServer(async(req,res)=>{
  try{
    if(!['HEAD','GET'].includes(req.method)){res.writeHead(405);res.end();return}
    const p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)
    if(p==='/'||p==='/tripleAmeat'){res.writeHead(302,{Location:'/tripleAmeat/'});res.end();return}
    if(!p.startsWith('/tripleAmeat/'))throw Error()
    const name=p.slice('/tripleAmeat/'.length)||'index.html'
    if(name.split('/').some(part=>!part||part.startsWith('.')||/[\\:\0]/.test(part)))throw Error()
    const type=types[path.extname(name)]
    const body=await readFile(path.join(root,name))
    res.writeHead(200,{'Content-Type':type||'application/octet-stream','Content-Length':body.length,'Cache-Control':'no-cache'})
    res.end(req.method==='HEAD'?undefined:body)
  }catch{res.writeHead(404);res.end()}
})
server.once('error',err=>{console.error(err.message);process.exitCode=1})
server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>{
  console.log('TRIPLE A   http://127.0.0.1:'+server.address().port+'/tripleAmeat/')
  console.log('Press Ctrl+C to stop the local server.')
})