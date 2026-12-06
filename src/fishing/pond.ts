import { Box3, Vector3, type Mesh } from 'three'
import type { Island } from '../world/Island'

/**
 * The pond as a place (task 42), set up from the baked water with no re-bake: its surface becomes the `fishing`
 * hotspot, and the `fishing` view stands at the end of the little dock, looking out over the water. Returns what
 * the pointer can pick. Run before the island first moves (its group is still at rest, so local = world).
 */
export function addPond(island: Island): Mesh[] {
  const pond = island.water.find((m) => m.name.startsWith('Water_Pond') || m.parent?.name.startsWith('Water_Pond'))
  if (!pond) return []
  island.group.updateMatrixWorld(true)
  const box = new Box3().setFromObject(pond)
  const centre = box.getCenter(new Vector3())
  const r = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2
  pond.userData.hotspot = 'fishing'
  island.hotspots.set('fishing', { id: 'fishing', meshes: [pond], materials: [], center: centre.clone().setY(box.max.y) })
  // the dock leaves the pond towards (+0.6, +0.55) in Blender's plan (blender/lib/props.py extras), three's (x, -z)
  const dock = new Vector3(0.6, 0, -0.55).normalize()
  island.views.set('fishing', {
    pos: centre.clone().addScaledVector(dock, r * 2.05).setY(box.max.y + 3.1),
    look: centre.clone().addScaledVector(dock, -r * 0.2).setY(box.max.y),
  })
  return [pond]
}
