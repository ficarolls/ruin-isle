// The night at the summit uses the existing light and the simulation clock.
import * as T from 'three';
const { PI, sin, cos } = Math;
export const finish = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
export const noise = `
  float dice(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float drift(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(dice(i),dice(i+vec2(1,0)),f.x),
               mix(dice(i+vec2(0,1)),dice(i+vec2(1)),f.x),f.y);
  }
`;

// Cloud decks sit below the deck of the real bridge. Sky only draws
// where geometry did not write depth, also looking straight down a hole.
export function nightSky() {
  const sky = new T.Mesh(new T.SphereGeometry(1,32,18),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      varying float wide;
      void main(){
        ray=position;
        wide=smoothstep(.52,1.62,projectionMatrix[1][1]/projectionMatrix[0][0]);
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=.999999*gl_Position.w;
      }`,
    fragmentShader:noise+`
      varying vec3 ray;
      varying float wide;
      float stars(vec2 uv,float k) {
        vec2 g=uv*k, c=floor(g);
        float seed=dice(c);
        vec2 center=.18+.64*vec2(dice(c+1.),dice(c+13.));
        return smoothstep(.88,1.,seed)*exp(-780.*dot(fract(g)-center,fract(g)-center));
      }
      // Each shelf has its own height, distance, internal shadows and broken rim.
      vec3 bank(vec3 sky,vec3 rayDir,float depth,float altitude,float seed,vec3 shade,vec3 rim){
        vec2 dir=rayDir.xz/max(.001,length(rayDir.xz));
        // A bounded parallax offset keeps the angular order, even if the camera
        // reaches the far arena. Wrap the final sector back into the first.
        vec2 shift=cameraPosition.xz-vec2(0.,88.);
        vec2 bearing=normalize(dir+.62*shift*inversesqrt(dot(shift,shift)+.40*depth*depth));
        float u=atan(bearing.x,-bearing.y)*(38./6.28318530718)+seed;
        float y=rayDir.y*7.+(cameraPosition.y-2.)*7./depth;
        vec2 profile=vec2(0.);
        float total=0.;
        for(int i=-1;i<=1;i++){
          float cell=floor(u)+float(i);
          float sector=mod(cell,38.);
          float radius=.57+.39*dice(vec2(sector,seed));
          float dx=(u-cell-.5)/radius;
          float dome=sqrt(max(0.,1.-dx*dx));
          float crest=.26*dice(vec2(seed,sector))+.51*radius*dome;
          // A single dome is unchanged. At an overlap, use one continuous
          // weight for height AND light. Both vanish before a cell leaves.
          float weight=(1.-smoothstep(.64,1.,dx*dx))*exp2(6.*crest);
          profile+=weight*vec2(crest,dome);
          total+=weight;
        }
        // The nearest centre is <= .5 away and every radius >= .57.
        profile/=max(total,.0001);
        float top=altitude+profile.x, roundness=profile.y;
        vec2 p=bearing*6.05+vec2(seed+.31*y,1.12*y);
        float detail=.69*drift(p*5.7)+.31*drift(p*15.);
        float dist=top-y+.16*(detail-.5);
        float light=clamp(.15+.75*roundness+.62*(detail-.5),0.,1.);
        vec3 c=mix(shade,rim,light*(.21+.79*exp(-max(0.,dist)*3.3)));
        c+=rim*.32*exp(-abs(dist)*24.);
        return mix(sky,c,smoothstep(-.024,.04,dist));
      }
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)));
        float rise=smoothstep(-.13,.43,d.y);
        vec3 c=mix(vec3(.099,.135,.31),vec3(.004,.010,.049),rise);
        float band=exp(-23.*pow(abs(uv.y-.36-.41*uv.x),2.))*drift(uv*6.);
        c+=band*vec3(.039,.063,.155);
        c+=vec3(.7,.85,1.)*smoothstep(.01,.21,d.y)*(stars(uv,25.)+stars(uv+31.,47.)*.65);
        // A separate blue glow lifts the dome. Keep the crescent clear of its spires.
        vec3 moon=mix(vec3(.111,.310,-1.),vec3(.214,.206,-1.),wide);
        float r=length(d-normalize(moon));
        float shade=length(d-normalize(moon+vec3(.029,.014,0.)));
        float disc=1.-smoothstep(.034,.036,r);
        c+=vec3(.19,.34,.63)*exp(-15.*r);
        c+=vec3(.14,.235,.41)*exp(-9.3*length(d-normalize(vec3(.02,.18,-1.))));
        c=mix(c,mix(c*.63,vec3(1.42,1.62,2.),smoothstep(.026,.029,shade)),disc);
        if(d.y<.14){
          c=bank(c,d,97.,-.62,4.,vec3(.072,.101,.215),vec3(.28,.37,.61));
          c=bank(c,d,40.,-1.08,13.,vec3(.026,.043,.12),vec3(.165,.255,.47));
          c=bank(c,d,21.,-1.97,22.,vec3(.014,.027,.074),vec3(.111,.19,.39));
          c=mix(c,vec3(.009,.016,.055),smoothstep(.3,.88,-d.y)*.86);
        }
        gl_FragColor=vec4(c,1.);
        ${finish}
      }`
  }));
  sky.name='Night over the causeway';
  sky.frustumCulled=false;
  sky.renderOrder=20;
  return sky;
}

// Project the original painted islands into the held Watcher's own face plane.
// Neither the GLB nor the animated copy helping on the bridge is modified.
export function gaze(watcher) {
  const body=watcher.getObjectByName('WatcherBody');
  const eyes=body?.geometry?.attributes._eyes;
  if(!eyes || !body.isMesh)return null;
  const p=new T.Vector3(), points=[];
  // SkinnedMesh refreshes bindMatrixInverse inside updateMatrixWorld.
  watcher.parent?.updateWorldMatrix(true,false);
  watcher.updateMatrixWorld(true);
  body.skeleton?.update();
  const lateral=new T.Vector3().setFromMatrixColumn(watcher.matrixWorld,0).normalize();
  const box=new T.Box2();
  for(let i=0;i<eyes.count;i++){
    if(eyes.getX(i)<.5)continue;
    body.getVertexPosition(i,p).applyMatrix4(body.matrixWorld);
    const xy=new T.Vector2(p.dot(lateral),p.y);
    box.expandByPoint(xy);
    points.push(xy);
  }
  const middle=box.getCenter(new T.Vector2()).x;
  const halves=[new T.Box2(),new T.Box2()];
  for(const q of points)halves[Number(q.x>=middle)].expandByPoint(q);
  if(halves.some(b=>b.isEmpty()))return null;
  const sockets=halves.map(b=>{
    const c=b.getCenter(new T.Vector2()), span=b.getSize(new T.Vector2());
    return new T.Vector4(c.x,c.y,.5*span.x,.5*span.y);
  });
  return {lateral,sockets};
}

export function warm(material, beat, eyes=false, masonry=false) {
  const key = 'night11-' + (masonry ? 'road' : 'hearth');
  const blind=new T.Vector4(0,0,1,1);
  if(!masonry)material.defaultAttributeValues={...material.defaultAttributeValues,_eyes:[0]};
  material.customProgramCacheKey=()=>key;
  material.onBeforeCompile=shader=>{
    shader.uniforms.wick=beat;
    if(!masonry){
      shader.uniforms.sight={value:eyes?.lateral??new T.Vector3()};
      shader.uniforms.leftSocket={value:eyes?.sockets?.[0]??blind};
      shader.uniforms.rightSocket={value:eyes?.sockets?.[1]??blind};
    }
    shader.vertexShader='varying vec3 atFire;'+(!masonry?'attribute float _eyes; varying float sparkEye;':'')+'\n'+
      shader.vertexShader.replace('#include <project_vertex>',`
        vec4 localFire=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          localFire=instanceMatrix*localFire;
        #endif
        atFire=(modelMatrix*localFire).xyz;
        ${!masonry?'sparkEye=_eyes;':''}
        #include <project_vertex>`);
    shader.fragmentShader='varying vec3 atFire; uniform float wick;'+(!masonry?'varying float sparkEye; uniform vec3 sight; uniform vec4 leftSocket,rightSocket;':'')+'\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 N=normalize(inverseTransformDirection(normal,viewMatrix));
        vec3 V=normalize(cameraPosition-atFire);
        float edge=pow(1.-clamp(dot(N,V),.0,1.),2.);
        float cool=max(0.,dot(N,normalize(vec3(.15,.76,-.63))));
        outgoingLight*=vec3(.69,.76,1.01);
        outgoingLight+=vec3(.22,.30,.54)*(.45*cool*edge+.18*cool)*(.33+diffuseColor.rgb);
        ${masonry ? `
          // Only the permanent slots of the parapet lanterns and the
          // sanctuary's real window mask. Never make an unlit bowl shine.
          #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
            float litWindow=smoothstep(.35,.6,vColor.r-vColor.b)*smoothstep(.5,.93,vColor.r);
            outgoingLight+=vec3(1.45,.73,.18)*litWindow;
          #endif
          float door=1.-smoothstep(2.,5.,abs(atFire.x));
          float height=1.-smoothstep(3.,7.,abs(atFire.y-21.7));
          outgoingLight+=door*height*vec3(.63,.28,.065)*(1.-smoothstep(.25,5.,abs(atFire.z+66.17)));
          outgoingLight=mix(outgoingLight,vec3(.089,.143,.32),.26*smoothstep(20.,148.,distance(cameraPosition,atFire)));
        ` : `
          vec3 D=vec3(-4.,.79,98.)-atFire;
          float fall=.66*wick/(1.+.52*dot(D,D));
          float side=clamp(dot(normalize(D),N)*.91+.09,0.,1.);
          outgoingLight+=vec3(1.,.46,.135)*fall*((.135+diffuseColor.rgb*3.18)*side+.22*edge);
          if(sparkEye>.02 && dot(sight,sight)>.5){
            vec2 xy=vec2(dot(atFire,sight),atFire.y);
            vec4 socket=xy.x<(leftSocket.x+rightSocket.x)*.5?leftSocket:rightSocket;
            vec2 q=(xy-socket.xy)/max(vec2(.001),socket.zw);
            float core=1.-smoothstep(.44,.82,length(q*vec2(1.28,.92)));
            vec3 glint=mix(vec3(.118,.055,.024),vec3(1.84,.88,.16),core);
            glint+=vec3(.82,.61,.27)*exp(-14.*dot(q+vec2(.13,-.23),q+vec2(.13,-.23)));
            outgoingLight=mix(outgoingLight,glint,smoothstep(.12,.72,sparkEye));
          }
        `}
        #include <opaque_fragment>`);
  };
}
export function stoneLight(...materials) {
  for(const material of materials) warm(material,{value:0},false,true);
}

