import * as THREE from 'three';
// a = direction in the room image (deg), h = compass turn of the image, x/y = place on plan (% of plan image)
const px=x=>(x-150)/490*100, py=y=>(y-80)/640*100;
const R={
 living:{t:'Living',h:90,x:px(540),y:py(549),s:180,to:[['dining',236.6]]},
 dining:{t:'Dining',h:90,x:px(308),y:py(388),s:5,to:[['kitchen',282.6],['bedroom',334.8],['puja',0.2],['living',20.4]]},
 kitchen:{t:'Kitchen',h:90,x:px(328),y:py(308),s:-45,to:[['dining',97.9]]},
 bedroom:{t:'Bedroom',h:90,x:px(511),y:py(278),s:-38,to:[['dining',147]]},
 puja:{t:'Pooja',h:0,x:px(556),y:py(420),s:60,to:[['dining',310.3]]}};
const $=i=>document.getElementById(i), rad=THREE.MathUtils.degToRad;
const r=new THREE.WebGLRenderer({antialias:true});r.setPixelRatio(Math.min(devicePixelRatio,2));r.xr.enabled=true;$('view').append(r.domElement);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(75,1,.1,200);cam.rotation.order='YXZ';scene.add(cam);
const box=new THREE.Group();scene.add(box);
const P={f:[0,0,-1,0,0],r:[1,0,0,0,-90],b:[0,0,1,0,180],l:[-1,0,0,0,90],u:[0,1,0,90,0],d:[0,-1,0,-90,0]},M={};
for(const k in P){const [x,y,z,rx,ry]=P[k],m=new THREE.Mesh(new THREE.PlaneGeometry(100.02,100.02),new THREE.MeshBasicMaterial({toneMapped:false}));m.position.set(x*50,y*50,z*50);m.rotation.set(rad(rx),rad(ry),0);box.add(m);M[k]=m}
const L=new THREE.TextureLoader(),grab=async(u,s)=>{const q=await fetch(u,{signal:s});if(!q.ok)throw Error(q.status);const o=URL.createObjectURL(await q.blob());try{return await L.loadAsync(o)}finally{URL.revokeObjectURL(o)}},get=(u,s,n=3)=>grab(u,s).catch(e=>n>1&&!s?.aborted?new Promise(k=>setTimeout(k,500*(4-n))).then(()=>get(u,s,n-1)):Promise.reject(e)),load=(u,s)=>get(u,s).then(t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=r.capabilities.getMaxAnisotropy();return t});
const url=(n,k,sfx)=>`pano/${n}_${k}${sfx}.jpg?v=5`,warm=q=>Promise.allSettled(q.to.flatMap(([n])=>Object.keys(P).map(k=>fetch(url(n,k,'_s')).then(x=>x.blob()))));
let ac=null;
const set=async(n,sfx,alive)=>{const s=ac.signal,ks=Object.keys(P),ts=await Promise.all(ks.map(k=>load(url(n,k,sfx),s)));if(!alive()){ts.forEach(t=>t.dispose());return}
 ks.forEach((k,i)=>{const m=M[k].material,o=m.map;m.map=ts[i];m.needsUpdate=true;o?.dispose()})};
let cur='',yaw=0,pitch=0,spin=!matchMedia('(prefers-reduced-motion:reduce)').matches,gy=null,tok=0;
const dir=a=>new THREE.Vector3(Math.sin(rad(a)),-.1,-Math.cos(rad(a)));
let spots=[],vrs=[],bad=false;
function label(t){const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');g.fillStyle='rgba(23,19,15,.85)';g.roundRect(4,4,504,120,60);g.fill();g.fillStyle='#fff';g.font='600 58px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(t,256,66);const x=new THREE.CanvasTexture(c);x.colorSpace=THREE.SRGBColorSpace;return x}
async function go(n,keep){if(n===cur||!R[n])return;const me=++tok,q=R[n],alive=()=>me===tok,old=cur;ac?.abort();ac=new AbortController();
 try{await set(n,'_s',alive)}catch(e){if(alive()){bad=true;$('hint').textContent='This room did not load. Check your connection and try again.';$('hint').classList.remove('gone');if(old)set(old,'',alive).catch(()=>{})}return}
 if(!alive())return;if(old||bad){$('hint').classList.add('gone')}bad=false;
 yaw=keep&&old?yaw+rad(R[old].h-q.h)*-1:-rad(q.s);if(!keep)pitch=0;cur=n;
 history.replaceState(null,'','#'+n);$('room').textContent='360° tour – '+q.t;$('load').classList.add('gone');
 document.querySelectorAll('[data-r]').forEach(b=>b.setAttribute('aria-current',b.dataset.r===n));$('cone').style.left=6+q.x/100*($('map').clientWidth-12)+'px';$('cone').style.top=6+q.y/100*($('map').clientHeight-12)+'px';
 $('spots').replaceChildren();vrs.forEach(s=>{s.material.map.dispose();s.material.dispose();box.remove(s)});vrs=[];
 spots=q.to.map(([k,a])=>{const b=document.createElement('button');b.className='spot';b.textContent=R[k].t;b.onclick=()=>go(k,true);$('spots').append(b);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:label(R[k].t),depthTest:false}));s.position.copy(dir(a)).multiplyScalar(20);s.scale.set(5,1.25,1);s.userData.to=k;s.visible=false;box.add(s);vrs.push(s);return{b,v:dir(a)}});
 await warm(q);if(alive())set(n,'',alive).catch(()=>{})}
