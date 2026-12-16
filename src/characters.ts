import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { batchRigid, group, mesh } from './models.ts'

import { equipmentItem, type Loadout } from './equipment.ts'
export const VISITOR_VARIANTS = 32
export type Role = 'guest' | 'owner' | 'chef' | 'cashier' | 'helper'
const panel = new RoundedBoxGeometry(1, 1, 1, 1, .19)
const round = new T.SphereGeometry(1, 12, 8)
const lens = new T.TorusGeometry(1, .14, 6, 14)
const smile = new T.TorusGeometry(1, .18, 6, 16, Math.PI)
const skins = [0xf8c1a0, 0x9c5e42, 0xe7a475, 0x744332, 0xf3b489, 0xb77854, 0xfad4bb, 0xc4815a]
const hairs = [0x402c31, 0x262531, 0x71412f, 0x28222c, 0xc87a3d, 0x593732, 0x986039, 0x513744]
const cream = 0xfff0d7

const rounded = (parent: T.Group, color: number, x: number, y: number, z: number, w: number, h: number, d: number) =>
  mesh(parent, panel, color, x, y, z, w, h, d)

const oval = (parent: T.Group, color: number, x: number, y: number, z: number, w: number, h: number, d: number) =>
  mesh(parent, round, color, x, y, z, w, h, d)

type Hair = (head:T.Group, color:number) => void
const styles: Hair[] = [
  (h,c) => { // swept part
    oval(h,c,-.15,.18,.18,.201,.137,.16).rotation.z=.34
    oval(h,c,.14,.205,.15,.17,.13,.159).rotation.z=-.42
  },
  (h,c) => { // curls
    for(let i=0;i<9;i++) {
      const a=i*Math.PI*2/9
      oval(h,c,Math.sin(a)*.251,.225+Math.sin(i*2.7)*.034,Math.cos(a)*.203,.138,.132,.136)
    }
  },
  (h,c) => { // bob
    for(const side of [-1,1]) oval(h,c,side*.286,-.027,-.06,.105,.28,.198)
    oval(h,c,-.11,.16,.218,.193,.095,.105).rotation.z=-.25
  },
  (h,c) => { // top knot
    oval(h,c,0,.37,-.139,.165,.175,.16)
    oval(h,0xce7d8a,0,.277,-.127,.128,.045,.123)
  },
  (h,c) => { // short textured crop
    for(let n=0;n<6;n++) oval(h,c,(n-2.5)*.09,.224,.233-Math.abs(n-2.5)*.018,.066,.071,.074)
  },
  (h,c) => { // two buns
    for(const side of [-1,1]) oval(h,c,side*.252,.31,-.14,.152,.151,.144)
  },
  (h,c) => { // ponytail
    oval(h,c,.097,.12,-.327,.146,.11,.11)
    oval(h,c,.142,-.05,-.36,.129,.229,.127).rotation.z=.35
    oval(h,0xeabb69,.111,.095,-.382,.099,.042,.083)
  },
  (h,c) => { // quiff
    oval(h,c,-.075,.291,.134,.251,.175,.15).rotation.z=.25
    oval(h,c,.124,.231,.222,.133,.104,.123).rotation.z=-.53
  },
  (h,c) => { // braids
    for(const side of [-1,1]) {
      for(let i=0;i<4;i++) oval(h,c,side*(.29-i*.015),-.025-i*.086,-.12+i*.057,.078,.073,.081)
      oval(h,0xe8a178,side*.24,-.31,.064,.055,.036,.055)
    }
  },
  (h,c) => { // long waves
    for(const side of [-1,1]) {
      oval(h,c,side*.191,-.009,-.178,.18,.31,.16).rotation.z=side*.19
      oval(h,c,side*.217,-.23,-.131,.139,.225,.124).rotation.z=-side*.27
    }
    oval(h,c,.129,.17,.219,.174,.075,.096).rotation.z=.37
  },
  (h,c) => { // spiked crop
    for(let i=0;i<4;i++) oval(h,c,(i-1.5)*.122,.285+i*.014,.075,.108,.16,.12).rotation.z=-.27
  },
  (h,c) => { // undercut with curls on one side
    for(let i=0;i<5;i++) oval(h,c,-.204+i*.08,.27+i*.015,.154-i*.056,.123,.123,.118)
    oval(h,c,.106,.20,.215,.164,.10,.123).rotation.z=.5
  },
]

