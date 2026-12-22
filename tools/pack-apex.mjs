// Offline only: npm i --prefix /tmp/gltf @gltf-transform/cli@4.5.1
// NODE_PATH=/tmp/gltf/node_modules node tools/pack-apex.mjs
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {NodeIO}=require('@gltf-transform/core')
const {EXTMeshoptCompression}=require('@gltf-transform/extensions')
const {MeshoptEncoder}=require('meshoptimizer')
await MeshoptEncoder.ready
const io=new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({'meshopt.encoder':MeshoptEncoder})
const file='art/formula-apex.glb',doc=await io.read(file)
// Encode original vertex streams. Position quantization would move the hubs.
doc.createExtension(EXTMeshoptCompression).setRequired(true)
await io.write(file,doc)