// Original bowl sockets only. The trigger and count stay under stone.light().
function tongues() {
  const p=[], tint=[], indices=[];
  for(let k=0;k<8;k++){
    const a=k*2.4, h=k ? .44+.4*(.5+.5*sin(k*13)) : 1.13;
    const ring=k ? .244 : 0;
    for(let j=0;j<=6;j++){
      const t=j/6, r=(.014+(k ? .16 : .245)*Math.pow(1-t,.74))*(1+.26*sin(7*t));
      const x=ring*cos(a)*(1-t*.6)+t*.114*sin(7*t+k);
      const z=ring*sin(a)*(1-t*.6)+t*.09*cos(6*t+k);
      const c=new T.Color(0xff5521).lerp(new T.Color(0xffce48),Math.max(0,1-t*1.35));
      c.multiplyScalar(1.47-.61*t);
      if(!k || j===1) c.lerp(new T.Color(2.6,1.96,.68),.69);
      for(let i=0;i<7;i++){
        const b=2*PI*i/7, v=p.length/3;
        p.push(x+r*cos(b),h*t,z+r*sin(b));
        tint.push(c.r,c.g,c.b);
        if(j){
          const n=i===6 ? v-6 : v+1;
          indices.push(v-7,v,n,n,n-7,v-7);
        }
      }
    }
  }
  const geometry=new T.BufferGeometry();
  for(const [name,values] of [['position',p],['color',tint]])
    geometry.setAttribute(name,new T.Float32BufferAttribute(values,3));
  geometry.setIndex(indices);
  return geometry;
}
export function lampFlame(){
  const g=tongues();
  // The original flame mesh is centred on the socket, not foot-anchored.
  return g.translate(0,-.5,0);
}
// One upright sheet. Combine tongues in linear colour before blending them
// with the visible wood. No additive horizontal strip or white cap.
export function fire(group,clock){
  const glow=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{flameClock:clock},
    vertexShader:`
      varying vec2 flame;
      void main(){
        flame=position.xy;
        vec3 right=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));
        vec3 at=modelMatrix[3].xyz+right*flame.x+vec3(0.,flame.y,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      uniform float flameClock;
      varying vec2 flame;
      vec4 tongue(float x,float h,float w,float seed){
        float t=flameClock*(4.2+.17*seed)+seed;
        float y=(flame.y-.04-.025*cos(seed*4.))/(h*(.945+.078*sin(t)));
        float u=clamp(y,0.,1.);
        float spine=x*(1.-u*.38)+u*(.082*sin(6.*u-t)+.053*cos(t*.69+seed));
        float width=w*pow(max(.001,1.-u),.72)*(.72+.42*sin(3.9*u)+.078*cos(7.*u+t));
        float e=abs(flame.x-spine)/width;
        float alpha=(1.-smoothstep(.26,1.22,e))*smoothstep(.0,.19,y)*(1.-smoothstep(.79,1.,y));
        float heat=(1.-smoothstep(.05,.91,e))*(1.-smoothstep(.16,.76,y));
        return vec4(mix(vec3(1.29,.145,.012),vec3(1.96,.99,.19),heat),alpha);
      }
      void main(){
        vec4 a=tongue(-.22,.47,.127,2.);
        vec4 b=tongue(.19,.59,.127,4.);
        vec4 c=tongue(-.074,.85,.146,1.);
        vec4 d=tongue(.07,.52,.106,6.);
        float sum=a.w+b.w+c.w+d.w;
        vec3 col=(a.xyz*a.w+b.xyz*b.w+c.xyz*c.w+d.xyz*d.w)/max(.001,sum);
        float alpha=.91*(1.-(1.-a.w)*(1.-b.w)*(1.-c.w)*(1.-d.w));
        for(int i=0;i<4;i++){
          float k=float(i), t=fract(.26*flameClock+.27*k);
          float height=t*1.17+.15;
          float arc=.27*sin(3.9*k+height*1.4)+.124*t*sin(4.*height+k);
          float spark=(1.-smoothstep(.002,.018,length((flame-vec2(arc,height))*vec2(1.,.61))))*
             smoothstep(.08,.28,t)*(1.-smoothstep(.51,.94,t))*(.44+.4*sin(flameClock*6.+k));
          col=mix(col,vec3(1.76,.71,.16),smoothstep(.0,.18,spark));
          alpha=max(alpha,spark);
        }
        gl_FragColor=vec4(col,alpha);
        ${finish}
      }`
  });
  const body=new T.Mesh(new T.PlaneGeometry(1.18,1.38).translate(0,.69,0),glow);
  body.name='Camp living flame';
  body.position.set(-4,.128,98);
  body.geometry.computeBoundingSphere();
  group.add(body);
}