const outfits = [
  [0xe8a04f,0x48716c], [0xbb79af,0x544d79], [0x67baa7,0x36566a],
  [0xe58992,0x654646], [0x74a9d8,0x47566c], [0xc9745c,0x3e526e],
  [0x82a764,0x485c49], [0xf4c66e,0x77566a], [0x8e86c0,0x3f4b65],
  [0x579f90,0x47385a], [0xefa18a,0x645277], [0x709dca,0x46534c],
  [0x73ac97,0x58526d], [0xd585b0,0x625448], [0xbc8e65,0x466775],
]

function wardrobe(torso:T.Group, outfit:number, accent:number) {
  const patch = (x:number,y:number,w:number,h:number,color=cream) => rounded(torso,color,x,y,.164,w,h,.042)
  switch(outfit) {
    case 0: for(const y of [.53,.63,.73]) patch(0,y,.31,.033); break // Breton top
    case 1: // overalls
      for(const x of [-.105,.105]) patch(x,.715,.055,.29,accent)
      patch(0,.52,.33,.23,accent); patch(0,.56,.11,.095,0xf6c776); break
    case 2: // zip hoodie
      oval(torso,0x427a71,0,.86,-.10,.198,.124,.142)
      patch(0,.61,.022,.365); patch(0,.498,.22,.077,0x427a71); break
    case 3: // cardigan
      for(const x of [-.09,.09]) patch(x,.645,.03,.35,0x9d526a)
      for(const y of [.52,.62,.72]) oval(torso,cream,0,y,.191,.021,.021,.013)
      break
    case 4: patch(.085,.67,.12,.105,cream); patch(.085,.717,.118,.023,accent); break // pocket tee
    case 5: patch(0,.612,.092,.408,cream); patch(0,.836,.25,.033,accent); break // open jacket
    case 6: // utility vest
      for(const x of [-.095,.095]) patch(x,.534,.108,.12,cream)
      patch(0,.65,.023,.34,accent); break
    case 7: // varsity jacket
      patch(0,.43,.34,.04,accent); patch(0,.63,.025,.32)
      oval(torso,cream,.092,.738,.181,.052,.054,.014); break
    case 8: patch(0,.74,.29,.12,0xd3c6ec); patch(0,.46,.32,.068,accent); break // color block
    case 9: // crossbody bag
      patch(0,.646,.044,.39,0xefbf8b).rotation.z=-.59
      patch(.137,.475,.16,.13,0xa66c53); patch(.137,.506,.139,.042,0xe3aa74); break
    case 10: // boat neck dress
      patch(0,.797,.265,.043); patch(0,.481,.35,.049,accent); break
    case 11: // pinstripe work shirt
      for(const x of [-.135,-.065,.065,.135]) patch(x,.626,.015,.29,0xa9d1db)
      patch(0,.651,.036,.36,accent); break
    case 12: // polo
      for(const x of [-.08,.08]) patch(x,.786,.104,.066).rotation.z=-x*4
      patch(0,.705,.062,.13,accent); break
    case 13: // scarf and knit
      patch(0,.811,.325,.075,0xf4bd69)
      patch(.095,.718,.084,.173,0xf4bd69).rotation.z=.14; break
    case 14: // field jacket
      for(const x of [-.1,.1]) { patch(x,.693,.113,.091,0xd6ac7d); patch(x,.737,.119,.024,cream) }
      patch(0,.49,.35,.04,accent); break
  }
}

