import * as T from 'three'
import { batchRigid, box, cylinder, donut, group, oval, sign, stone } from './models.ts'
import { DECK_Y, ENTRY_Z, GUEST_Z, LANE_X, QUEUE_GAP, QUEUE_LIMIT } from './routes.ts'

const shoreZ = 11.65
const deckWidth = 9.84
const deckDepth = 11.5
const deckCenter = 1.15
const palette = {
  wood: 0xad7554,
  sand: 0xf0cd91,
  stone: 0xe7d8b2,
  grass: 0x86b871,
  mint: 0x3e7668,
  cream: 0xffe6b7,
  coral: 0xe88886,
}
const greens = [0x49845d, 0x619c67, 0x86b46a, 0xafca75]

export function createPier(scene: T.Scene,mintBay=false) {
  const scenery = group(scene)
  const water = new T.Mesh(new T.PlaneGeometry(90, 90), new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, shore: { value: shoreZ } },
    vertexShader: `
      varying vec2 world;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        world = p.xz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 world;
      uniform float time;
      uniform float shore;
      void main() {
        float nearest = shore + .10 * sin(world.x * .75);
        float depth = max(0., world.y - nearest);
        vec3 blue = mix(vec3(.20,.64,.59), vec3(.035,.31,.40), smoothstep(.1,10.,depth));
        float waves = sin(world.y * 3.6 + sin(world.x * .9) * 2.2 - time * 1.1);
        float shimmer = smoothstep(.83,1.,waves) * smoothstep(.07,.84,sin(world.x * 2.4 - world.y * .68 - time * .48));
        float foam = 1. - smoothstep(.07,.36,abs(depth - .34 - sin(world.y * 1.2 - time) * .11));
        gl_FragColor = vec4(blue + shimmer * .085 + foam * .095, 1.);
        #include <colorspace_fragment>
      }`,
  }))
  water.rotation.x = -Math.PI / 2
  water.position.y = -.47
  scene.add(water)

  box(scenery, palette.sand, 0, -.31, shoreZ - 20, 72, .28, 40)
  box(scenery, palette.grass, 0, -.10, 5.95 - 20, 72, .17, 40)
  box(scenery, palette.stone, 0, -.11, 8.86, 72, .22, 4.65)
  for (let i = 0; i < 80; i++) {
    const x = (i - 39.5) * .59
    const edge = shoreZ + Math.sin(x * .75) * .1
    box(scenery, i % 3 === 0 ? 0xdfbb87 : palette.stone, x, -.19, edge - .19, .57, .23, .43)
    box(scenery, i % 3 === 0 ? 0xe9cea0 : 0xe4c99c, x, .003, 8.96, .57, .008, .053)
  }

  box(scenery, palette.wood, 0, -.01, deckCenter, deckWidth, .30, deckDepth)
  const tones = [0xdfb287, 0xd9a77b, 0xe9bf91, 0xd7a278, 0xe2b78a]
  const bayBoards = [0xd6e5cb,0xe4e9cd,0xbad7ba,0xe8e5ce,0xc9dcbf]
  for (let i = 0; i < 33; i++) {
    const z = deckCenter + (i - 16) * .348
    const seam = Math.sin(i * 2.4) * .93 + (i % 2 ? .82 : -.82)
    const boards=mintBay && z<.63 ? bayBoards:tones
    box(scenery, boards[i % boards.length], (seam - deckWidth / 2) / 2, DECK_Y - .023, z, seam + deckWidth / 2 - .025, .046, .339)
    box(scenery, boards[(i + 2) % boards.length], (seam + deckWidth / 2) / 2, DECK_Y - .023, z, deckWidth / 2 - seam - .025, .046, .339)
  }

  for (const x of [-4.84, 4.84]) {
    box(scenery, palette.cream, x, DECK_Y + .03, deckCenter, .14, .12, deckDepth)
    for (const z of [-4.47, -1.78, 1, 3.83, 6.72]) {
      box(scenery, palette.mint, x, .14, z, .22, .91, .22)
      box(scenery, palette.cream, x, .63, z, .25, .075, .25)
    }
  }
  for (const z of [-4.53, 6.84]) {
    box(scenery, palette.cream, 0, DECK_Y + .015, z, deckWidth, .09, .12)
  }

  // Inlaid wayfinding marks separate queue positions from the exit aisle.
  for (const x of LANE_X) {
    for (let i = 0; i < QUEUE_LIMIT; i++) {
      const z = GUEST_Z + i * QUEUE_GAP
      box(scenery, 0xf6d8a4, x - .14, DECK_Y + .003, z, .50, .006, .073)
    }
    const workMat = group(scenery, x, DECK_Y, -2.72)
    box(workMat, 0xc89268, 0, .005, 0, 2.64, .011, 2.46)
    for (const side of [-1, 1]) box(workMat, 0xf5c990, side * 1.27, .014, 0, .059, .008, 2.34)
  }

  // This gateway frames the customer side without occupying either walking lane.
  const gate = group(scenery, 0, DECK_Y, ENTRY_Z + .84)
  for (const x of [-4.65, 4.65]) {
    box(gate, palette.mint, x, .88, 0, .20, 1.76, .23)
    box(gate, palette.cream, x, 1.71, 0, .30, .12, .29)
  }
  box(gate, palette.mint, 0, 1.71, 0, 9.44, .16, .15)
  const title = sign(gate,mintBay?'МЯТНАЯ БУХТА':'СЛАДКИЙ ПРИЧАЛ',0,1.78,-.13,3.04,.49)
  title.rotation.set(-.65, Math.PI, 0, 'YXZ')
  if(mintBay) {
    for(const x of [-3.65,3.65]) {
      box(gate,0x71aa96,x,1.44,.2,.9,.13,.8)
      for(const dx of [-.32,.32]) cylinder(gate,0xffe6b7,x+dx,.73,.48,.07,1.45,.07)
      for(let i=0;i<5;i++) box(gate,i%2?0xa9d9c7:0xffeac8,x+(i-2)*.18,1.40,.61,.18,.11,.14)
    }
    cylinder(gate,0xd3a16e,0,2.07,-.09,.16,.34,.055)
    oval(gate,0xa9e0ca,0,2.29,-.09,.19,.16,.17)
  } else {
    const pastry = donut(gate, 0, 2.18, -.07, .23, 0xf19aa7)
    pastry.rotation.x = -Math.PI / 2.6
  }
  for (let i = -4; i <= 4; i++) {
    if (Math.abs(i) < 2) continue
    const tile = box(gate, i % 2 ? palette.coral : palette.cream, i, 1.53, -.13, .33, .22, .09)
    tile.rotation.z = i * .06
  }

  for (const z of [-6.4, -2.95, 1.4, 5.4]) {
    addTree(scenery, -6.12 - Math.cos(z) * .63, z, .92 + Math.sin(z) * .13)
  }
  for (const z of [-4.3, -.9, 2.75, 5.75]) {
    addLamp(scenery, -5.31, z)
    addPlanter(scenery, -5.39, z + .68)
  }
  for (const z of [-10.2, -7.1, 3.6, 5.35]) {
    addPlanter(scenery, -5.84 + Math.cos(z) * .44, z)
    addPlanter(scenery, -7.8, z + .91)
  }
  for (let i = 0; i < 37; i++) {
    const z = -8.7 + i * .38
    for (const x of [-9.2, -6.1]) {
      const sway = Math.sin(i * 2.39) * .45
      stone(scenery, greens[i % greens.length], x + sway, .12, z, .26, .21, .22)
      if (i % 3 === 0) oval(scenery, palette.coral, x + sway, .30, z, .08, .045, .08)
    }
  }

  // Floating markers and a moored wooden skiff provide motion and scale.
  const floats = [[-4.8, 14.2], [1.68, 16.8], [7.83, 14.9]].map(([x,z]) => {
    const buoy = group(scene, x, -.47, z)
    cylinder(buoy, palette.coral, 0, .14, 0, .22, .36, .22)
    cylinder(buoy, palette.cream, 0, .19, 0, .226, .079, .226)
    cylinder(buoy, palette.mint, 0, .37, 0, .074, .13, .074)
    return buoy
  })
  const skiff = group(scene, -1.6, -.40, 13.85)
  skiff.rotation.y = Math.PI / 2
  oval(skiff, palette.mint, 0, .12, 0, .51, .25, 1.25)
  oval(skiff, palette.cream, 0, .245, 0, .46, .10, 1.19)
  oval(skiff, palette.wood, 0, .31, 0, .36, .034, .95)
  for (const z of [-.40, .34]) box(skiff, palette.cream, 0, .34, z, .72, .07, .19)
  box(skiff, palette.wood, .25, .39, .03, .061, .041, 1.6).rotation.y = -.21
  batchRigid(scenery, true)
  batchRigid(skiff, true)

  return (time: number, motion: number) => {
    water.material.uniforms.time.value = time * motion
    floats.forEach((buoy, index) => {
      buoy.position.y = -.46 + Math.sin(time * 1.35 + index) * .065 * motion
      buoy.rotation.z = Math.sin(time + index) * .13 * motion
    })
    skiff.position.y = -.40 + Math.sin(time * .82) * .045 * motion
    skiff.rotation.z = Math.sin(time * .74) * .07 * motion
  }
}

