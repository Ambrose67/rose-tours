import * as T from 'three';
const $=s=>document.querySelector(s),cv=$('#view'),coarse=matchMedia('(pointer:coarse)').matches,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const C=await (await fetch('config.json',{cache:'no-cache'})).json(),R=C.range;
for(const k of['exposure','contrast','saturation']){const v=parseFloat(new URLSearchParams(location.search).get(k));if(v>=0)C[k]=v}
const V=(x,y,z)=>new T.Vector3(x,z,-y);
let done=0;const tick=b=>{done+=b;$('#track i').style.width=Math.min(100,done/C.bytes*100)+'%'};
async function get(u){const r=await fetch(u);if(!r.ok)throw Error(u+' '+r.status);const rd=r.body.getReader(),p=[];for(;;){const{done:d,value:v}=await rd.read();if(d)break;p.push(v);tick(v.length)}return new Blob(p,{type:r.headers.get('content-type')||''})}
async function tex(u,srgb=true){const b=await get(u),im=new Image,url=URL.createObjectURL(b);im.src=url;await im.decode();const t=new T.Texture(im);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.needsUpdate=true;t.onUpdate=()=>URL.revokeObjectURL(url);return t}
// Blender-like AgX: three's AgX plus contrast and saturation
const AG=T.ShaderChunk.tonemapping_pars_fragment,ag=AG.slice(AG.indexOf('vec3 AgXToneMapping('),AG.indexOf('vec3 NeutralToneMapping(')).replace('AgXToneMapping','CustomToneMapping').replace(/color = clamp\( color, 0\.0, 1\.0 \);/,`color=clamp((color-.655)*${C.contrast.toFixed(3)}+.655,0.,1.);`).replace(/return color;/,`return max(mix(vec3(dot(color,vec3(.2126,.7152,.0722))),color,${C.saturation.toFixed(3)}),0.);`);
T.ShaderChunk.tonemapping_pars_fragment=AG.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/,ag);
const LK=C.lk||0,LKD=Math.log2(1+R*LK).toFixed(5);
if(LK){const dec=`((exp2(lightMapTexel.rgb*${LKD})-1.)/${LK.toFixed(3)})`;
T.ShaderChunk.lights_fragment_maps=T.ShaderChunk.lights_fragment_maps.replace('lightMapTexel.rgb * lightMapIntensity',dec+' * lightMapIntensity');
T.ShaderLib.basic.fragmentShader=T.ShaderLib.basic.fragmentShader.replace('lightMapTexel.rgb * lightMapIntensity',dec+' * lightMapIntensity')}
let rn;
try{rn=new T.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'})}catch(e){$('#msg').textContent='This browser cannot show 3D. Please open the link in Chrome or Safari.';throw e}
rn.xr.enabled=true;rn.xr.setReferenceSpaceType('local-floor');rn.toneMapping=T.CustomToneMapping;rn.toneMappingExposure=C.exposure;
const sc=new T.Scene,cam=new T.PerspectiveCamera(66,1,.05,80);cam.rotation.order='YXZ';const rig=new T.Group;rig.add(cam);sc.add(rig);
const small=rn.capabilities.maxTextureSize<4096||(navigator.deviceMemory||8)<4;
const aniso=Math.min(8,rn.capabilities.getMaxAnisotropy());
try{
const sm_=small?'_small':'';const [S,la,lb,lc,env,MI]=await Promise.all([get('scene.json').then(b=>b.text()).then(JSON.parse),tex('light/a'+sm_+'.webp',!LK),tex('light/b'+sm_+'.webp',!LK),tex('light/c'+sm_+'.webp',!LK),Promise.all([...Array(C.probes||0).keys()].map(i=>tex('light/env_'+i+'.jpg'))),fetch('mats.json').then(r=>r.json())]);
const lm={LM_A:la,LM_B:lb,LM_C:lc};for(const t of[la,lb,lc]){t.channel=1;t.anisotropy=4}
const pm=new T.PMREMGenerator(rn),EP=env.map(t=>{t.mapping=T.EquirectangularReflectionMapping;const r=pm.fromEquirectangular(t).texture;t.dispose();return r}),E=EP[0];
const LMI=LK?Math.PI:R*Math.PI;
const maps={};await Promise.all(Object.entries(S.materials).filter(([,m])=>m.tex).map(async([n,m])=>{const t=await tex(m.tex);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=aniso;maps[n]=t}));
// floor mirror
const LV=S.walk.levels;let LI=0;let FY=LV[0].floor;const mY={value:FY};const rt=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,samples:0}),mc=new T.PerspectiveCamera,mm={value:new T.Matrix4},mOn={value:1},mT={value:rt.texture},blank=new T.DataTexture(new Uint8Array(4),1,1);blank.needsUpdate=true;
const clip=[new T.Plane(new T.Vector3(0,1,0),-(FY+.012))];const setLevel=i=>{LI=i;W=LV[i];FY=W.floor;mY.value=FY;clip[0].constant=-(FY+.012)};
function mirror(){mc.copy(cam,false);mc.position.y=2*FY-cam.position.y;const d=cam.getWorldDirection(new T.Vector3);d.y=-d.y;mc.up.set(0,1,0);mc.lookAt(mc.position.clone().add(d));mc.updateMatrixWorld();mm.value.multiplyMatrices(mc.projectionMatrix,mc.matrixWorldInverse.copy(mc.matrixWorld).invert());rn.clippingPlanes=clip;mOn.value=0;mT.value=blank;rn.setRenderTarget(rt);rn.render(sc,mc);rn.setRenderTarget(null);rn.clippingPlanes=[];mOn.value=1;mT.value=rt.texture}
const floorPatch=s=>{s.uniforms.mY=mY;s.uniforms.mT=mT;s.uniforms.mM=mm;s.uniforms.mOn=mOn;
s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>','#include <project_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;uniform sampler2D mT;uniform mat4 mM;uniform float mOn;uniform float mY;').replace('#include <opaque_fragment>',`
if(mOn>.5&&abs(vW.y-mY)<.015){vec4 q=mM*vec4(vW,1.);vec2 u=q.xy/q.w*.5+.5;vec3 v=normalize(cameraPosition-vW);float f=.045+.62*pow(1.-clamp(v.y,0.,1.),4.);vec3 r=vec3(0.);float w=0.;
for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){float g=exp(-float(i*i+j*j)*.35);r+=min(textureLod(mT,u+vec2(float(i),float(j))*vec2(.0022,.0034),1.6).rgb,vec3(6.))*g;w+=g;}
outgoingLight=outgoingLight*(1.-f*.6)+r/w*f;}
#include <opaque_fragment>`)};
const noIbl=s=>{s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_maps>',T.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/,''))};
const GLOSS=new Set(MI.gloss),METAL=new Set(MI.metal.filter(n=>!/Bed_wall|matt_black/.test(n))),GLASS=new Set(MI.glass),GLOWN=new Set(MI.glow),FLOOR='Floor_beige_marble';
const ms={};const MIR=[],mrt=new T.WebGLRenderTarget(small?512:1024,small?512:1024,{type:T.HalfFloatType}),mcam=new T.PerspectiveCamera;
function mirrorMat(m){const u={mT:{value:mrt.texture},mM:{value:new T.Matrix4},mOn2:{value:0}};const mt=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide});mt.userData=u;
mt.onBeforeCompile=s=>{Object.assign(s.uniforms,u);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW2;').replace('#include <project_vertex>','#include <project_vertex>\nvW2=(modelMatrix*vec4(position,1.)).xyz;');
s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW2;uniform sampler2D mT;uniform mat4 mM;uniform float mOn2;').replace('#include <opaque_fragment>',`vec4 q2=mM*vec4(vW2,1.);vec2 u2=q2.xy/q2.w*.5+.5;outgoingLight=mOn2>.5?texture2D(mT,u2).rgb*vec3(.92,.93,.92):vec3(.35,.36,.36);
#include <opaque_fragment>`)};mt.customProgramCacheKey=()=>'mirror';return mt}
const _v=new T.Vector3,_d=new T.Vector3,_u=new T.Vector3,_pl=new T.Plane,_fr=new T.Frustum,_pm=new T.Matrix4;
function mirrors(){_fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));let best=null,bd=1e9;
for(const M of MIR){M.u.mOn2.value=0;const toCam=_v.copy(cam.position).sub(M.p);if(toCam.dot(M.n)<=0)continue;if(!M.o.geometry.boundingSphere)M.o.geometry.computeBoundingSphere();if(!_fr.intersectsSphere(M.o.geometry.boundingSphere))continue;const d=toCam.length();if(d<bd&&d<7){bd=d;best=M}}
if(!best)return;const M=best;_pl.setFromNormalAndCoplanarPoint(M.n,M.p);
const rf=v=>v.sub(_d.copy(M.n).multiplyScalar(2*_pl.distanceToPoint(v)));
mcam.copy(cam,false);mcam.position.copy(cam.position);rf(mcam.position);const look=cam.getWorldDirection(new T.Vector3).add(cam.position);rf(look);_u.set(0,1,0).applyQuaternion(cam.quaternion);_u.sub(_d.copy(M.n).multiplyScalar(2*_u.dot(M.n)));mcam.up.copy(_u);mcam.lookAt(look);mcam.updateMatrixWorld();mcam.matrixWorldInverse.copy(mcam.matrixWorld).invert();
M.u.mM.value.multiplyMatrices(mcam.projectionMatrix,mcam.matrixWorldInverse);const o1=mOn.value,t1=mT.value;M.o.visible=false;const cp=new T.Plane(M.n.clone(),-M.n.dot(M.p)-.003);rn.clippingPlanes=[cp];mOn.value=0;mT.value=blank;rn.setRenderTarget(mrt);rn.render(sc,mcam);rn.setRenderTarget(null);rn.clippingPlanes=[];M.o.visible=true;M.u.mOn2.value=1;mOn.value=o1;mT.value=t1}
function mat(n,g,pr){const k=n+g+(pr??'');if(ms[k])return ms[k];const E=EP[pr??0]||EP[0];const d=S.materials[n],col=new T.Color().setRGB(...d.color,T.SRGBColorSpace),L=lm[g],o={color:col,side:T.DoubleSide};if(maps[n])o.map=maps[n];if(L){o.lightMap=L;o.lightMapIntensity=LMI}
let m;
if(/^(Warm_glow|Warm_light_glow|Hall_-_warm_LED_glow)/.test(n))m=new T.MeshBasicMaterial({visible:false});
else if(n==='Window_-_garden_view')m=new T.MeshBasicMaterial({map:maps[n],color:new T.Color(.9,.9,.88),side:T.DoubleSide});
else if(GLOWN.has(n)){if(maps[n]&&/glow/i.test(n))m=new T.MeshBasicMaterial({map:maps[n],color:new T.Color(2.2,1.8,1.3),transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});else m=new T.MeshBasicMaterial({color:new T.Color(2.2,1.75,1.25),side:T.DoubleSide})}
else if(GLASS.has(n)){m=new T.MeshStandardMaterial({color:n==='Glass_-_dark'?0x30302c:0xd6e6e2,transparent:true,opacity:n==='Glass_-_dark'?.55:.12,roughness:n.startsWith('Fluted')?.3:.04,metalness:.3,envMap:E,envMapIntensity:R*1.4,depthWrite:false,side:T.DoubleSide});m.onBeforeCompile=noIbl}
else if(/^Mirror/.test(n)){m=new T.MeshStandardMaterial({color:0xdddddd,roughness:.03,metalness:1,envMap:E,envMapIntensity:R});m.onBeforeCompile=noIbl}
else if(METAL.has(n)){m=new T.MeshStandardMaterial({...o,lightMap:null,color:col,roughness:.3,metalness:1,envMap:E,envMapIntensity:R});m.onBeforeCompile=noIbl}
else if(GLOSS.has(n)){m=new T.MeshStandardMaterial({...o,roughness:Math.max(.12,d.rough),metalness:0,envMap:E,envMapIntensity:R*.6});m.onBeforeCompile=noIbl}
else m=new T.MeshBasicMaterial(o);
if(m.isMeshBasicMaterial&&L)m.lightMapIntensity=LMI;
if(n===FLOOR)m.onBeforeCompile=s=>{noIbl(s);floorPatch(s)};
m.customProgramCacheKey=()=>n===FLOOR?'floor':GLOSS.has(n)?'gloss':'x';return ms[k]=m}
const un=(s,A)=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new A(u.buffer)};
for(const m of S.meshes){const g=new T.BufferGeometry;g.setAttribute('position',new T.BufferAttribute(un(m.p,Uint16Array),3,true));g.setAttribute('normal',new T.BufferAttribute(un(m.nr,Int8Array),3,true));g.setAttribute('uv',new T.BufferAttribute(un(m.uv,Float32Array),2));if(m.uv2)g.setAttribute('uv1',new T.BufferAttribute(un(m.uv2,Uint16Array),2,true));g.setIndex(new T.BufferAttribute(un(m.i,m.i32?Uint32Array:Uint16Array),1));
// keep normals correct: bake the scale into float positions
const p=g.attributes.position,f=new Float32Array(p.count*3);for(let i=0;i<p.count;i++)for(let k=0;k<3;k++)f[i*3+k]=p.array[i*3+k]/65535*m.size[k]+m.min[k];g.setAttribute('position',new T.BufferAttribute(f,3));
const o=new T.Mesh(g,m.mn?mirrorMat(m):mat(m.m,m.g,m.pr));if(m.mn)MIR.push({o,p:new T.Vector3(...m.mp),n:new T.Vector3(...m.mn).normalize(),u:o.material.userData});o.matrixAutoUpdate=false;o.renderOrder=GLASS.has(m.m)?3:GLOWN.has(m.m)?2:0;sc.add(o)}
sc.add(new T.Mesh(new T.SphereGeometry(60,16,8),new T.MeshBasicMaterial({color:new T.Color(1.5,1.8,2.2),side:T.BackSide})));
// walking
let W=LV[0];const cell=(x,y)=>[Math.round((x-W.x0)/W.step),Math.round((y-W.y0)/W.step)],free=(i,j)=>i>=0&&j>=0&&i<W.nx&&j<W.ny&&W.cells[j*W.nx+i]==='1',ok=(x,y)=>free(...cell(x,y));
function near(x,y){let b=null,bd=1e9;for(let j=0;j<W.ny;j++)for(let i=0;i<W.nx;i++)if(free(i,j)){const X=W.x0+i*W.step,Y=W.y0+j*W.step,d=(X-x)**2+(Y-y)**2;if(d<bd){bd=d;b=[X,Y]}}return b}
const clear=(a,b)=>{const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.05);for(let i=0;i<=n;i++)if(!ok(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n))return false;return true};
function path(a,b){a=near(...a);b=near(...b);const s=cell(...a),e=cell(...b),K=(i,j)=>j*W.nx+i,pv=new Int32Array(W.nx*W.ny).fill(-1),q=[s];pv[K(...s)]=K(...s);for(let h=0;h<q.length;h++){const[i,j]=q[h];if(i===e[0]&&j===e[1])break;for(const[u,v]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const x=i+u,y=j+v;if(free(x,y)&&free(i+u,j)&&free(i,j+v)&&pv[K(x,y)]<0){pv[K(x,y)]=K(i,j);q.push([x,y])}}}
let k=K(...e);if(pv[k]<0)return[a];const r=[];for(;;){r.push([W.x0+(k%W.nx)*W.step,W.y0+Math.floor(k/W.nx)*W.step]);if(pv[k]===k)break;k=pv[k]}r.reverse();const o=[r[0]];for(let i=0;i<r.length-1;){let j=r.length-1;while(j>i+1&&!clear(r[i],r[j]))j--;o.push(r[j]);i=j}return o}
let H=1.6;let px,py,yaw=0,pit=0,zoom=1,route=null,dirty=2,tour=false,cur=-1,wait=0;
const aim=(x,y,v)=>{const dx=v.look[0]-x,dy=v.look[1]-y;return[Math.atan2(-dx,dy),Math.atan2(v.look[2]-(W.floor+H),Math.hypot(dx,dy))]};
const bar=$('#bar');C.views.forEach((v,i)=>{const b=document.createElement('button');b.textContent=v.name;b.dataset.l=v.level||0;b.onclick=()=>{stopTour();go(i)};bar.append(b)});
const tb=document.createElement('button');tb.textContent='Play tour';tb.onclick=()=>{if(tour)stopTour();else{tour=true;tb.textContent='Stop tour';go((cur+1)%C.views.length)}};bar.prepend(tb);
const stopTour=()=>{tour=false;tb.textContent='Play tour'};
const FN=C.floors||['Ground floor','First floor','Second floor'];const flr=document.createElement('div');flr.id='floors';document.body.append(flr);const rms=document.createElement('div');rms.id='rooms';document.body.append(rms);let selF=-1,selR=null;const roomOf=v=>v.room||v.name.split(' - ')[0];const showSel=(l,r)=>{if(l!==selF){selF=l;rms.textContent='';[...new Set(C.views.filter(v=>(v.level||0)===l).map(roomOf))].forEach(n=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>{stopTour();go(C.views.findIndex(v=>(v.level||0)===l&&roomOf(v)===n))};rms.append(b)})}selR=r;[...flr.children].forEach(b=>{if(b.dataset.l!==undefined)b.setAttribute('aria-pressed',+b.dataset.l===l)});[...rms.children].forEach(b=>{const on=b.textContent===r;b.setAttribute('aria-pressed',on);if(on)b.scrollIntoView({block:'nearest',inline:'center'})});[...bar.children].slice(1).forEach((b,k)=>{const v=C.views[k];b.hidden=!((v.level||0)===l&&roomOf(v)===r);b.textContent=v.name.startsWith(r+' - ')?v.name.slice(r.length+3):v.name})};[...new Set(C.views.map(v=>v.level||0))].sort().forEach(l=>{const b=document.createElement('button');b.dataset.l=l;b.textContent=FN[l]||('Floor '+l);b.onclick=()=>{stopTour();const m=C.views.findIndex(v=>(v.level||0)===l&&v.main);go(m>=0?m:C.views.findIndex(v=>(v.level||0)===l))};flr.append(b)});
const mark=i=>{cur=i;showSel(C.views[i].level||0,roomOf(C.views[i]));[...bar.children].slice(1).forEach((b,k)=>b.setAttribute('aria-pressed',k===i))};
function go(i){const v=C.views[i];if((v.level||0)!==LI){setLevel(v.level||0);const e0=near(...v.at);[px,py]=e0;const[y0,p0]=aim(...e0,v);yaw=y0;pit=p0;route=null;dirty=2;mark(i);wait=4;return}const e=near(...v.at),[y,p]=aim(...e,v);mark(i);bar.children[i+1].scrollIntoView({block:'nearest',inline:'center',behavior:calm?'auto':'smooth'});zoom=1;if(calm){[px,py]=e;yaw=y;pit=p;route=null;dirty=2;wait=4;return}walk(e,y,p)}
function walk(e,y,p){const pts=path([px,py],e);const lp=pts[pts.length-1];if(Math.hypot(lp[0]-e[0],lp[1]-e[1])>.3){[px,py]=e;if(y!=null){yaw=y;pit=p}route=null;dirty=2;wait=4;return}pts[0]=[px,py];let L=[0];for(let i=1;i<pts.length;i++)L.push(L[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));const len=L.at(-1);let dy=null;if(y!=null)dy=Math.atan2(Math.sin(y-yaw),Math.cos(y-yaw));route={pts,L,len,t:0,T:Math.max(y==null?.5:1.6,len/1.5),y0:yaw,dy,p0:pit,p};dirty=2}
setLevel(C.views[0].level||0);[px,py]=near(...C.views[0].at);[yaw,pit]=aim(px,py,C.views[0]);mark(0);
// input
const keys={},ptr=new Map;let moved=0,pinch=0,sx=0,sy=0;
const look=(dx,dy)=>{const k=cam.fov*Math.PI/180/innerHeight*1.15;yaw+=dx*k;pit=Math.max(-1.25,Math.min(1.25,pit+dy*k));dirty=2};
const hide=()=>$('#hint').classList.remove('on');
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);cv.focus({preventScroll:true});ptr.set(e.pointerId,[e.clientX,e.clientY]);if(ptr.size===1)moved=0;pinch=0;cv.classList.add('drag')};
cv.onpointermove=e=>{const p=ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];ptr.set(e.pointerId,[e.clientX,e.clientY]);moved+=Math.abs(dx)+Math.abs(dy);if(ptr.size===2){const[a,b]=[...ptr.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)setZoom(zoom*d/pinch);pinch=d}else if(moved>6){stopTour();hide();if(route)route.dy=route.p=null;look(dx,dy)}};
const rc=new T.Raycaster;
cv.onpointerup=cv.onpointercancel=e=>{const tap=ptr.size===1&&moved<=6&&e.type==='pointerup';ptr.delete(e.pointerId);pinch=0;if(!ptr.size)cv.classList.remove('drag');if(!tap)return;hide();rc.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),cam);const d=rc.ray.direction,o=rc.ray.origin;if(d.y>-.03)return;const t=(FY-o.y)/d.y,x=o.x+d.x*t,y=-(o.z+d.z*t);if(Math.hypot(x-px,y-py)>14)return;stopTour();mark(-1);const to=near(x,y);if(Math.hypot(to[0]-x,to[1]-y)<1.2)walk(to,null,null)};
const setZoom=z=>{zoom=Math.max(.8,Math.min(2.2,z));dirty=2};cv.addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.001))},{passive:false});
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key.toLowerCase();if(/^(arrow|[wasdqe]$)/.test(k)){keys[k]=1;stopTour();hide();if(k.startsWith('arrow'))e.preventDefault()}});addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=0});addEventListener('blur',()=>{for(const k in keys)keys[k]=0});
const st=$('#stick'),kn=$('#stick i');const sm=e=>{const r=st.getBoundingClientRect(),m=r.width/2;let x=(e.clientX-r.left-m)/m,y=(e.clientY-r.top-m)/m;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}sx=x;sy=y;kn.style.transform=`translate(${x*34}px,${y*34}px)`};
st.onpointerdown=e=>{st.setPointerCapture(e.pointerId);stopTour();hide();sm(e);st.onpointermove=sm};st.onpointerup=st.onpointercancel=()=>{st.onpointermove=null;sx=sy=0;kn.style.transform=''};
let dpr=Math.min(devicePixelRatio,2);function size(){if(rn.xr.isPresenting)return;const w=innerWidth,h=innerHeight;rn.setPixelRatio(dpr);rn.setSize(w,h,false);const k=coarse?.4:.5;rt.setSize(Math.max(2,w*dpr*k|0),Math.max(2,h*dpr*k|0));cam.aspect=w/h;dirty=2}addEventListener('resize',size);size();

