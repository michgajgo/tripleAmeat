export default {
  base: './',
  server: { allowedHosts: true },
  optimizeDeps: { include: ['three', 'three/addons/utils/BufferGeometryUtils.js','three/addons/loaders/HDRLoader.js'] }
}
