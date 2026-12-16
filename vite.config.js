export default {
  base: './',
  plugins: [{
    name: 'pages-share-links',
    transformIndexHtml(html) {
      return process.env.GITHUB_ACTIONS === 'true'
        ? html.replaceAll('https://tripleameat-app.baze.cloud/', 'https://michgajgo.github.io/tripleAmeat/')
        : html
    }
  }],
  server: { allowedHosts: true },
  optimizeDeps: { include: ['three', 'three/addons/utils/BufferGeometryUtils.js','three/addons/loaders/HDRLoader.js'] }
}