function uniform(torso:T.Group, head:T.Group, role:Role) {
  const apron = role==='owner' ? 0x975377 : role==='chef' ? 0x287a68 : role==='helper' ? 0x4c879d : 0x8f526e
  rounded(torso,apron,0,.552,.159,.319,.365,.061)
  rounded(torso,cream,0,.501,.198,.166,.092,.024)
  for(const x of [-.097,.097]) rounded(torso,apron,x,.777,.144,.045,.157,.045)
  if(role==='chef' || role==='owner') {
    oval(head,cream,0,.286,-.041,.316,.078,.29)
    for(const x of [-.15,0,.15]) oval(head,0xfffcf1,x,.37,-.08,.145,.145,.207)
    if(role==='owner') rounded(head,0xe5a34d,0,.283,.207,.403,.067,.067)
  } else if(role==='cashier') {
    oval(head,0xa0608b,0,.249,-.054,.348,.168,.313)
    oval(head,0xa0608b,0,.192,.28,.259,.041,.178)
    rounded(torso,0xffdf8f,.096,.747,.185,.111,.049,.024)
  } else {
    oval(head,0x55a095,0,.184,-.037,.343,.086,.306)
    oval(head,0x74b7a3,.168,.172,-.283,.11,.087,.08)
    oval(head,0x55a095,.232,.083,-.278,.062,.123,.078).rotation.z=.39
    rounded(torso,cream,.096,.749,.171,.118,.053,.024)
  }
}

function buildRig(index:number, role:Role) {
  const root = new T.Group()
  const body = group(root)
  const skin = skins[index % skins.length]
  const hair = hairs[(index * 5 + Math.floor(index / 8)) % hairs.length]
  const outfit = index % outfits.length
  const [shirt,trousers] = outfits[outfit]
  const top = role==='guest' ? shirt : {owner:0xf3a083,chef:0xfff1d8,cashier:0xe798b5,helper:0x9bd2c9}[role]
  const head = group(body,0,1.235,.018)
  const face = group(head)
  oval(face,skin,0,0,0,.337,.329,.301)
  oval(face,skin,0,-.091,.102,.279,.205,.229)
  for(const side of [-1,1]) {
    oval(face,skin,side*.308,-.049,0,.066,.081,.065)
    oval(face,0xd88977,side*.32,-.05,.043,.027,.039,.017)
    oval(face,0xe99988,side*.166,-.068,.252,.052,.027,.024)
    oval(face,hair,side*.113,.113,.273,.061,.018,.02).rotation.z=side*.15
    if(index%6===1 && role==='guest') oval(face,0xffce73,side*.329,-.116,.038,.025,.03,.021)
  }
  oval(face,skin,0,-.033,.317,.045,.047,.045)
  const mouth = mesh(face,smile,0x854651,0,-.111,.298,.058,.032,.02)
  mouth.rotation.z=Math.PI
  oval(face,cream,0,-.113,.31,.036,.012,.013)
  oval(face,hair,0,.129,-.108,.343,.233,.267)
  styles[index%styles.length](face,hair)
  if(role==='guest' && index%7===4) {
    oval(face,0xdca057,0,.236,-.061,.355,.143,.312)
    oval(face,0xefb276,0,.204,.267,.262,.039,.167)
  }
  const eyes = group(head,0,.043,0)
  for(const side of [-1,1]) {
    const x=side*.105
    oval(eyes,0xfff9ec,x,0,.279,.052,.056,.025)
    oval(eyes,0x41354a,x+.009,-.004,.302,.027,.035,.014)
    oval(eyes,0xffffff,x+.018,.009,.313,.009,.012,.005)
    if(role==='guest' && index%5===3) mesh(face,lens,0x584466,x,.045,.318,.066,.068,.041)
  }
  if(role==='guest' && index%5===3) rounded(face,0x584466,0,.055,.324,.09,.024,.021)
  const torso = group(body)
  oval(torso,top,0,.638,-.012,.224,.266,.17)
  rounded(torso,top,0,.555,0,.368,.29,.293)
  oval(torso,skin,0,.905,0,.095,.103,.086)
  if(role==='guest') wardrobe(torso,outfit,trousers)
  else if(role==='owner') {
    const apron=group(torso)
    const cap=group(face)
    apron.name='owner-base-clothes'
    cap.name='owner-base-head'
    uniform(apron,cap,role)
    batchRigid(apron,false,true)
    batchRigid(cap,false,true)
  } else uniform(torso,face,role)

  for(const side of [-1,1]) {
    const arm = group(body,side*.202,.795,0)
    oval(arm,top,0,-.086,0,.087,.134,.09)
    oval(arm,skin,0,-.208,.015,.065,.124,.068)
    oval(arm,skin,0,-.305,.026,.071,.073,.071)
    batchRigid(arm,false,true)
    group(arm,0,-.305,.066)
    const leg = group(body,side*.103,.454,0)
    oval(leg,trousers,0,-.155,0,.091,.221,.093)
    if(role==='owner') {
      const shoe=group(leg)
      shoe.name='owner-base-shoes'
      oval(shoe,0x50516a,0,-.386,.055,.104,.068,.149)
    } else oval(leg,role==='guest'?cream:0x50516a,0,-.386,.055,.104,.068,.149)
    batchRigid(leg,false,true)
  }
  batchRigid(torso,false,true)
  batchRigid(face,false,true)
  batchRigid(eyes,false,true)
  for(const limb of body.children.slice(2)) limb.children[0].castShadow=false
  eyes.children[0].castShadow=false
  return root
}