// The centreline stays in the world. Expand its two edges in the view plane
// rather than letting a pentagonal tube fall between raster samples.
// Nominal half-width in NDC at 720p wide and 844p portrait respectively.
const pathWidths=[.00352,.00196];
export function sourceArcs(curves){
  const xyz=[],directions=[],wings=[],indices=[];
  for(const arc of curves){
    for(let j=0;j<=72;j++){
      const u=j/72, p=arc.getPoint(u), tangent=arc.getTangent(u);
      const i=wings.length;
      for(const sign of [-1,1]){
        xyz.push(p.x,p.y,p.z);
        directions.push(tangent.x,tangent.y,tangent.z);
        wings.push(sign);
      }
      if(j) indices.push(i-2,i-1,i,i,i-1,i+1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('along',new T.Float32BufferAttribute(directions,3));
  geo.setAttribute('wing',new T.Float32BufferAttribute(wings,1));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  geo.boundingSphere.radius+=1.6;
  const material=new T.ShaderMaterial({
    uniforms:{widths:{value:new T.Vector2(...pathWidths)}},
    depthTest:true,depthWrite:false,transparent:true,side:T.DoubleSide,
    vertexShader:`
      attribute vec3 along;
      attribute float wing;
      uniform vec2 widths;
      varying vec3 thread;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec3 tangent=mat3(modelViewMatrix)*along;
        float front=max(.01,-p.z);
        vec2 axis=front*tangent.xy+p.xy*tangent.z;
        vec2 side=vec2(-axis.y,axis.x)*inversesqrt(max(1.e-10,dot(axis,axis)));
        float wide=smoothstep(.52,1.62,projectionMatrix[1][1]/projectionMatrix[0][0]);
        float minimum=mix(widths.y,widths.x,wide);
        float physical=projectionMatrix[1][1]*.066/front;
        float radius=max(minimum,physical);
        float edge=wing*(radius+.0038);
        p.xy+=side*edge*front/projectionMatrix[1][1];
        thread=vec3(edge,radius,wide);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 thread;
      void main(){
        float x=abs(thread.x);
        float pixel=length(vec2(dFdx(thread.x),dFdy(thread.x)));
        float aa=clamp(pixel*.68,.0003,.0036);
        float coverage=1.-smoothstep(thread.y-aa,thread.y+aa,x);
        float soft=1.-smoothstep(thread.y*.85,thread.y+.0038,x);
        // Narrow framing brings several filaments close together. Keep
        // additive bloom down there without changing any post pass.
        vec3 gold=mix(vec3(1.58,.82,.22),vec3(2.38,1.17,.29),thread.z);
        gl_FragColor=vec4(gold,mix(soft*.15,.98,coverage));
        ${finish}
      }`
  });
  material.forceSinglePass=true;
  const path=new T.Mesh(geo,material);
  path.name='Four paths to the rail';
  return path;
}
