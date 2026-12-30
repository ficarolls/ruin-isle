// Sunrise is held scenery in roof coordinates. +X faces screen right,
// -Z faces out to sea. These objects never participate in island streaming.
import * as THREE from 'three';
import { kitGeometry } from '../vigil/bridge.js';

const { sin, cos, PI } = Math;
const { lerp, smoothstep } = THREE.MathUtils;
const sea = -5.28;
const point = (x, y, z) => new THREE.Vector3(x, y, z);

// One distant surface for sky, the broken cloud deck and reflected sun.
// Its ray is independent of the output resolution. No sky image, scene
// capture, animation clock, additional scene light or shadow-map pass.
function vault(roof) {
  const bearing = { value: .28 };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(350, 28, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { bearing, surface: { value: 18 + sea } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        vec4 p = modelMatrix * vec4(position,1.);
        ray = p.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform float bearing, surface;
      float hash(vec2 p){
        vec3 q = fract(vec3(p.xyx) * vec3(.1031,.103,.0973));
        q += dot(q,q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float mist(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 v=normalize(ray);
        float h=v.y;
        float az=-v.x / max(.35,v.z);
        float dx=az-bearing;
        float r=length(vec2(dx,h-.024));
        vec3 c=mix(vec3(1.42,.63,.30),vec3(.88,.28,.38),smoothstep(.0,.13,h));
        c=mix(c,vec3(.19,.145,.41),smoothstep(.08,.39,h));
        float halo=exp(-8.*r);
        c+=halo*vec3(1.03,.56,.18);
        vec2 wind=vec2(az*7.,h*53.);
        float veil=.62*mist(wind)+.25*mist(wind*2.5)+.13*mist(wind*6.);
        float thread=smoothstep(.50,.67,veil)*smoothstep(.01,.14,h);
        c=mix(c,mix(vec3(.56,.22,.37),vec3(1.65,.76,.39),halo+smoothstep(.55,.66,veil)),thread*.66);
        c+=vec3(2.45,1.93,1.16)*(1.-smoothstep(.028,.031,r));
        float bank=.012*(mist(vec2(az*21.,.3))-.6)+.011*(veil-.5);
        vec3 cloud=mix(vec3(.43,.325,.585),vec3(1.22,.64,.51),
                       smoothstep(-.079,.02,h+veil*.028));
        cloud+=vec3(.82,.47,.16)*halo;
        c=mix(c,cloud,1.-smoothstep(bank-.005,bank+.002,h));
        if(h<-.022){
          vec2 p=cameraPosition.xz+v.xz*((surface-cameraPosition.y)/h);
          p.y+=.56*sin(p.x*.37)+.21*sin(p.x*.63+p.y*.39);
          float wave=mist(p*vec2(.66,3.1))*.56+mist(p*vec2(.19,.98))*.44;
          vec3 water=mix(vec3(.043,.145,.29),vec3(.075,.48,.54),smoothstep(.07,.22,-h));
          water+=vec3(.16,.22,.20)*(wave-.42);
          water+=vec3(1.37,.78,.32)*exp(-abs(dx)*16.)*smoothstep(.39,.74,wave);
          water+=vec3(.5,.53,.49)*smoothstep(.75,.86,wave);
          c=mix(c,water,smoothstep(.042,.175,-h+.045*(veil-.5)));
          c=mix(c,cloud*.86,smoothstep(.235,.34,-h+.075*(veil-.5)));
        }
        gl_FragColor=vec4(c,1.);
      }`
  }));
  sky.name = 'Daybreak sky and water';
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  roof.add(sky);
  return bearing;
}

// Vertex colours carry the cool underside and sunlit tips. Keep positions,
// indices and normals local to this shot. No edits to the original far kit.
function forms(parent, coast=false) {
  const rock = new THREE.IcosahedronGeometry(1, 0);
  const crown = new THREE.IcosahedronGeometry(1, 1);
  const post = new THREE.CylinderGeometry(.89, 1, 2, 9);
  const spire = new THREE.ConeGeometry(1, 2, 7);
  const block = new THREE.BoxGeometry(2, 2, 2);
  const batches = new Map(), pose = new THREE.Object3D();
  const light = point(.55, .39, -.74).normalize();
  function paint(g, pigment) {
    const {position, normal, color} = g.attributes, n = new THREE.Vector3();
    const rgb = new Float32Array(3*position.count), c = new THREE.Color();
    for (let i=0; i<position.count; ++i) {
      n.fromBufferAttribute(normal,i);
      const sun = Math.max(0,n.dot(light)), diffuse=.72+.28*n.y;
      c.set(pigment ? pigment(color,i) : 0xffffff);
      rgb[3*i] = c.r * (.68*diffuse + 1.1*sun) + .095*sun;
      rgb[3*i+1] = c.g * (.76*diffuse + .78*sun) + .041*sun;
      rgb[3*i+2] = c.b * (diffuse + .36*sun) + .03*diffuse;
    }
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    return g;
  }
  for (const g of [rock,crown,post,spire,block]) paint(g);
  function put(g, hue, x,y,z, w,h,d, yaw=0, tilt=0, gain=1) {
    pose.position.set(x,y,z);
    pose.rotation.set(0,yaw,tilt,'YXZ');
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    if (!batches.has(g)) batches.set(g,[]);
    batches.get(g).push([pose.matrix.clone(),new THREE.Color(hue).multiplyScalar(gain)]);
  }
  function finish() {
    const mat = new THREE.MeshBasicMaterial({vertexColors:true});
    if(coast){
      // The distant sea is on the sky sphere. Clip the actual fragments of
      // every hull, reef and hill to its horizontal plane in bay space.
      mat.customProgramCacheKey=()=> 'morning-waterline';
      mat.onBeforeCompile=shader=>{
        shader.vertexShader='varying float dryHeight;\n'+shader.vertexShader.replace('#include <project_vertex>',
          'dryHeight=(instanceMatrix*vec4(transformed,1.)).y;\n#include <project_vertex>');
        shader.fragmentShader='varying float dryHeight;\n'+shader.fragmentShader.replace('#include <color_fragment>',
          'if(dryHeight<0.)discard;\n#include <color_fragment>');
      };
    }
    for (const [g,rows] of batches) {
      const layer = new THREE.InstancedMesh(g, mat, rows.length);
      layer.name = parent.name + ' ' + g.type;
      rows.forEach(([matrix,colour],i) => {
        layer.setMatrixAt(i,matrix);
        layer.setColorAt(i,colour);
      });
      layer.computeBoundingSphere();
      parent.add(layer);
    }
  }
  return { rock,crown,post,spire,block,paint,put,finish };
}

function tide(parent) {
  // A tapering cove under the fire. Every outer ring follows its own
  // bearing down to wet sand, two broken lines of foam, then deep blue.
  const count=104, positions=[], colours=[], indices=[];
  for(let i=0;i<count;i++) {
    const a=i*PI*2/count, s=sin(a), c=cos(a);
    const mouth=Math.exp(-((c-.06)**2)*16)*Math.max(0,s);
    const r=1+.06*sin(a*7)+.043*sin(a*13)+.026*sin(a*32)-.17*mouth;
    const x=16.4*c*r, z=12.4*s*r, h=2.67-.65*s+.39*sin(11*a)-1.7*mouth;
    const beach=mouth>.32;
    const rings=[
      [0,3.25,0x79934c],[.56,3.25,0x82a04b],[.8,h+.4,0x547449],
      [.92,h,0x658552],[.946,h*.89,beach?0xecd096:0x867179],
      [1,.098,beach?0xffd28a:0x4f5668],[1.016,.044,0xdcffff],
      [1.026+.009*sin(22*a),.038,0x48d4ca],[1.10,.023,0x2999ac],
      [1.12,.02,i%7<3?0xb3e6de:0x4abebc],[1.19,0,0x3a92a6]
    ];
    for(const [j,[k,y,color]] of rings.entries()) {
      positions.push(x*k,y,z*k);
      const col=new THREE.Color(color).multiplyScalar(.9+.09*sin(i*1.63));
      colours.push(col.r,col.g,col.b,j===rings.length-1?0:1);
      const v=i*rings.length+j, w=((i+1)%count)*rings.length+j;
      if(j)indices.push(v-1,w,v,w-1,w,v-1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours,4));
  g.setIndex(indices);
  const shelf=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true, transparent:true}));
  shelf.name='Cove waterline';
  parent.add(shelf);
}

// Only the handful of landmarks used in the shot. Keep a hollow between
// the headlands so that the village and the two hulls have clear outlines.
function island(parent, files) {
  const {rock,crown,post,spire,block,paint,put,finish}=forms(parent,true);
  const kit=(name,pigment)=>paint(kitGeometry(files.far.scene.getObjectByName(name)),pigment);
  tide(parent);
  for(const [cx,cz,rx,rz,top] of [[-8,-4,5,4.6,4.84],[-1,-7,5.8,2.8,4.6],
    [7,-6,4.9,3.5,4.2],[11,-1,4.2,4,4],[-10,2,3.7,2.7,3.3],
    [-6,6,3,2,2.75],[8,5.2,4.2,2.2,2.65]]) {
    put(crown,0x546844,cx,top-2.75,cz,rx*1.04,2.8,rz*1.04);
    for(let i=0;i<36;i++) {
      const angle=i*2.4+cx, r=Math.sqrt(i/36), w=.5+.48*(.5+.5*sin(i*1.7));
      const x=cx+rx*r*cos(angle),z=cz+rz*r*sin(angle);
      const h=top-.98*r*r-.18+.34*sin(2.2*i+cx);
      put(rock,[0x245950,0x5d8549,0x2f6755,0x8e9e4b,0x436f51][i%5],
        x,h,z,w*1.38,.64*w+.25,w*1.1,angle);
      if(i%4===0)put(spire,0x22544d,x+.21,h+.38,z,w*.5,w*1.45,w*.6);
    }
  }

  // Rooted gold oak. The base of the old distant mesh is a whole plateau,
  // so keep its crown and upper limbs, and bed its flared roots in the hill.
  const tree=kit('Tree',(c,i)=>c.getY(i)>.28?0x648443:0x8e4d31);
  const leaves=kit('TreeCrown',(_,i)=>i%3?0xffb931:0xffce48);
  for(const g of [tree,leaves])put(g,0xffffff,-7.6+135*.113,3.56,-4.3+245*.09,.113,.054,.09);
  for(let i=0;i<44;i++) {
    const a=2.4*i, r=Math.sqrt(i/44);
    put(crown,i%3?0xffb526:0xffd658,-7.6+3.32*r*cos(a),10.54-1.66*r*r+.4*sin(a*4),-4.3+2.12*r*sin(a),.92,.76,.96,a);
  }
  const peak=kit('Mountain',(c,i)=>c.getX(i)<.21?0x514a66:c.getX(i)<.3?0x817289:0xad94aa);
  // The opening was cut along (cos(2.36),sin(2.36)) in the XZ plane.
  peak.translate(-156,0,225);
  put(peak,0xffffff,10.34,3.27,-4.45,.116,.139,.116,.79);
  for(let i=-4;i<=4;i++) {
    const h=1.26+.82*cos(i*1.61);
    put(spire,i%2?0x81eaff:0xe3baff,10.16+i*.36,6.09+h*.51,-3.66,.34,h*.65,.36,0,-.096*i,2.1);
  }
  for(let i=0;i<19;i++) {
    const t=i/18*PI;
    put(rock,i%2?0xcaabff:0x929fff,10.24+1.96*cos(t),8.24+2.32*sin(t),-3.4,.22,.23,.23,t,0,1.3);
  }

  const town=kit('Village',(c,i)=>c.getX(i)-c.getY(i)>.055?0xb3543b:0xffdf9e);
  put(town,0xffffff,1.1,2.94,.54+180*.16,.16,.18,.16);
  put(post,0xffc87a,1.1,3.45,.54,1.5,.14,1.5);
  for(let i=-1;i<2;i++)
    put(spire,i?0xff9e27:0xffed7c,1.1+i*.31,4.38,.54,.48,i ? .79 : 1.55,.53,0,-i*.27,3);
  for(let i=0;i<40;i++) {
    const a=2*PI*i/40;
    put(rock,0xffda68,1.1+1.48*cos(a),3.65,.54+1.48*sin(a),.08,.09,.08,0,0,2);
  }
  // Four ribbons of lanterns rise with the terrain. Accents run beside
  // the track so that they can be seen between clusters of leaves.
  for(const route of [
    [[1,3.49,1],[-2,3.52,1],[-4,3.85,-1],[-6.8,5.19,-3.4]],
    [[2,3.48,1],[6,3.59,.85],[8.2,4.2,-1],[10,5.72,-2.5]],
    [[1,3.5,1],[.1,3.45,4],[-1.4,3.21,6],[.2,1.64,8.9],[1,.29,10.2]],
    [[.1,3.49,4],[-3,3.49,5.4],[-5.6,3.35,6.7],[-8.1,3.15,5.5]],
    [[.1,3.5,4],[4,3.41,5.2],[6.7,3.13,6.4],[9,3.19,4.7]]]) {
    const path=new THREE.CatmullRomCurve3(route.map(p=>point(...p)));
    const count=Math.ceil(path.getLength()*5);
    for(let i=0;i<=count;i++){
      const p=path.getPoint(i/count);
      put(rock,0xffc371,p.x,p.y,p.z,.245,.066,.23);
      if(i%2===0)put(rock,0xffe17b,p.x-.2,p.y+.12,p.z,.085,.12,.091,0,0,2);
    }
  }
  // The meadow tower, and two standing stones at the beach ruin.
  put(post,0xb3968b,-6.62,3.77,6.55,.83,1.21,.83);
  for(let i=0;i<7;i++)
    put(block,0xe0c7af,-6.62+.63*sin(i*.898),5.1,6.55+.63*cos(i*.898),.2,.19,.21,i*.898);
  for(let i=-1;i<=1;i+=2)put(post,0xf1cfaa,7.75+i*.58,3.45,6.66,.22,.88,.24);
  put(block,0xd2bc9c,7.75,4.33,6.66,.92,.17,.26);

  // Two listing wrecks. The gunwale rests above the turquoise shallows,
  // the keel below. Stagger the nearer mast away from the lantern handle.
  for(const [x,z,a] of [[-2.55,14.35,-.5],[5.18,15.95,.52]]) {
    const plank=(g,tint,u,v,y,w,h,d,tilt=0)=>put(g,tint,x+u*cos(a)+v*sin(a),y,
      z-u*sin(a)+v*cos(a),w,h,d,a,tilt);
    plank(crown,0x593436,0,0,.19,1.93,.63,.61,.09);
    for(const side of [-1,1]) {
      plank(block,0xb57851,0,.41*side,.63,1.52,.075,.076,.08);
      plank(rock,0x92543d,side*1.47,0,.54+side*.1,.62,.53,.38,.23*side);
      plank(post,0x65433d,side*.65,0,1.39,.066,side===1 ? 1.12 : .77,.07,.23);
      plank(block,0xf0b46f,side*.53,0,side===1?2.12:1.83,.59,.041,.047,.12);
    }
    for(const side of [-1,1])for(let j=0;j<18;j++){
      const f=j/17,u=-2.14+4.28*f;
      const wake=.24+.51*sin(f*PI)+.061*sin(j*4.17);
      plank(rock,0x249ba7,u,side*wake,.018,.34,.012,.26);
      if(j%5!==2)plank(rock,0xd1fffe,u,side*(wake+.07),.038,.19,.014,.07+.038*cos(2*j));
      if(j%3===1)plank(rock,0x91e8eb,u+.18,side*(wake+.45),.026,.12,.016,.055);
    }
  }
  for(let i=0;i<28;i++) {
    const x=sin(i*8.7)*14.4, z=12.63+.39*(i%8)+2.6*cos(i*3.1), w=.23+.42*(.5+.5*sin(i*3));
    if(Math.abs(x+2.55)<2.4 || Math.abs(x-5.18)<2.6)continue;
    put(rock,0x80708b,x,-.05,z,w,w*1.6,w*.87,i,.23);
    for(let j=0;j<9;j++){
      const a=j*2*PI/9;
      put(rock,j%3?0xb1f7f0:0x54b8c8,x+.85*w*cos(a),.026,z+.78*w*sin(a),w*.47,.018,w*.18,-a+PI/2);
    }
  }
  finish();
}

// Two stone readers and the amber sanctuary are always present. The large
// optional road GLBs can arrive during Orrin's line or fail independently.
function sanctuary(parent) {
  const { rock,crown,post,block,spire,put,finish } = forms(parent);
  const basalt=0x574b6a, granite=0xa78c99, pale=0xd9b39f;
  put(crown,basalt,-15.8,-7.4,-33,9,9.5,9);
  const yaw=.42, right=1.63, forward=.18;
  for(let i=0;i<32;i++){
    const u=i/31, x=-8-6.54*u, y=-3.76+5.62*u, z=-15-14*u;
    put(block,granite,x,y,z,2.07,.14,.46,yaw);
    if(i%4)continue;
    // Keep the whole foot on the exposed half, clear of the next riser.
    const lx=x+right*cos(yaw)+forward*sin(yaw), lz=z-right*sin(yaw)+forward*cos(yaw);
    const top=y+.14;
    put(post,0x694e60,lx,top+.06,lz,.146,.06,.146,yaw);
    put(post,0xffad58,lx,top+.20,lz,.089,.08,.089,yaw,0,1.12);
    put(spire,0x784659,lx,top+.335,lz,.131,.055,.131,yaw);
  }
  put(block,basalt,-14.6,-2.2,-31,5.72,4,3.2);
  for(const x of [-17.64,-14.6,-11.56]){
    const high=x===-14.6?6:3.72;
    put(block,granite,x,1.75+high*.5,-31,1.57,high*.5,2.52);
    put(spire,basalt,x,2.93+high,-31,2.14,1.25,2.04);
    const sill=1.86,rise=high*.61,spring=sill+rise;
    // Recessed round-headed openings. The luminous inner walls sit
    // behind a band of individual wedge stones and paired jambs.
    put(block,0x573851,x,sill+rise*.5,-28.41,.94,rise*.5,.085);
    put(crown,0x573851,x,spring,-28.41,.98,.98,.085);
    put(block,0xff9341,x,sill+rise*.5,-28.29,.68,rise*.5,.084,0,0,1.32);
    put(crown,0xff9745,x,spring,-28.29,.70,.71,.084,0,0,1.34);
    put(block,0xffdd8e,x,sill+rise*.34,-28.19,.49,rise*.34,.031,0,0,1.64);
    put(crown,0xffdf99,x,sill+rise*.68,-28.19,.5,.76,.032,0,0,1.59);
    put(block,pale,x,sill-.09,-28.04,1.27,.102,.53);
    for(let i=0;i<11;i++){
      const arc=PI*(i+.5)/11;
      put(block,i===5?0xffc37f:i%2?pale:granite,x+.951*cos(arc),spring+.951*sin(arc),
        -28.08,.143,i===5?.269:.178,.36,0,arc-PI/2);
    }
    for(const s of [-1,1]){
      put(post,0x745169,x+s*.90,sill+rise*.5,-28.10,.17,rise*.5,.31);
      put(post,pale,x+s*1.20,sill+rise*.5,-28.16,.21,rise*.5,.32);
      put(block,0xc28e77,x+s*1.05,spring,-28.02,.38,.098,.43);
      put(block,0xf6b576,x+s*.704,sill+rise*.5,-27.99,.052,rise*.5,.11,0,0,1.19);
    }
  }
  // Each statue faces across the stair, inclined towards its raised bowl.
  for(const [x,z,y,k] of [[-7.15,-14.25,-2.38,1],[-10.36,-23,-.47,.72]]) {
    put(crown,basalt,x,y-6.24,z,4.55,6.8,5.27);
    put(post,granite,x,y-.52,z,2.65,.52,2.73);
    const form=(g,c,px,py,pz,w,h,d,roll=0,glow=1)=>
      put(g,c,x+px*k,y+py*k,z+pz*k,w*k,h*k,d*k,0,roll,glow);
    form(post,basalt,-.64,.61,0,1.4,.63,1.1);
    form(crown,granite,-.61,2.18,0,1.28,1.72,1.14,-.19);
    form(crown,pale,-.08,3.95,0,.95,1.09,.97,-.36);
    for(let i=0;i<4;i++)
      form(crown,granite,-.28-i*.15,4.91-i*.32,.1,1.27-i*.086,.35,1.06,-.37);
    for(const side of [-1,1]){
      form(crown,granite,.46,1.28,.58*side,1.43,.57,.51,.15);
      form(crown,granite,1.48,.87,.58*side,.5,1.05,.53,.27);
      form(crown,pale,-.36,2.46,.87*side,.49,.92,.43,.45);
      form(crown,pale,.67,2.15,.77*side,1,.32,.36,.37);
      form(crown,pale,1.48,2.44,.45*side,.45,.25,.31);
      form(crown,basalt,.655,3.88,.54*side,.17,.041,.22,-.49);
    }
    form(crown,granite,1.67,2.91,0,.94,.445,.86);
    form(post,basalt,1.67,2.92,0,.92,.122,.86);
    form(post,pale,1.67,3.024,0,.96,.055,.90);
    form(post,0xff9e51,1.67,3.096,0,.79,.056,.74,0,1.45);
    for(let j=0;j<9;j++){
      const a=j*2.4,r=.52*Math.sqrt(j/9),u=r*cos(a),v=r*sin(a);
      form(rock,j%2?0xffb642:0xffda72,1.64+u,3.186,v,.202,.128,.18,.3*sin(a),1.8);
      if(j%2===0)form(crown,j?0xffc554:0xffedd1,1.62+u,3.32,v,.103,j?.192:.32,.097,-.29+.49*sin(a),2);
    }
    form(rock,0xffdc7a,1.74,3.69,.064,.061,.18,.05,-.54,1.88);
    for(let j=0;j<6;j++)
      form(rock,0xffc986,1.48+.32*sin(j*4),3.61+j*.061,.16*cos(j),.029,.035,.023,.34,1.55);
  }
  finish();
}

export function daybreak(roof, files) {
  const bay=new THREE.Group(), ridge=new THREE.Group();
  bay.name='Four fires at dawn';
  ridge.name='Morning sanctuary';
  roof.add(bay,ridge);
  const bearing=vault(roof);
  island(bay,files);
  sanctuary(ridge);
  return aspect => {
    const { horizontal, spread }=framing(aspect,1);
    // The camera alone moves during the reply. In particular there is
    // no separate translation of the land or sanctuary past the sun.
    const half = Math.min(.60,horizontal);
    const centre=half*lerp(.16,.445,spread);
    const s=half*52/18*lerp(.702,.476,spread);
    bay.scale.set(s,lerp(.76,.80,spread),s);
    bay.rotation.y=-Math.atan(centre);
    bay.position.set(52*centre,sea,-52);
    ridge.scale.x=half/.58;
    ridge.scale.y=lerp(.68,1,spread);
    // Swing the near bowl clear of the Keeper's hair on wide screens.
    // Pivot at the second reader. The portrait view and the far seat stay put.
    const yaw = -.17 * spread, x = -10.36 * ridge.scale.x, z = -23;
    ridge.rotation.y = yaw;
    ridge.position.set(x * (1 - cos(yaw)) - z * sin(yaw), 0, z * (1 - cos(yaw)) + x * sin(yaw));
    bearing.value=centre+.003;
  };
}

// No aspect threshold. At the narrow end keep both boots, the unlit
// lantern and the chip in the blade above the subtitle safe area.
export function framing(aspect,t) {
  const spread=smoothstep(aspect,.46,1.65);
  const wide=lerp(62,35.8,spread), start=lerp(60,35,spread);
  const width=lerp(.548,.916,spread);
  const final=Math.max(wide,2*Math.atan(width*.5/Math.max(.24,aspect))*180/PI);
  const lens=lerp(Math.max(start,final-2),final,t);
  const horizontal=aspect*Math.tan(lens*PI/360);
  return { spread,horizontal,lens };
}