// A cloned rig only owns transforms. Baked meshes and materials are shared by appearance.
const templates = new Map<string,T.Group>()
export function person(scene:T.Scene, index:number, role:Role='guest') {
  const key = role+':'+index
  let template = templates.get(key)
  if(!template) {
    template = buildRig(index,role)
    templates.set(key,template)
  }
  const root = template.clone()
  if(role==='owner') root.name='restaurant-owner'
  scene.add(root)
  const body = root.children[0] as T.Group
  const [head,,leftArm,leftLeg,rightArm,rightLeg] = body.children as T.Group[]
  const eyes = head.children[1] as T.Group
  const grip = rightArm.children.at(-1) as T.Group
  const palm = leftArm.children.at(-1) as T.Group
  return {root,body,head,eyes,arms:[leftArm,rightArm],legs:[leftLeg,rightLeg],grip,palm,gait:0,energy:0}
}

export type Person = ReturnType<typeof person>
export type Pose = 'idle'|'walk'|'run'|'cook'|'carry'|'leave'|'serve'|'accept'|'pay'|'joy'

export function pose(p:Person,time:number,mode:Pose,motion:number,dt:number,distance=0) {
  const walking = distance>0
  const running = mode==='run'
  const mix = 1-Math.exp(-dt*15)
  const speed = distance/Math.max(.001,dt)
  if(walking) p.gait += distance*(running?8.7:10.1)
  p.energy = T.MathUtils.lerp(p.energy,walking?Math.min(1,speed/2.5):0,mix)
  const stride = Math.sin(p.gait)*p.energy
  const breath = Math.sin(time*3.1)
  const action = Math.sin(time*13)
  const carrying = mode==='carry' || mode==='leave'
  const look = Math.sin(time*.91)*.12
  p.body.position.y = T.MathUtils.lerp(p.body.position.y,(walking ? Math.abs(stride)*.043 : breath*.009)*motion,mix)
  p.body.rotation.x = T.MathUtils.lerp(p.body.rotation.x,(running?.18:mode==='cook'?.12:mode==='serve'?.08:0)*motion,mix)
  p.body.rotation.z = T.MathUtils.lerp(p.body.rotation.z,(walking?stride*.08:look*.19)*motion,mix)
  p.head.rotation.y = T.MathUtils.lerp(p.head.rotation.y,(walking?stride*.08:mode==='idle'?look:0)*motion,mix)
  p.head.rotation.x = T.MathUtils.lerp(p.head.rotation.x,(mode==='cook'?.15:mode==='joy'?-.14:breath*.039)*motion,mix)
  const blink = (time + p.root.id*.23)%4.4
  p.eyes.scale.y = blink<.135 ? Math.max(.07,(Math.abs(blink-.067)/.067)**.65) : 1

  for(let i=0;i<2;i++) {
    const side=i===0?-1:1
    const leg=p.legs[i], arm=p.arms[i]
    const swing=stride*side
    const legAngle=swing*(running?.83:.63)*motion
    leg.rotation.x=T.MathUtils.lerp(leg.rotation.x,legAngle,mix)
    const lift=Math.max(0,swing)*(running?.085:.043)*motion
    leg.position.y=.454-p.body.position.y-.38*(1-Math.cos(leg.rotation.x))+lift
    let armAngle=walking?swing*.65:breath*.067
    let armSpread=.13
    switch(mode) {
      case 'cook': armAngle=-.98+action*.22*side; armSpread=.23; break
      case 'carry': armAngle=i===1?-1.27:-1.08; armSpread=.04; break
      case 'leave': if(i===1) armAngle=-1.24; break
      case 'serve': armAngle=-1.38+action*.045; armSpread=.04; break
      case 'accept': armAngle=i===1?-1.20:-.65; break
      case 'pay': armAngle=i===0?-1.48:-1.18; armSpread=.06; break
      case 'joy': armAngle=i===1?-1.34:-2.34+action*.16; armSpread=.27; break
    }
    const groundedAction = carrying || mode==='cook' || mode==='serve' || mode==='accept' || mode==='pay' || mode==='joy'
    arm.rotation.x=T.MathUtils.lerp(arm.rotation.x,armAngle*(groundedAction?1:motion),mix)
    arm.rotation.z=T.MathUtils.lerp(arm.rotation.z,side*armSpread,mix)
  }
}

