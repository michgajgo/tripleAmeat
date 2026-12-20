import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'

export default {
  build:{rollupOptions:{output:{
    manualChunks(id){
      if(id.includes('/@dimforge/'))return 'physics'
      if(id.includes('/loaders/GLTFLoader.js'))return 'bodywork'
      if(id.includes('/node_modules/three/'))return 'three'
    }
  }}},

  base: './',
  plugins: [{
    name:'asset-cache',apply:'build',
    generateBundle(_,bundle){
      const files=Object.keys(bundle).filter(k=>k.startsWith('assets/')).sort()
      const hash=createHash('sha256').update(JSON.stringify(files))
      for(const file of readdirSync('public').filter(f=>f.endsWith('.webp')).sort()){
        files.push(file);hash.update(readFileSync('public/'+file))
      }
      const header=`const BUILD_ID='${hash.digest('hex').slice(0,16)}',BUILD_FILES=${JSON.stringify(files)}\n`
      this.emitFile({type:'asset',fileName:'asset-cache.js',source:header+readFileSync('asset-worker.js','utf8')})
    }
  },{
    name: 'pages-share-links',
    transformIndexHtml(html) {
      return process.env.GITHUB_ACTIONS === 'true'
        ? html.replaceAll('https://tripleameat.baze.cloud/', 'https://michgajgo.github.io/tripleAmeat/')
        : html
    }
  }],
  // Preview modules keep their filenames between edits. Avoid mixing old
  // exports with the new race code when a phone reopens a suspended tab.
  server: { allowedHosts: true, headers: { 'Cache-Control': 'no-store' } },
  optimizeDeps: { include: ['three', 'three/addons/utils/BufferGeometryUtils.js','three/addons/loaders/HDRLoader.js'] }
}