// full screen
const fsb=$('#fs'),el=document.documentElement,fsOn=()=>document.fullscreenElement||document.webkitFullscreenElement;
fsb.onclick=()=>{if(fsOn())(document.exitFullscreen||document.webkitExitFullscreen).call(document);else{const r=el.requestFullscreen||el.webkitRequestFullscreen;if(r)r.call(el,{navigationUI:'hide'});else{$('#hint').textContent='On iPhone: tap Share, then "Add to Home Screen" to open it full screen.';$('#hint').classList.add('on');setTimeout(hide,5000)}}};
const fsu=()=>{fsb.textContent=fsOn()?'✕ Exit full screen':'⛶ Full screen';setTimeout(size,50)};document.addEventListener('fullscreenchange',fsu);document.addEventListener('webkitfullscreenchange',fsu);
addEventListener('keydown',e=>{if(e.key==='f'&&!e.ctrlKey&&!e.metaKey)fsb.click()});
// VR headset (WebXR): thumbstick to walk and turn, point at the floor and pull the trigger to jump there
const vrb=$('#vr');let xs=null,snap=0;
if(navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>{if(!ok)return;vrb.hidden=false;vrb.onclick=async()=>{if(xs){xs.end();return}stopTour();route=null;xs=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});xs.addEventListener('end',()=>{xs=null;vrb.textContent='VR headset';size();dirty=2});await rn.xr.setSession(xs);vrb.textContent='Exit VR'}}).catch(()=>{});
const xr=new T.Raycaster,xm=new T.Matrix4,fl=new T.Plane(new T.Vector3(0,1,0),-FY);
for(let i=0;i<2;i++){const c=rn.xr.getController(i);c.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3,new T.Vector3(0,0,-8)]),new T.LineBasicMaterial({color:0xf3e6c8})));rig.add(c);
c.addEventListener('select',()=>{xm.identity().extractRotation(c.matrixWorld);xr.ray.origin.setFromMatrixPosition(c.matrixWorld);xr.ray.direction.set(0,0,-1).applyMatrix4(xm);const p=xr.ray.intersectPlane(fl,new T.Vector3);if(!p)return;const x=p.x,y=-p.z;if(Math.hypot(x-px,y-py)>12)return;const to=near(x,y);if(to&&Math.hypot(to[0]-x,to[1]-y)<1.2){[px,py]=to}})}
function xrMove(dt){const s=rn.xr.getSession();if(!s)return;const hd=new T.Vector3;cam.getWorldDirection(hd);const hy=Math.atan2(-hd.x,-hd.z);
for(const src of s.inputSources){const g=src.gamepad;if(!g||g.axes.length<4)continue;const ax=g.axes[2],ay=g.axes[3];
if(src.handedness==='right'){if(Math.abs(ax)>.6){if(!snap){yaw-=Math.sign(ax)*Math.PI/6;snap=1}}else snap=0}
else if(Math.abs(ax)+Math.abs(ay)>.15){const v=1.5*dt,f=-ay,r=ax,sn=Math.sin(hy),cs=Math.cos(hy),dx=(-sn*f+cs*r)*v,dy=(cs*f+sn*r)*v;if(ok(px+dx,py+dy)){px+=dx;py+=dy}else if(ok(px+dx,py))px+=dx;else if(ok(px,py+dy))py+=dy}}}
let last=performance.now(),slow=0;
function step(dt){const f=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0)-sy,r=(keys.d?1:0)-(keys.a?1:0)+sx,t=(keys.arrowleft?1:0)-(keys.arrowright?1:0),u=(keys.e?1:0)-(keys.q?1:0);
if(u){H=Math.max(.7,Math.min(2.4,H+u*.9*dt));dirty=2}
if(t){yaw+=t*1.5*dt;dirty=2}
if(Math.abs(f)+Math.abs(r)>.05){route=null;mark(-1);if(!ok(px,py))[px,py]=near(px,py);const v=1.7*dt,s=Math.sin(yaw),c=Math.cos(yaw),dx=(-s*f+c*r)*v,dy=(c*f+s*r)*v;if(ok(px+dx,py+dy)){px+=dx;py+=dy}else if(ok(px+dx,py))px+=dx;else if(ok(px,py+dy))py+=dy;dirty=2}
if(route){const q=route;q.t=Math.min(1,q.t+dt/q.T);const e=q.t*q.t*(3-2*q.t),s=e*q.len;let i=1;while(i<q.L.length-1&&q.L[i]<s)i++;if(q.pts.length>1&&q.len){const k=(s-q.L[i-1])/Math.max(1e-6,q.L[i]-q.L[i-1]);px=q.pts[i-1][0]+(q.pts[i][0]-q.pts[i-1][0])*k;py=q.pts[i-1][1]+(q.pts[i][1]-q.pts[i-1][1])*k}if(q.dy!=null){yaw=q.y0+q.dy*e;pit=q.p0+(q.p-q.p0)*e}if(q.t>=1){route=null;wait=2.6}dirty=2}
else if(tour&&(wait-=dt)<0)go((cur+1)%C.views.length)}
function draw(){const a=cam.aspect;let fv=62;if(a<1.2)fv=Math.min(82,2*Math.atan(Math.tan(37*Math.PI/180)/Math.max(a,.45)*.85)*180/Math.PI);cam.fov=2*Math.atan(Math.tan(fv*Math.PI/360)/zoom)*180/Math.PI;if(rn.xr.isPresenting){rig.position.copy(V(px,py,W.floor));rig.rotation.set(0,yaw,0);rn.render(sc,cam);return}rig.position.set(0,0,0);rig.rotation.set(0,0,0);cam.position.copy(V(px,py,W.floor+H));cam.rotation.set(pit,yaw,0);cam.updateProjectionMatrix();cam.updateMatrixWorld();mirrors();if(pit<.75)mirror();rn.render(sc,cam)}
function loop(n){if(rn.xr.isPresenting){const dt=Math.min(.05,(n-last)/1000);last=n;xrMove(dt);step(dt);draw();return}const dt=Math.min(.05,(n-last)/1000),raw=n-last;last=n;step(dt);if(dirty>0){draw();dirty--;if(route||ptr.size){slow=raw>38&&raw<300?slow+1:Math.max(0,slow-1);if(slow>25&&dpr>1){dpr=Math.max(1,dpr-.35);slow=0;size()}}}}
draw();rn.setAnimationLoop(loop);$('#load').classList.add('off');setTimeout(()=>$('#load').remove(),1000);
$('#hint').textContent=coarse?'Drag to look around. Tap the floor or use the round stick to walk.':'Drag to look around. Click the floor or walk with W A S D; arrows turn, Q / E lower or raise your eye. F = full screen.';$('#hint').classList.add('on');setTimeout(hide,6000);
window.hall={setLevel,get level(){return LI},pick(x,y){rc.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),cam);return rc.intersectObjects(sc.children).slice(0,3).map(h=>({m:S.meshes[sc.children.indexOf(h.object)]?.m,p:h.point.toArray().map(v=>+v.toFixed(4)),n:h.face.normal.toArray().map(v=>+v.toFixed(2)),uv:h.uv1&&[h.uv1.x*4096|0,h.uv1.y*4096|0],d:+h.distance.toFixed(4),f:h.faceIndex}))},still(e,t,f,w,h){rn.setPixelRatio(1);rn.setSize(w,h,false);rt.setSize(w/2,h/2);cam.aspect=w/h;cam.fov=f;cam.position.copy(V(...e));cam.up.set(0,1,0);cam.lookAt(V(...t));cam.updateProjectionMatrix();cam.updateMatrixWorld();mirror();rn.render(sc,cam);const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(cv,0,0);size();return x},set(x,y,Y,P){px=x;py=y;yaw=Y;pit=P;route=null;dirty=2},go,get pos(){return[px,py,yaw,pit]},free:ok,near,path,info:rn.info,views:S.views};
// Floor plan overlay: top-down cutaway per floor, tap a room to jump there, dot shows where you stand
if(C.plan){const PL=C.plan,[X0,X1,Y0,Y1]=PL.bounds;const ov=document.createElement('div');ov.id='plan';ov.hidden=true;ov.setAttribute('role','dialog');ov.setAttribute('aria-label','Floor plan');
ov.innerHTML='<div class="pbar"><div class="ptabs"></div><button class="pclose" aria-label="Close plan">Close</button></div><div class="pwrap"><div class="pbox"><img alt=""><i class="pdot"></i></div></div>';document.body.append(ov);
const img=ov.querySelector('img'),box=ov.querySelector('.pbox'),dot=ov.querySelector('.pdot'),tabs=ov.querySelector('.ptabs');let pf=0;
const pos=(x,y)=>[(x-X0)/(X1-X0)*100,(Y1-y)/(Y1-Y0)*100];
const draw=l=>{pf=l;img.src=PL.img[l];box.querySelectorAll('.proom').forEach(e=>e.remove());[...tabs.children].forEach((b,k)=>b.setAttribute('aria-pressed',k===l));
const R={};C.views.forEach((v,i)=>{if((v.level||0)!==l)return;const n=roomOf(v);(R[n]=R[n]||{i,xs:[],ys:[]});R[n].xs.push(v.at[0]);R[n].ys.push(v.at[1])});
for(const n in R){const r=R[n],[lx,ty]=pos(r.xs.reduce((a,b)=>a+b)/r.xs.length,r.ys.reduce((a,b)=>a+b)/r.ys.length);const b=document.createElement('button');b.className='proom';b.textContent=n;b.style.left=lx+'%';b.style.top=ty+'%';b.onclick=()=>{ov.hidden=true;stopTour();go(r.i)};box.append(b)}
dot.hidden=l!==LI;if(l===LI){const[dx,dy]=pos(px,py);dot.style.left=dx+'%';dot.style.top=dy+'%'}};
PL.img.forEach((_,l)=>{const b=document.createElement('button');b.textContent=FN[l]||('Floor '+l);b.onclick=()=>draw(l);tabs.append(b)});
const pb=document.createElement('button');pb.textContent='Floor plan';pb.className='planbtn';pb.onclick=()=>{ov.hidden=false;draw(LI)};flr.prepend(pb);
ov.querySelector('.pclose').onclick=()=>{ov.hidden=true};ov.addEventListener('click',e=>{if(e.target===ov||e.target.classList.contains('pwrap'))ov.hidden=true});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!ov.hidden){ov.hidden=true;e.stopPropagation()}},true)}
}catch(e){console.error(e);$('#msg').textContent='The house could not open. Please check your internet and reload the page.'}