function addTree(parent: T.Group, x: number, z: number, scale: number) {
  const tree = group(parent, x, 0, z)
  tree.scale.setScalar(scale)
  cylinder(tree, 0x84604b, 0, .73, 0, .13, 1.46, .12).rotation.z = -.12
  for (const [index, [dx, y, dz]] of [[-.31, 1.69, .14], [.35, 1.92, -.17], [-.21, 2.21, -.18], [.18, 2.56, .12]].entries()) {
    const size = .73 - index * .071
    stone(tree, greens[index], dx, y, dz, size, size * 1.12, size)
  }
}

function addLamp(parent: T.Group, x: number, z: number) {
  const lamp = group(parent, x, 0, z)
  cylinder(lamp, palette.mint, 0, .69, 0, .054, 1.38, .054)
  cylinder(lamp, palette.mint, 0, .03, 0, .16, .06, .16)
  box(lamp, palette.cream, 0, 1.41, 0, .22, .22, .22)
  box(lamp, palette.mint, 0, 1.55, 0, .31, .092, .31)
}

function addPlanter(parent: T.Group, x: number, z: number) {
  const planter = group(parent, x, 0, z)
  box(planter, palette.wood, 0, .19, 0, .67, .39, .68)
  box(planter, palette.cream, 0, .385, 0, .72, .11, .75)
  box(planter, 0x705844, 0, .449, 0, .60, .027, .61)
  for (let i = 0; i < 5; i++) {
    const angle = i * 2.39
    const dx = Math.cos(angle) * .19, dz = Math.sin(angle) * .19
    stone(planter, greens[i % greens.length], dx, .56, dz, .17, .24, .17)
    oval(planter, i % 2 ? palette.coral : 0xffd675, dx, .75, dz, .077, .048, .073)
  }
}