const btn=(n,p,c)=>{const b=document.createElement('button');b.dataset.r=n;b.className=c;if(c){b.ariaLabel=b.title=R[n].t;b.style.left=`calc(6px + (100% - 12px)*${R[n].x/100})`;b.style.top=`calc(6px + (100% - 12px)*${R[n].y/100})`}else b.textContent=R[n].t;b.onclick=()=>go(n);p.append(b)};
for(const n in R){btn(n,$('rooms'),'');btn(n,$('map'),'dot')}
// looking around
const el=$('view'),pts=new Map();let pd=0;
const stop=()=>{if(spin){spin=false;$('spin').setAttribute('aria-pressed',false)}$('hint').classList.add('gone')};
const zoom=f=>{cam.fov=Math.min(95,Math.max(32,f));cam.updateProjectionMatrix()};
el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);pd=0;stop()});
el.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];pts.set(e.pointerId,[e.clientX,e.clientY]);
 if(pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pd)zoom(cam.fov*pd/d);pd=d;return}
 const k=rad(cam.fov)/innerHeight;yaw+=dx*k;if(!gy)pitch=Math.max(-1.5,Math.min(1.5,pitch+dy*k))});
for(const t of['pointerup','pointercancel'])el.addEventListener(t,e=>{pts.delete(e.pointerId);pd=0});
el.addEventListener('wheel',e=>{e.preventDefault();zoom(cam.fov+e.deltaY*.04)},{passive:false});
addEventListener('keydown',e=>{const k={ArrowLeft:[.08,0],ArrowRight:[-.08,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key];if(k){yaw+=k[0];pitch=Math.max(-1.5,Math.min(1.5,pitch+k[1]));stop()}});
$('spin').setAttribute('aria-pressed',spin);$('spin').onclick=()=>{spin=!spin;$('spin').setAttribute('aria-pressed',spin)};
const root=document.documentElement;if(!(root.requestFullscreen||root.webkitRequestFullscreen))$('full').hidden=true;
$('full').onclick=()=>{const on=document.fullscreenElement||document.webkitFullscreenElement;on?(document.exitFullscreen||document.webkitExitFullscreen).call(document):(root.requestFullscreen||root.webkitRequestFullscreen).call(root)};
// phone motion
const qs=new THREE.Quaternion(),q1=new THREE.Quaternion(-Math.SQRT1_2,0,0,Math.SQRT1_2),eu=new THREE.Euler(),zz=new THREE.Vector3(0,0,1),q0=new THREE.Quaternion();
const onG=e=>{if(e.alpha==null)return;eu.set(rad(e.beta),rad(e.alpha),-rad(e.gamma),'YXZ');qs.setFromEuler(eu).multiply(q1).multiply(q0.setFromAxisAngle(zz,-rad(screen.orientation?.angle||0)));gy=qs};
if(matchMedia('(pointer:coarse)').matches&&window.DeviceOrientationEvent){$('gyro').hidden=false;$('gyro').onclick=async()=>{if(gy||$('gyro').ariaPressed==='true'){removeEventListener('deviceorientation',onG);gy=null;$('gyro').ariaPressed='false';return}
 try{if(DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')return;addEventListener('deviceorientation',onG);$('gyro').ariaPressed='true';stop()}catch(e){}}}
// VR headset
navigator.xr?.isSessionSupported('immersive-vr').then(ok=>{if(ok)$('vr').hidden=false}).catch(()=>{});
$('vr').onclick=async()=>{const s=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});await r.xr.setSession(s)};
const ray=new THREE.Raycaster(),mt=new THREE.Matrix4();ray.camera=cam;
for(const i of[0,1]){const c=r.xr.getController(i);scene.add(c);c.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-8)])));
 c.addEventListener('select',()=>{mt.extractRotation(c.matrixWorld);ray.ray.origin.setFromMatrixPosition(c.matrixWorld);ray.ray.direction.set(0,0,-1).applyMatrix4(mt);const h=ray.intersectObjects(vrs)[0];if(h)go(h.object.userData.to)})}
const size=()=>{if(r.xr.isPresenting)return;r.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()};addEventListener('resize',size);size();if(innerWidth<innerHeight)zoom(85);
const v=new THREE.Vector3(),f=new THREE.Vector3();let last=0;
r.setAnimationLoop(t=>{const dt=Math.min(.1,(t-last)/1000);last=t;const xr=r.xr.isPresenting;vrs.forEach(s=>s.visible=xr);
 if(xr){box.position.setFromMatrixPosition(r.xr.getCamera().matrixWorld)}else{box.position.set(0,0,0);cam.position.set(0,0,0);if(spin)yaw-=dt*.07;
  if(gy){cam.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),yaw).multiply(gy)}else cam.rotation.set(pitch,yaw,0)}
 r.render(scene,cam);if(xr||!cur)return;
 cam.getWorldDirection(f);$('cone').style.transform=`rotate(${Math.atan2(f.x,-f.z)*180/Math.PI+R[cur].h}deg)`;
 for(const s of spots){v.copy(s.v).project(cam);const on=v.z<1&&s.v.dot(f)>0&&Math.abs(v.x)<1.1&&Math.abs(v.y)<1.1;s.b.hidden=!on;if(on)s.b.style.transform=`translate(${(v.x+1)/2*innerWidth}px,${(1-v.y)/2*innerHeight}px) translate(-50%,-50%)`}});
const st=location.hash.slice(1);go(R[st]?st:'living');setTimeout(()=>{if(!bad)$('hint').classList.add('gone')},7000);
