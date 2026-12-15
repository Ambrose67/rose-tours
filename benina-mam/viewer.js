import * as T from 'three';
const $=s=>document.querySelector(s),cv=$('#view'),coarse=matchMedia('(pointer:coarse)').matches,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const P=await (await fetch('points.json')).json(),byId=Object.fromEntries(P.map(p=>[p.id,p]));
// links both ways
for(const p of P)for(const l of p.links)if(byId[l]&&!byId[l].links.includes(p.id))byId[l].links.push(p.id);
const rn=new T.WebGLRenderer({canvas:cv,antialias:true});rn.setPixelRatio(Math.min(devicePixelRatio,2));rn.xr.enabled=true;rn.xr.setReferenceSpaceType('local');
rn.outputColorSpace=T.SRGBColorSpace;
const sc=new T.Scene,cam=new T.PerspectiveCamera(70,1,.05,100);cam.rotation.order='YXZ';
// blender (x,y,z up) -> three
const V=(x,y,z)=>new T.Vector3(x,z,-y);
// equirect sphere, blender camera convention (image centre = +X, right = -Y)
const U={a:{value:null},b:{value:null},k:{value:0}};
const sm=new T.ShaderMaterial({uniforms:U,side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`varying vec3 d;uniform sampler2D a,b;uniform float k;
vec2 uv(vec3 n){float az=atan(-n.z,n.x);return vec2(.5-az/6.2831853,.5+asin(clamp(n.y,-1.,1.))/3.1415927);}
void main(){vec3 n=normalize(d);vec2 t=uv(n);vec4 c=texture2D(a,t);if(k>0.)c=mix(c,texture2D(b,t),k);gl_FragColor=c;}`});
const sph=new T.Mesh(new T.SphereGeometry(50,96,48),sm);sc.add(sph);
const loader=new T.TextureLoader(),cache={};
const pano=id=>cache[id]||(cache[id]=new Promise((ok,no)=>loader.load(`pano/${id}.jpg`,t=>{t.colorSpace=T.SRGBColorSpace;t.minFilter=T.LinearFilter;t.generateMipmaps=false;t.anisotropy=4;ok(t)},undefined,no)));
// hotspots
const hs=new T.Group;sc.add(hs);
const disc=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.strokeStyle='#fff';x.lineWidth=9;x.beginPath();x.arc(64,64,52,0,7);x.stroke();x.fillStyle='rgba(243,230,200,.55)';x.beginPath();x.arc(64,64,34,0,7);x.fill();const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t})();
function label(s){const c=document.createElement('canvas'),x=c.getContext('2d');x.font='600 44px Avenir Next,Segoe UI,sans-serif';const w=Math.ceil(x.measureText(s).width)+48;c.width=w;c.height=72;x.font='600 44px Avenir Next,Segoe UI,sans-serif';x.fillStyle='rgba(30,26,21,.78)';x.beginPath();x.roundRect(0,0,w,72,36);x.fill();x.fillStyle='#fff';x.textBaseline='middle';x.fillText(s,24,38);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const m=new T.Sprite(new T.SpriteMaterial({map:t,depthTest:false,transparent:true}));m.scale.set(w/72*.24,.24,1);return m}
let cur=null,busy=false;
function build(p){hs.clear();for(const id of p.links){const q=byId[id];if(!q)continue;const d=new T.Vector3(q.eye[0]-p.eye[0],q.eye[2]-1.45-p.eye[2],-(q.eye[1]-p.eye[1]));let L=Math.hypot(d.x,d.z);
// put marker on the floor toward the room (max 3.2 m away); for other floors, toward the stairs at eye level
const g=new T.Group;let pos;if(Math.abs(d.y+1.45)>.8){pos=d.clone().normalize().multiplyScalar(3)}else{const r=Math.min(L,3.2)/L;pos=new T.Vector3(d.x*r,-1.5,d.z*r)}
const m=new T.Mesh(new T.CircleGeometry(.28,40),new T.MeshBasicMaterial({map:disc,transparent:true,depthTest:false,side:T.DoubleSide}));m.lookAt(pos.clone().negate());if(Math.abs(d.y+1.45)<=.8)m.rotation.set(-Math.PI/2,0,0);g.add(m);const lb=label(q.name);lb.position.y=.38;g.add(lb);g.position.copy(pos);g.userData.id=id;m.userData.id=id;lb.userData.id=id;m.renderOrder=lb.renderOrder=5;hs.add(g)}}
const fade=(k,t)=>new Promise(ok=>{const s=performance.now();const f=n=>{const e=Math.min(1,(n-s)/t);U.k.value=k(e);e<1?requestAnimationFrame(f):ok()};requestAnimationFrame(f)});
let yaw=0,pit=0,fov=70;
function aim(p){const dx=p.look[0]/1000-p.eye[0],dy=p.look[1]/1000-p.eye[1],dz=p.look[2]/1000-p.eye[2];yaw=Math.atan2(-dx,dy)-Math.PI/2+Math.PI/2;
// three: forward -Z; blender (dx,dy) -> three (dx,-dy)
yaw=Math.atan2(-dx,dy);pit=Math.atan2(dz,Math.hypot(dx,dy))}
async function go(id,keepView){if(busy||(cur&&cur.id===id))return;busy=true;const p=byId[id];const t=await pano(id);
if(!cur){U.a.value=t;U.k.value=0}else{U.b.value=t;hs.visible=false;await fade(e=>e*e*(3-2*e),calm?1:550);U.a.value=t;U.k.value=0;U.b.value=null}
if(!keepView||!cur)aim(p);cur=p;build(p);hs.visible=true;$('#room').textContent=p.name;[...bar.querySelectorAll('button')].forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===id));busy=false;for(const l of p.links)pano(l)}
// room bar grouped by floor
const bar=$('#bar');let lastF=null;
for(const p of P){const f=p.lv>3?'First floor':p.lv>.5?'Stairs':'Ground floor';if(f!==lastF){const b=document.createElement('b');b.textContent=f;bar.append(b);lastF=f}const b=document.createElement('button');b.textContent=p.name;b.dataset.id=p.id;b.onclick=()=>go(p.id);bar.append(b)}
// full screen
const fsb=$('#fs'),el=document.documentElement,fsOn=()=>document.fullscreenElement||document.webkitFullscreenElement;
fsb.onclick=()=>{if(fsOn())(document.exitFullscreen||document.webkitExitFullscreen).call(document);else{const r=el.requestFullscreen||el.webkitRequestFullscreen;if(r)r.call(el,{navigationUI:'hide'});else{hint('On iPhone: tap Share, then "Add to Home Screen" to open it full screen.');}}};
const upd=()=>{fsb.textContent=fsOn()?'✕ Exit full screen':'⛶ Full screen'};document.addEventListener('fullscreenchange',upd);document.addEventListener('webkitfullscreenchange',upd);
// VR (WebXR)
const vrb=$('#vr');let xs=null;
if(navigator.xr)navigator.xr.isSessionSupported('immersive-vr').then(ok=>{if(!ok)return;vrb.hidden=false;vrb.onclick=async()=>{if(xs){xs.end();return}xs=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});xs.addEventListener('end',()=>{xs=null;vrb.textContent='VR headset';size()});await rn.xr.setSession(xs);vrb.textContent='Exit VR'}}).catch(()=>{});
const rc=new T.Raycaster,tmp=new T.Matrix4;
for(let i=0;i<2;i++){const c=rn.xr.getController(i);const ln=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3,new T.Vector3(0,0,-6)]),new T.LineBasicMaterial({color:0xf3e6c8}));c.add(ln);sc.add(c);
c.addEventListener('select',()=>{tmp.identity().extractRotation(c.matrixWorld);rc.ray.origin.setFromMatrixPosition(c.matrixWorld);rc.ray.direction.set(0,0,-1).applyMatrix4(tmp);const h=rc.intersectObjects(hs.children,true)[0];if(h)go(h.object.userData.id,true)})}
// look + tap
const ptr=new Map;let moved=0,pinch=0;
const hide=()=>$('#hint').classList.remove('on');function hint(s){$('#hint').textContent=s;$('#hint').classList.add('on');setTimeout(hide,5000)}
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);if(ptr.size===1)moved=0;pinch=0;cv.classList.add('drag');hide()};
cv.onpointermove=e=>{const p=ptr.get(e.pointerId);if(!p){hover(e);return}const dx=e.clientX-p[0],dy=e.clientY-p[1];ptr.set(e.pointerId,[e.clientX,e.clientY]);moved+=Math.abs(dx)+Math.abs(dy);
if(ptr.size===2){const[a,b]=[...ptr.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)setFov(fov*pinch/d);pinch=d}else{const k=fov*Math.PI/180/innerHeight;yaw+=dx*k;pit=Math.max(-1.45,Math.min(1.45,pit+dy*k))}};
const pick=e=>{rc.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),cam);return rc.intersectObjects(hs.children,true)[0]};
const hover=e=>cv.classList.toggle('over',!!pick(e));
cv.onpointerup=cv.onpointercancel=e=>{const tap=ptr.size===1&&moved<=6&&e.type==='pointerup';ptr.delete(e.pointerId);pinch=0;if(!ptr.size)cv.classList.remove('drag');if(!tap)return;const h=pick(e);if(h)go(h.object.userData.id,true)};
const setFov=f=>{fov=Math.max(35,Math.min(95,f))};cv.addEventListener('wheel',e=>{e.preventDefault();setFov(fov*Math.exp(e.deltaY*.001))},{passive:false});
const keys={};let prev=null;addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey)return;const k=e.key.toLowerCase();keys[e.key]=1;keys[k]=1;if(k==='f')fsb.click();
if(k==='w'&&cur){const f=new T.Vector3(0,0,-1).applyEuler(new T.Euler(0,yaw,0,'YXZ'));let best=null,bd=.35;for(const g of hs.children){const d=g.position.clone().setY(0).normalize().dot(f);if(d>bd){bd=d;best=g.userData.id}}if(best){prev=cur.id;go(best,true)}}
if(k==='s'&&prev&&cur&&cur.links.includes(prev)){const t=prev;prev=cur.id;go(t,true)}});addEventListener('keyup',e=>{keys[e.key]=0;keys[e.key.toLowerCase()]=0});
function size(){if(rn.xr.isPresenting)return;rn.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}addEventListener('resize',size);size();
let last=performance.now();
rn.setAnimationLoop(n=>{const dt=Math.min(.05,(n-last)/1000);last=n;yaw+=((keys.ArrowLeft||keys.a?1:0)-(keys.ArrowRight||keys.d?1:0))*1.4*dt;pit=Math.max(-1.45,Math.min(1.45,pit+((keys.ArrowUp?1:0)-(keys.ArrowDown?1:0))*1*dt));
if(!rn.xr.isPresenting){cam.fov=fov;cam.updateProjectionMatrix();cam.rotation.set(pit,yaw,0)}
const s=1+.06*Math.sin(n/350);hs.children.forEach(g=>g.children[0].scale.setScalar(s));rn.render(sc,cam)});
// start
const tr=$('#track i');tr.style.width='30%';
try{await go(P[0].id);tr.style.width='100%';$('#load').classList.add('off');setTimeout(()=>$('#load').remove(),1000);
hint(coarse?'Drag to look around. Tap the round floor markers to walk into the next room.':'Drag to look around. Click the round floor markers, or press W to walk to the room you face (A / D turn, S back, F full screen).')}
catch(e){console.error(e);$('#msg').textContent='The walkthrough could not open. Please check your internet and reload.'}
window.tour={go,get view(){return[yaw,pit,fov]},set(y,p){yaw=y;pit=p},P};
