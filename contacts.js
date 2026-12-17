import R from '@dimforge/rapier3d-compat'

// Local coordinates point into the wall (+X) and along its tangent (+Z).
export async function createContacts(dt){
  await R.init()
  const origin={x:0,y:0,z:0},velocity={...origin}
  const world=new R.World(origin)
  world.timestep=dt
  world.integrationParameters.maxCcdSubsteps=4
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true))
  world.createCollider(R.ColliderDesc.cuboid(.9,.4,2).setFriction(0).setRestitution(0),body)
  // Separate contact pairs keep cached manifold coefficients material-specific.
  for(const [type,friction,bounce] of [[0,.48,.08],[1,.16,.16],[2,.94,.02]]){
    world.createCollider(R.ColliderDesc.cuboid(1,2,10)
      .setTranslation(1.9,type*6,0).setFriction(friction).setRestitution(bounce))
  }
  return {
    resolve(normal,tangent,type){
      origin.y=type*6
      body.setTranslation(origin,true)
      velocity.x=normal;velocity.z=tangent
      body.setLinvel(velocity,true)
      world.step()
      return body.linvel().z
    },
    free(){world.free()}
  }
}
