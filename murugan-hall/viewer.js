import * as T from 'three';
const $=s=>document.querySelector(s),cv=$('#view'),coarse=matchMedia('(pointer:coarse)').matches,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const C=await (await fetch('config.json')).json(),R=C.range;
for(const k of['exposure','contrast','saturation']){const v=parseFloat(new URLSearchParams(location.search).get(k));if(v>=0)C[k]=v}
const V=(x,y,z)=>new T.Vector3(x,z,-y);
let done=0;const tick=b=>{done+=b;$('#track i').style.width=Math.min(100,done/C.bytes*100)+'%'};
async function get(u){const r=await fetch(u);if(!r.ok)throw Error(u+' '+r.status);const rd=r.body.getReader(),p=[];for(;;){const{done:d,value:v}=await rd.read();if(d)break;p.push(v);tick(v.length)}return new Blob(p,{type:r.headers.get('content-type')||''})}
async function tex(u,srgb=true){const b=await get(u),im=new Image,url=URL.createObjectURL(b);im.src=url;await im.decode();const t=new T.Texture(im);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.needsUpdate=true;t.onUpdate=()=>URL.revokeObjectURL(url);return t}
// Blender-like AgX: three's AgX plus contrast and saturation
const AG=T.ShaderChunk.tonemapping_pars_fragment,ag=AG.slice(AG.indexOf('vec3 AgXToneMapping('),AG.indexOf('vec3 NeutralToneMapping(')).replace('AgXToneMapping','CustomToneMapping').replace(/color = clamp\( color, 0\.0, 1\.0 \);/,`color=clamp((color-.655)*${C.contrast.toFixed(3)}+.655,0.,1.);`).replace(/return color;/,`return max(mix(vec3(dot(color,vec3(.2126,.7152,.0722))),color,${C.saturation.toFixed(3)}),0.);`);
T.ShaderChunk.tonemapping_pars_fragment=AG.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/,ag);
let rn;
try{rn=new T.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'})}catch(e){$('#msg').textContent='This browser cannot show 3D. Please open the link in Chrome or Safari.';throw e}
rn.xr.enabled=true;rn.xr.setReferenceSpaceType('local-floor');rn.toneMapping=T.CustomToneMapping;rn.toneMappingExposure=C.exposure;
const sc=new T.Scene,cam=new T.PerspectiveCamera(66,1,.05,80);cam.rotation.order='YXZ';const rig=new T.Group;rig.add(cam);sc.add(rig);
const small=rn.capabilities.maxTextureSize<4096||(navigator.deviceMemory||8)<4;
const aniso=Math.min(8,rn.capabilities.getMaxAnisotropy());
try{
const [S,la,lb,env]=await Promise.all([get('scene.json').then(b=>b.text()).then(JSON.parse),tex(small?'light/a_small.webp':'light/a.webp'),tex('light/b.webp'),tex('light/env.jpg')]);
const lm={LM_A:la,LM_B:lb};for(const t of[la,lb]){t.channel=1;t.anisotropy=4}
env.mapping=T.EquirectangularReflectionMapping;const pm=new T.PMREMGenerator(rn),E=pm.fromEquirectangular(env).texture;env.dispose();
const maps={};await Promise.all(Object.entries(S.materials).filter(([,m])=>m.tex).map(async([n,m])=>{const t=await tex(m.tex);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=aniso;maps[n]=t}));
// floor mirror
const FY=S.walk.floor,rt=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,samples:0}),mc=new T.PerspectiveCamera,mm={value:new T.Matrix4},mOn={value:1},mT={value:rt.texture},blank=new T.DataTexture(new Uint8Array(4),1,1);blank.needsUpdate=true;
const clip=[new T.Plane(new T.Vector3(0,1,0),-(FY+.012))];
function mirror(){mc.copy(cam,false);mc.position.y=2*FY-cam.position.y;const d=cam.getWorldDirection(new T.Vector3);d.y=-d.y;mc.up.set(0,1,0);mc.lookAt(mc.position.clone().add(d));mc.updateMatrixWorld();mm.value.multiplyMatrices(mc.projectionMatrix,mc.matrixWorldInverse.copy(mc.matrixWorld).invert());rn.clippingPlanes=clip;mOn.value=0;mT.value=blank;rn.setRenderTarget(rt);rn.render(sc,mc);rn.setRenderTarget(null);rn.clippingPlanes=[];mOn.value=1;mT.value=rt.texture}
const floorPatch=s=>{s.uniforms.mT=mT;s.uniforms.mM=mm;s.uniforms.mOn=mOn;
s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>','#include <project_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;uniform sampler2D mT;uniform mat4 mM;uniform float mOn;').replace('#include <opaque_fragment>',`
if(mOn>.5&&abs(vW.y-(${FY.toFixed(4)}))<.015){vec4 q=mM*vec4(vW,1.);vec2 u=q.xy/q.w*.5+.5;vec3 v=normalize(cameraPosition-vW);float f=.045+.62*pow(1.-clamp(v.y,0.,1.),4.);vec3 r=vec3(0.);float w=0.;
for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){float g=exp(-float(i*i+j*j)*.35);r+=min(textureLod(mT,u+vec2(float(i),float(j))*vec2(.0022,.0034),1.6).rgb,vec3(6.))*g;w+=g;}
outgoingLight=outgoingLight*(1.-f*.6)+r/w*f;}
#include <opaque_fragment>`)};
const noIbl=s=>{s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_maps>',T.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/,''))};
const GLOSS=new Set(['Black Granite','Black Gold Stone','Navy Stone','Swirl Granite','Hall White Marble','Hall Walnut','GF Teak','GF Dark Teak','Hall Oak','Hall Leaf','Hall Ceramic','TV Black']);
const GLOW={'Hall LED':[1,.72,.42,5],'Lounge Alabaster':[1,.8,.56,4.5],'Downlight':[1,.86,.7,6]};
const ms={};
function mat(n,g){const k=n+g;if(ms[k])return ms[k];const d=S.materials[n],col=new T.Color().setRGB(...d.color,T.SRGBColorSpace),L=lm[g],o={color:col,side:T.DoubleSide};if(maps[n])o.map=maps[n];if(L){o.lightMap=L;o.lightMapIntensity=R*Math.PI}
let m;
if(GLOW[n]){const[a,b,c,s]=GLOW[n];m=new T.MeshBasicMaterial({color:new T.Color(a*s,b*s,c*s),side:T.DoubleSide})}
else if(n==='Hall Screen Dusk')m=new T.MeshBasicMaterial({map:maps[n],color:new T.Color(1.4,1.4,1.4),side:T.DoubleSide});
else if(n==='Glass')m=new T.MeshBasicMaterial({color:0xdfeef5,transparent:true,opacity:.08,depthWrite:false,side:T.DoubleSide});
else if(n==='Stair Clear Glass'){m=new T.MeshStandardMaterial({color:0xb9d6cd,transparent:true,opacity:.13,roughness:.04,metalness:.35,envMap:E,envMapIntensity:R*1.6,depthWrite:false});m.onBeforeCompile=noIbl}
else if(n==='Brass'){m=new T.MeshStandardMaterial({color:col,roughness:.28,metalness:1,envMap:E,envMapIntensity:R,side:T.DoubleSide});m.onBeforeCompile=noIbl}
else if(GLOSS.has(n)){m=new T.MeshStandardMaterial({...o,roughness:d.rough,metalness:0,envMap:E,envMapIntensity:R});m.onBeforeCompile=noIbl}
else m=new T.MeshBasicMaterial(o);
if(m.isMeshBasicMaterial&&L)m.lightMapIntensity=R*Math.PI;
if(n==='Hall Sheer')Object.assign(m,{transparent:true,opacity:.66,depthWrite:false});
if(n==='Hall Cane')Object.assign(m,{transparent:true,alphaTest:.25});
if(n==='Site Marble Floor')m.onBeforeCompile=floorPatch;
m.customProgramCacheKey=()=>n==='Site Marble Floor'?'floor':GLOSS.has(n)?'gloss':'x';return ms[k]=m}
const un=(s,A)=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new A(u.buffer)};
for(const m of S.meshes){const g=new T.BufferGeometry;g.setAttribute('position',new T.BufferAttribute(un(m.p,Uint16Array),3,true));g.setAttribute('normal',new T.BufferAttribute(un(m.nr,Int8Array),3,true));g.setAttribute('uv',new T.BufferAttribute(un(m.uv,Float32Array),2));if(m.uv2)g.setAttribute('uv1',new T.BufferAttribute(un(m.uv2,Uint16Array),2,true));g.setIndex(new T.BufferAttribute(un(m.i,m.i32?Uint32Array:Uint16Array),1));
// keep normals correct: bake the scale into float positions
const p=g.attributes.position,f=new Float32Array(p.count*3);for(let i=0;i<p.count;i++)for(let k=0;k<3;k++)f[i*3+k]=p.array[i*3+k]/65535*m.size[k]+m.min[k];g.setAttribute('position',new T.BufferAttribute(f,3));
const o=new T.Mesh(g,mat(m.m,m.g));o.matrixAutoUpdate=false;o.renderOrder=m.m==='Hall Sheer'?1:m.m==='Glass'?2:m.m==='Stair Clear Glass'?3:0;sc.add(o)}
sc.add(new T.Mesh(new T.SphereGeometry(60,16,8),new T.MeshBasicMaterial({color:new T.Color(1.5,1.8,2.2),side:T.BackSide})));
// walking
// config.room = [x0,y0,x1,y1]: visitors can only walk inside this rectangle, in the part joined to the first view
if(C.room){const w=S.walk,[a,b,c,d]=C.room,k=[...w.cells].map((v,i)=>{const x=w.x0+(i%w.nx)*w.step,y=w.y0+Math.floor(i/w.nx)*w.step;return v==='1'&&x>=a&&x<=c&&y>=b&&y<=d}),o=Array(k.length).fill('0');let s=-1,m=1e9;k.forEach((v,i)=>{if(!v)return;const e=(w.x0+(i%w.nx)*w.step-C.views[0].at[0])**2+(w.y0+Math.floor(i/w.nx)*w.step-C.views[0].at[1])**2;if(e<m){m=e;s=i}});const q=[s];o[s]='1';while(q.length){const i=q.pop();for(const n of[i%w.nx?i-1:-1,(i+1)%w.nx?i+1:-1,i-w.nx,i+w.nx])if(k[n]&&o[n]==='0'){o[n]='1';q.push(n)}}w.cells=o.join('')}
const W=S.walk,cell=(x,y)=>[Math.round((x-W.x0)/W.step),Math.round((y-W.y0)/W.step)],free=(i,j)=>i>=0&&j>=0&&i<W.nx&&j<W.ny&&W.cells[j*W.nx+i]==='1',ok=(x,y)=>free(...cell(x,y));
function near(x,y){let b=null,bd=1e9;for(let j=0;j<W.ny;j++)for(let i=0;i<W.nx;i++)if(free(i,j)){const X=W.x0+i*W.step,Y=W.y0+j*W.step,d=(X-x)**2+(Y-y)**2;if(d<bd){bd=d;b=[X,Y]}}return b}
const clear=(a,b)=>{const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.05);for(let i=0;i<=n;i++)if(!ok(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n))return false;return true};
function path(a,b){a=near(...a);b=near(...b);const s=cell(...a),e=cell(...b),K=(i,j)=>j*W.nx+i,pv=new Int32Array(W.nx*W.ny).fill(-1),q=[s];pv[K(...s)]=K(...s);for(let h=0;h<q.length;h++){const[i,j]=q[h];if(i===e[0]&&j===e[1])break;for(const[u,v]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const x=i+u,y=j+v;if(free(x,y)&&free(i+u,j)&&free(i,j+v)&&pv[K(x,y)]<0){pv[K(x,y)]=K(i,j);q.push([x,y])}}}
let k=K(...e);if(pv[k]<0)return[b];const r=[];for(;;){r.push([W.x0+(k%W.nx)*W.step,W.y0+Math.floor(k/W.nx)*W.step]);if(pv[k]===k)break;k=pv[k]}r.reverse();const o=[r[0]];for(let i=0;i<r.length-1;){let j=r.length-1;while(j>i+1&&!clear(r[i],r[j]))j--;o.push(r[j]);i=j}return o}
let H=1.6;let px,py,yaw=0,pit=0,zoom=1,route=null,dirty=2,tour=false,cur=-1,wait=0;
const aim=(x,y,v)=>{const dx=v.look[0]-x,dy=v.look[1]-y;return[Math.atan2(-dx,dy),Math.atan2(v.look[2]-(W.floor+H),Math.hypot(dx,dy))]};
const bar=$('#bar');C.views.forEach((v,i)=>{const b=document.createElement('button');b.textContent=v.name;b.onclick=()=>{stopTour();go(i)};bar.append(b)});
const tb=document.createElement('button');tb.textContent='Play tour';tb.onclick=()=>{if(tour)stopTour();else{tour=true;tb.textContent='Stop tour';go((cur+1)%C.views.length)}};bar.prepend(tb);
const stopTour=()=>{tour=false;tb.textContent='Play tour'};
const mark=i=>{cur=i;[...bar.children].slice(1).forEach((b,k)=>b.setAttribute('aria-pressed',k===i))};
function go(i){const v=C.views[i],e=near(...v.at),[y,p]=aim(...e,v);mark(i);bar.children[i+1].scrollIntoView({block:'nearest',inline:'center',behavior:calm?'auto':'smooth'});zoom=1;if(calm){[px,py]=e;yaw=y;pit=p;route=null;dirty=2;wait=4;return}walk(e,y,p)}
function walk(e,y,p){const pts=path([px,py],e);pts[0]=[px,py];let L=[0];for(let i=1;i<pts.length;i++)L.push(L[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));const len=L.at(-1);let dy=null;if(y!=null)dy=Math.atan2(Math.sin(y-yaw),Math.cos(y-yaw));route={pts,L,len,t:0,T:Math.max(y==null?.5:1.6,len/1.5),y0:yaw,dy,p0:pit,p};dirty=2}
[px,py]=near(...C.views[0].at);[yaw,pit]=aim(px,py,C.views[0]);mark(0);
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
function draw(){const a=cam.aspect;let fv=62;if(a<1.2)fv=Math.min(82,2*Math.atan(Math.tan(37*Math.PI/180)/Math.max(a,.45)*.85)*180/Math.PI);cam.fov=2*Math.atan(Math.tan(fv*Math.PI/360)/zoom)*180/Math.PI;if(rn.xr.isPresenting){rig.position.copy(V(px,py,W.floor));rig.rotation.set(0,yaw,0);rn.render(sc,cam);return}rig.position.set(0,0,0);rig.rotation.set(0,0,0);cam.position.copy(V(px,py,W.floor+H));cam.rotation.set(pit,yaw,0);cam.updateProjectionMatrix();cam.updateMatrixWorld();if(pit<.75)mirror();rn.render(sc,cam)}
function loop(n){if(rn.xr.isPresenting){const dt=Math.min(.05,(n-last)/1000);last=n;xrMove(dt);step(dt);draw();return}const dt=Math.min(.05,(n-last)/1000),raw=n-last;last=n;step(dt);if(dirty>0){draw();dirty--;if(route||ptr.size){slow=raw>38&&raw<300?slow+1:Math.max(0,slow-1);if(slow>25&&dpr>1){dpr=Math.max(1,dpr-.35);slow=0;size()}}}}
draw();rn.setAnimationLoop(loop);$('#load').classList.add('off');setTimeout(()=>$('#load').remove(),1000);
$('#hint').textContent=coarse?'Drag to look around. Tap the floor or use the round stick to walk.':'Drag to look around. Click the floor or walk with W A S D; arrows turn, Q / E lower or raise your eye. F = full screen.';$('#hint').classList.add('on');setTimeout(hide,6000);
window.hall={pick(x,y){rc.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),cam);return rc.intersectObjects(sc.children).slice(0,3).map(h=>({m:S.meshes[sc.children.indexOf(h.object)]?.m,p:h.point.toArray().map(v=>+v.toFixed(4)),n:h.face.normal.toArray().map(v=>+v.toFixed(2)),uv:h.uv1&&[h.uv1.x*4096|0,h.uv1.y*4096|0],d:+h.distance.toFixed(4),f:h.faceIndex}))},still(e,t,f,w,h){rn.setPixelRatio(1);rn.setSize(w,h,false);rt.setSize(w/2,h/2);cam.aspect=w/h;cam.fov=f;cam.position.copy(V(...e));cam.up.set(0,1,0);cam.lookAt(V(...t));cam.updateProjectionMatrix();cam.updateMatrixWorld();mirror();rn.render(sc,cam);const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(cv,0,0);size();return x},set(x,y,Y,P){px=x;py=y;yaw=Y;pit=P;route=null;dirty=2},go,get pos(){return[px,py,yaw,pit]},free:ok,near,path,info:rn.info,views:S.views};
}catch(e){console.error(e);$('#msg').textContent='The hall could not open. Please check your internet and reload the page.'}
