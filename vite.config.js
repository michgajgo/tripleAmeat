import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {dirname,resolve} from 'node:path'

// A restored preview can have older, unversioned modules in a mobile cache.
// Share one revision across the entry scripts and their local imports (touch
// also runs in the HTML). Published chunks already have content hashes.
function previewModules(){
  const revision=`?race=${Date.now().toString(36)}`
  let root
  return {
    name:'race-preview-modules',apply:'serve',enforce:'pre',
    configResolved(config){root=config.root},
    transformIndexHtml(html){
      return html.replace(/((?:src|href)="\/[\w-]+\.(?:js|css))"/g,`$1${revision}"`)
    },
    resolveId(source,importer){
      if(importer&&dirname(importer)===root&&/^\.\/[\w-]+\.js$/.test(source)){
        return resolve(root,source)+revision
      }
    }
  }
}

export default {
  build:{rollupOptions:{output:{
    manualChunks(id){
      if(id.includes('/@dimforge/'))return 'physics'
      if(id.includes('/loaders/GLTFLoader.js'))return 'bodywork'
      if(id.includes('/node_modules/three/'))return 'three'
    }
  }}},

  base: './',
  plugins: [previewModules(),{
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
  server: { allowedHosts: true, headers: { 'Cache-Control': 'no-store' } },
  optimizeDeps: { include: [
    'three','three/addons/utils/BufferGeometryUtils.js','three/addons/loaders/HDRLoader.js',
    'three/addons/geometries/RoundedBoxGeometry.js','three/addons/loaders/GLTFLoader.js',
    '@dimforge/rapier3d-compat','mqtt','peerjs'
  ] }
}