// Gear attaches to the cloned owner rig. The shared templates retain their original meshes.
export function ownerWardrobe(owner:Person) {
  const pieces=new Map<string,T.Group[]>()
  const replaced=Object.entries({head:[owner.head],clothes:[owner.body],shoes:owner.legs})
    .flatMap(([slot,anchors])=>anchors.map(anchor=>({
      slot:slot as 'head'|'clothes'|'shoes', model:anchor.getObjectByName('owner-base-'+slot),
    })))
  return (loadout:Loadout) => {
    for(const {slot,model} of replaced) if(model) model.visible=!equipmentItem(loadout[slot])
    for(const models of pieces.values()) for(const model of models) model.visible=false
    for(const id of Object.values(loadout)) {
      const item=equipmentItem(id)
      if(!item || item.slot==='tool') continue
      let models=pieces.get(id)
      if(!models) {
        const color=item.color
        if(item.slot==='head') {
          const hat=group(owner.head,0,.28,-.055)
          oval(hat,color,0,.1,0,.414,id==='linen-cap'?.225:.127,.349)
          rounded(hat,color,0,.033,.06,.697,.098,.52)
          rounded(hat,cream,0,.038,.314,.181,.067,.024)
          models=[hat]
        } else if(item.slot==='clothes') {
          const coat=group(owner.body,0,.60,.179)
          rounded(coat,color,0,0,.017,.336,.41,.122)
          rounded(coat,cream,0,-.076,.082,.148,.085,.025)
          models=[coat]
        } else if(item.slot==='shoes') {
          models=owner.legs.map(leg=>{
            const shoe=group(leg,0,-.382,.056)
            oval(shoe,color,0,0,0,.112,.076,.157)
            rounded(shoe,cream,0,-.043,.042,.174,.035,.205)
            return shoe
          })
        } else {
          const badge=group(owner.body,-.074,.777,.252)
          oval(badge,color,0,0,0,.061,.061,.024)
          rounded(badge,cream,0,0,.019,.053,.017,.015)
          models=[badge]
        }
        pieces.set(id,models)
      }
      for(const model of models) model.visible=true
    }
  }
}
