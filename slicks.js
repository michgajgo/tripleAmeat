import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

// The three original glTF primitives share exactly the same indices, UVs,
// positions and normals. Keep one casing and switch the sidewall print.
// F1 TYRES PACK 2022 by zordew, CC BY 4.0; see public/tyre-license.txt.
export async function loadSlicks(){
  const loader=new T.TextureLoader()
  const texture=async(url,colour=false)=>{
    const map=await loader.loadAsync(url.href)
    map.flipY=false;map.anisotropy=4
    if(colour)map.colorSpace=T.SRGBColorSpace
    return map
  }
  try{
    const [model,S,M,H,normalMap,roughnessMap]=await Promise.all([
      new GLTFLoader().loadAsync(new URL('./art/slick.glb',import.meta.url).href),
      texture(new URL('./art/slick-soft.webp',import.meta.url),true),
      texture(new URL('./art/slick-medium.webp',import.meta.url),true),
      texture(new URL('./art/slick-hard.webp',import.meta.url),true),
      texture(new URL('./art/slick-normal.webp',import.meta.url)),
      texture(new URL('./art/slick-roughness.webp',import.meta.url))
    ])
    const geometry=model.scene.getObjectByName('Slick').geometry
    const rubber=new T.MeshStandardMaterial({map:M,normalMap,roughnessMap,roughness:1,metalness:0,envMapIntensity:.78})
    return {geometry,rubber,maps:{S,M,H}}
  }catch{
    // An unavailable asset must not prevent a grid start on a poor connection.
    return null
  }
}
