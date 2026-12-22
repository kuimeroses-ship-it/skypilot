import * as THREE from 'three';
(() => {
const $ = id => document.getElementById(id);
const stage = $('stage'), ov = $('ov');
const V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
stage.prepend(renderer.domElement);
const hud = document.createElement('canvas'); stage.insertBefore(hud, $('white').nextSibling); hud.style.pointerEvents='none';
const ctx = hud.getContext('2d');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 16/9, 0.5, 90000);
const SUN = new V3(0.25, 0.07, -1).normalize();
const FOGC = new THREE.Color(0xd99a78);
scene.fog = new THREE.Fog(FOGC, 3000, 30000);

// ---------- World layout ----------
const RWY_LEN = 3000, RWY_W = 45;
const AIRPORTS = [ { code:'AMB', name:'Amberfield', x:0, z:0 }, { code:'BLC', name:'Bluecrest', x:4000, z:-24000 } ];
const DEST = AIRPORTS[1];

// ---------- Noise & terrain height ----------
function hash(x,y){ const s = Math.sin(x*127.1 + y*311.7)*43758.5453; return s - Math.floor(s); }
function vnoise(x,y){ const ix=Math.floor(x), iy=Math.floor(y); let fx=x-ix, fy=y-iy; fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy);
  const a=hash(ix,iy), b=hash(ix+1,iy), c=hash(ix,iy+1), d=hash(ix+1,iy+1); return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy; }
function fbm(x,y){ let v=0, a=.5; for(let i=0;i<5;i++){ v+=a*vnoise(x,y); x=x*2.03+1.7; y=y*2.03+9.2; a*=.5; } return v; }
function airportMask(x,z){ let m=1; for(const ap of AIRPORTS){ const dx=Math.max(0,Math.abs(x-ap.x)-300), dz=Math.max(0,Math.abs(z-ap.z)-RWY_LEN/2-400);
  m=Math.min(m, smooth(Math.hypot(dx,dz), 600, 4500)); } return m; }
function terrainH(x,z){ const n=fbm(x/5000+3, z/5000+7); const ridge = Math.max(0, n*1500 - 520); return (ridge + fbm(x/900,z/900)*40) * airportMask(x,z); }
function onRunway(x,z){ for(const ap of AIRPORTS){ if(Math.abs(x-ap.x)<RWY_W/2+8 && Math.abs(z-ap.z)<RWY_LEN/2+60) return ap; } return null; }

// ---------- Sky ----------
const sky = new THREE.Mesh(new THREE.SphereGeometry(80000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN } },
  vertexShader: `varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 sun; varying vec3 d;
  void main(){ float h=d.y; float s=max(dot(d,sun),0.);
    vec3 top=vec3(.10,.22,.52), mid=vec3(.36,.50,.78), hor=vec3(1.0,.62,.30);
    float facing=.5+.5*dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(sun.x,0.,sun.z)));
    hor=mix(vec3(.85,.58,.55),hor,facing);
    vec3 c=mix(hor,mid,smoothstep(0.,.25,h)); c=mix(c,top,smoothstep(.2,.8,h));
    c=mix(c,vec3(.85,.6,.47),smoothstep(0.,-.1,h));
    c+=vec3(1.,.6,.25)*pow(s,8.)*.6+vec3(1.,.85,.6)*pow(s,300.)*3.+vec3(1.,.95,.8)*smoothstep(.9993,.9997,s)*4.;
    gl_FragColor=vec4(c,1.); }` }));
scene.add(sky);

// ---------- Lights ----------
scene.add(new THREE.HemisphereLight(0x8fa8e0, 0x806050, 1.0));
const sunL = new THREE.DirectionalLight(0xffc080, 3.0); sunL.position.copy(SUN).multiplyScalar(1000); scene.add(sunL);

// ---------- Terrain ----------
(function(){ const W=56000, H=60000, SX=280, SZ=300;
  const g = new THREE.PlaneGeometry(W, H, SX, SZ); g.rotateX(-Math.PI/2); g.translate(2000, 0, -12000);
  const p = g.attributes.position, col = new Float32Array(p.count*3), c = new THREE.Color();
  const grass=new THREE.Color(0x5d7a3a), dry=new THREE.Color(0x9a8a55), rock=new THREE.Color(0x7d6a5e), snow=new THREE.Color(0xf2e8e4), field=new THREE.Color(0x7a9448);
  for(let i=0;i<p.count;i++){ const x=p.getX(i), z=p.getZ(i), h=terrainH(x,z); p.setY(i,h);
    const v=fbm(x/700,z/700); c.copy(grass).lerp(field, smooth(v,.4,.6)).lerp(dry, smooth(v,.62,.75));
    c.lerp(rock, smooth(h,250,600)); c.lerp(snow, smooth(h,750,950)); col.set([c.r,c.g,c.b], i*3); }
  g.setAttribute('color', new THREE.BufferAttribute(col,3)); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors:true })));
})();

// ---------- Airports ----------
function rwyTex(){ const c=document.createElement('canvas'); c.width=64; c.height=1024; const g=c.getContext('2d');
  g.fillStyle='#3a3a3e'; g.fillRect(0,0,64,1024);
  for(let i=0;i<3000;i++){ g.fillStyle=`rgba(${Math.random()<.5?0:255},${Math.random()<.5?0:255},255,.04)`; g.fillRect(Math.random()*64,Math.random()*1024,2,2); }
  g.fillStyle='#eee'; for(let y=40;y<984;y+=40) g.fillRect(31,y,2,20);
  g.fillRect(2,0,2,1024); g.fillRect(60,0,2,1024);
  for(let i=0;i<8;i++){ g.fillRect(6+i*3.2,4,2,22); g.fillRect(36+i*3.2,4,2,22); g.fillRect(6+i*3.2,998,2,22); g.fillRect(36+i*3.2,998,2,22); }
  g.fillRect(14,140,8,30); g.fillRect(42,140,8,30); g.fillRect(14,854,8,30); g.fillRect(42,854,8,30);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t; }
const rt = rwyTex();
const lightMatW = new THREE.MeshBasicMaterial({ color:0xfff2c0 }), lightMatG=new THREE.MeshBasicMaterial({color:0x40ff70}), lightMatR=new THREE.MeshBasicMaterial({color:0xff3030});
for (const ap of AIRPORTS){ const g=new THREE.Group(); g.position.set(ap.x,0,ap.z);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(600, RWY_LEN+500), new THREE.MeshLambertMaterial({color:0x6f7a55})); apron.rotation.x=-Math.PI/2; apron.position.y=.05; g.add(apron);
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(RWY_W, RWY_LEN), new THREE.MeshLambertMaterial({map:rt})); rw.rotation.x=-Math.PI/2; rw.position.y=.15; g.add(rw);
  const tw = new THREE.Mesh(new THREE.PlaneGeometry(22, RWY_LEN*.8), new THREE.MeshLambertMaterial({color:0x48484c})); tw.rotation.x=-Math.PI/2; tw.position.set(-140,.12,0); g.add(tw);
  const ld = new THREE.SphereGeometry(1.1,6,4);
  for(let z=-RWY_LEN/2; z<=RWY_LEN/2; z+=60) for(const sx of [-1,1]){ const l=new THREE.Mesh(ld, lightMatW); l.position.set(sx*(RWY_W/2+2),.6,z); g.add(l); }
  for(let x=-RWY_W/2; x<=RWY_W/2; x+=5){ const a=new THREE.Mesh(ld,lightMatG); a.position.set(x,.6,RWY_LEN/2+3); g.add(a); const b=new THREE.Mesh(ld,lightMatR); b.position.set(x,.6,-RWY_LEN/2-3); g.add(b); }
  for(let i=1;i<=12;i++){ const l=new THREE.Mesh(new THREE.SphereGeometry(1.8,6,4), lightMatW); l.position.set(0,2,RWY_LEN/2+i*60); g.add(l); }
  // PAPI-ish
  for(let i=0;i<4;i++){ const l=new THREE.Mesh(ld, i<2?lightMatW:lightMatR); l.position.set(-RWY_W/2-15-i*8,.8,RWY_LEN/2-350); g.add(l); }
  const bm = new THREE.MeshLambertMaterial({color:0xc8c0b8}), gm=new THREE.MeshLambertMaterial({color:0x6688aa});
  const term = new THREE.Mesh(new THREE.BoxGeometry(60, 18, 400), bm); term.position.set(-260,9,100); g.add(term);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(61, 6, 380), gm); glass.position.set(-260,11,100); g.add(glass);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(4,5,45,12), bm); tower.position.set(-200,22,-300); g.add(tower);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(8,6,8,12), gm); cab.position.set(-200,49,-300); g.add(cab);
  for(let i=0;i<4;i++){ const h=new THREE.Mesh(new THREE.BoxGeometry(70,22,60), new THREE.MeshLambertMaterial({color:0x9a8f86})); h.position.set(-270, 11, -700-i*90); g.add(h); }
  scene.add(g); }

// ---------- Clouds (fly-through puffs) ----------
function puffTex(){ const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d');
  for(let i=0;i<14;i++){ const x=30+Math.random()*68,y=40+Math.random()*50,r=18+Math.random()*26;
    const gr=g.createRadialGradient(x,y-r*.3,0,x,y,r); gr.addColorStop(0,'rgba(255,238,215,.9)'); gr.addColorStop(.6,'rgba(240,180,150,.5)'); gr.addColorStop(1,'rgba(200,150,160,0)');
    g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,7); g.fill(); }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t; }
const ptex=puffTex(), puffs=[], CL_SPAN=9000;
for(let i=0;i<420;i++){ const m=new THREE.Sprite(new THREE.SpriteMaterial({map:ptex,transparent:true,depthWrite:false,fog:true,opacity:.9}));
  const s=250+Math.random()*700; m.scale.set(s*1.7,s,1);
  // clustered: denser in patches
  let x,z; do { x=(Math.random()-.5)*2*CL_SPAN; z=(Math.random()-.5)*2*CL_SPAN; } while(fbm(x/3000,z/3000)<.45 && Math.random()<.85);
  m.position.set(x, 1350+Math.random()*500, z); m.userData.r=s*.45; scene.add(m); puffs.push(m); }

// ---------- Airliner ----------
function airliner(){ const g=new THREE.Group();
  const white=new THREE.MeshStandardMaterial({color:0xf2f2f4,metalness:.55,roughness:.3});
  const blue=new THREE.MeshStandardMaterial({color:0x1c2f8a,metalness:.4,roughness:.35});
  const dark=new THREE.MeshStandardMaterial({color:0x222233,metalness:.6,roughness:.3});
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(1.8,26,8,20),white); body.rotation.x=Math.PI/2; g.add(body);
  const ws=new THREE.Mesh(new THREE.BoxGeometry(2,.45,.7),dark); ws.position.set(0,.9,-13.6); ws.rotation.x=.5; g.add(ws);
  const win=new THREE.Mesh(new THREE.BoxGeometry(3.65,.22,18),dark); win.position.set(0,.6,-2); g.add(win);
  const sh=new THREE.Shape(); sh.moveTo(0,3); sh.lineTo(19,-6); sh.lineTo(19.6,-7.6); sh.lineTo(0,-2); sh.lineTo(0,3);
  for(const sx of [1,-1]){ const w=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.35,bevelEnabled:false}),white);
    w.rotation.x=-Math.PI/2; w.scale.x=sx; w.position.set(0,-.8,-1); g.add(w);
    const tip=new THREE.Mesh(new THREE.BoxGeometry(.15,1.8,1.2),blue); tip.position.set(sx*19.4,.1,7); tip.rotation.z=-sx*.3; g.add(tip);
    const eng=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1,4,20,1,true),blue); eng.rotation.x=Math.PI/2; eng.position.set(sx*6.5,-2.1,-2.4); g.add(eng);
    const fan=new THREE.Mesh(new THREE.CircleGeometry(1.1,20),dark); fan.position.set(sx*6.5,-2.1,-4.4); fan.rotation.y=Math.PI; g.add(fan);
    const hs=new THREE.Mesh(new THREE.BoxGeometry(7,.2,2.4),white); hs.position.set(sx*3.8,.4,12.5); hs.rotation.y=sx*.35; g.add(hs);
    const gear=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,2.2),dark); gear.position.set(sx*3,-2.6,1); g.add(gear);
    const wh=new THREE.Mesh(new THREE.CylinderGeometry(.6,.6,.8,12),dark); wh.rotation.z=Math.PI/2; wh.position.set(sx*3,-3.6,1); g.add(wh); }
  const ng=new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,2),dark); ng.position.set(0,-2.6,-11); g.add(ng);
  const nw=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,.5,10),dark); nw.rotation.z=Math.PI/2; nw.position.set(0,-3.7,-11); g.add(nw);
  const fin=new THREE.Shape(); fin.moveTo(0,0); fin.lineTo(5,0); fin.lineTo(7,7.5); fin.lineTo(5,7.5); fin.lineTo(0,0);
  const tail=new THREE.Mesh(new THREE.ExtrudeGeometry(fin,{depth:.3,bevelEnabled:false}),blue); tail.rotation.y=-Math.PI/2; tail.position.set(.15,1.2,8.5); g.add(tail);
  g.userData.strobe=[]; for(const sx of [1,-1]){ const l=new THREE.Mesh(new THREE.SphereGeometry(.28,8,6),new THREE.MeshBasicMaterial({color:sx>0?0x30ff60:0xff3030})); l.position.set(sx*19.7,-.5,7.4); g.add(l); g.userData.strobe.push(l); }
  return g; }
const plane = airliner(); scene.add(plane);
const GEAR_H = 4.1; // ground to body origin

// ---------- Flight model ----------
const MASS=60000, G=9.81, AREA=125, RHO0=1.225, TMAX=250000;
const P = { pos:new V3(), vel:new V3(), q:new THREE.Quaternion(), thr:0, flaps:false, brake:false, onGround:true, aoa:0, stall:false,
  pitch:0, bank:0, hdg:0, ias:0, vs:0, agl:0, time:0, maxAlt:0, tdFpm:0 };
const fwd=new V3(), up=new V3(), right=new V3(), tmp=new V3(), tmp2=new V3();
function axes(){ fwd.set(0,0,-1).applyQuaternion(P.q); up.set(0,1,0).applyQuaternion(P.q); right.set(1,0,0).applyQuaternion(P.q); }
let mode='title', crashMsg='';
function reset(){ const ap=AIRPORTS[0]; P.pos.set(ap.x, GEAR_H, ap.z+RWY_LEN/2-120); P.vel.set(0,0,0); P.q.identity();
  Object.assign(P,{thr:0,flaps:true,brake:false,onGround:true,stall:false,time:0,maxAlt:0,tdFpm:0}); P.airborne=false; crashMsg=''; tilt=0;
  $('bFlap').classList.toggle('on',P.flaps); }
let tilt=0;
function step(dt, ctl){
  axes();
  const spd = P.vel.length();
  const rho = RHO0*Math.exp(-P.pos.y/9000);
  // angle of attack & sideslip
  const vf=P.vel.dot(fwd), vu=P.vel.dot(up), vr=P.vel.dot(right);
  P.aoa = spd>5 ? Math.atan2(-vu, Math.max(vf,1)) : 0;
  const a = P.aoa, CLMAX = P.flaps?1.9:1.4, STALL_A = P.flaps?.24:.27;
  let CL = (P.flaps?.55:.25) + 5.0*a;
  if (a > STALL_A) { CL = Math.max(0.3, CLMAX - (a-STALL_A)*6); }
  CL = Math.min(CL, CLMAX); if (a < -.25) CL = -0.5;
  P.stall = !P.onGround && a > STALL_A && spd>10;
  const qd = .5*rho*spd*spd;
  const CD = 0.032 + (P.flaps?.035:0) + 0.045*CL*CL + (P.onGround?0.01:0);
  const F = new V3();
  // thrust (decays a bit with altitude)
  F.addScaledVector(fwd, TMAX*P.thr*(rho/RHO0*.6+.4));
  if (spd>1){ tmp.copy(P.vel).normalize(); F.addScaledVector(tmp, -qd*AREA*CD);
    tmp2.crossVectors(right, P.vel).normalize(); F.addScaledVector(tmp2, qd*AREA*CL);
    F.addScaledVector(right, -vr*Math.abs(vr)*rho*AREA*.6); }
  F.y -= MASS*G;
  // control rates (body axes)
  const eff = clamp(spd/80, 0, 1.2);
  let pr = ctl.pitch*0.55*eff, rr = -ctl.roll*1.1*eff, yr = -ctl.yaw*0.25*eff;
  if (!P.onGround){ pr += -a*1.2*eff*0 ; pr -= (a-0.06)*0.9*eff;  // weathervane in pitch toward trimmed AoA
    yr += Math.atan2(vr, Math.max(vf,1))*-1.5*eff;
    if (P.stall){ pr -= 0.35; rr += Math.sin(P.time*3)*0.25; } }
  else { yr = -(ctl.yaw + ctl.roll)*0.22*clamp(spd/15,0,1) - 0*0; rr = 0; }
  const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(pr*dt, yr*dt, rr*dt, 'YXZ'));
  P.q.multiply(dq).normalize();
  // integrate
  P.vel.addScaledVector(F, dt/MASS); P.pos.addScaledVector(P.vel, dt);
  // ground interaction
  const gh = terrainH(P.pos.x, P.pos.z), ap = onRunway(P.pos.x, P.pos.z);
  const groundY = (ap?0:gh) + GEAR_H;
  axes();
  P.pitch=Math.asin(clamp(fwd.y,-1,1)); P.bank=Math.atan2(-right.y, up.y);
  if (P.pos.y <= groundY){
    const vsImpact = -P.vel.y, gs = Math.hypot(P.vel.x,P.vel.z);
    if (!P.onGround){
      P.tdFpm = vsImpact*196.85;
      if (vsImpact > 5.5) return crash(`Hard impact: ${Math.round(P.tdFpm)} ft/min`);
      if (Math.abs(P.bank) > .26) return crash('Wingtip strike — wings not level');
      if (P.pitch < -.06) return crash('Nose-first impact');
      if (!ap && gs > 30) return crash(gh>20 ? 'Flew into terrain' : 'Off-field landing');
      flash(P.airborne ? `Touchdown ${Math.round(P.tdFpm)} ft/min` : '');
    }
    if (!ap && gs > 30) return crash('Ran off the runway');
    P.onGround = true; P.pos.y = groundY; if (P.vel.y<0) P.vel.y = 0;
    // tyres: kill sideways, rolling resistance, brakes
    const h = tmp.set(fwd.x,0,fwd.z).normalize(); const along = P.vel.x*h.x + P.vel.z*h.z;
    let nv = along - Math.sign(along)*Math.min(Math.abs(along), (0.25 + (P.brake?2.6:0))*dt);
    P.vel.x = h.x*nv; P.vel.z = h.z*nv;
    // keep wings level / nose not below horizon on gear
    const e = new THREE.Euler().setFromQuaternion(P.q,'YXZ');
    e.z *= Math.max(0,1-dt*6); if (e.x < 0) e.x *= Math.max(0,1-dt*5);
    if (spd < 60 && e.x>0) e.x = Math.max(0, e.x - dt*.12); // can't rotate until fast
    P.q.setFromEuler(e);
  } else if (P.pos.y > groundY + 0.5) { if (P.onGround && P.pos.y>groundY+3){ P.onGround=false; if(!P.airborne){ P.airborne=true; flash('Positive rate — airborne!'); } } }
  P.ias = spd*1.944*Math.sqrt(rho/RHO0); P.vs = P.vel.y*196.85; P.agl = P.pos.y-GEAR_H-(ap?0:gh);
  P.hdg = (THREE.MathUtils.radToDeg(Math.atan2(fwd.x, -fwd.z))+360)%360; P.maxAlt=Math.max(P.maxAlt,P.pos.y);
  P.time += dt;
  if (P.onGround && P.airborne && ap===DEST && spd < 3) win();
  if (P.onGround && P.airborne && ap===AIRPORTS[0] && spd < 3) { mode='over'; showOver('Back at Amberfield', 'You landed where you started. Bluecrest is 13 nm north (heading ~010).'); }
}
function crash(m){ crashMsg=m; mode='crash'; P.vel.multiplyScalar(0); tilt=0; chime(false);
  setTimeout(()=>showOver('Crashed', m+'. Everyone walks away — try again.'), 1400); }
function win(){ mode='over'; const f=P.tdFpm; const grade = f<180?'Butter! ★★★':f<400?'Smooth ★★':f<700?'Firm ★':'Hard';
  const t=Math.round(P.time); chime(true);
  showOver('Welcome to Bluecrest', `Landed in ${Math.floor(t/60)}m ${t%60}s · touchdown ${Math.round(f)} ft/min · ${grade}<br>Max altitude ${Math.round(P.maxAlt*3.281).toLocaleString()} ft`); }
function showOver(h,p){ stage.classList.remove('playing'); setAudio();
  ov.innerHTML=`<h1>${h}</h1><div style="font-size:12px;letter-spacing:.12em;opacity:.8">SkyPilot Flight Simulator · by 777Games</div><p>${p}</p><div class="go">Tap to fly again</div>`; ov.classList.remove('hide'); }

// ---------- Input ----------
const input={ keys:{}, tx:0, ty:0, roll:0, pitch:0, yaw:0 };
let camMode=0; // 0 chase, 1 cockpit
function toggleCam(){ camMode^=1; }
function startGame(){ audioInit(); reset(); mode='play'; stage.classList.add('playing'); ov.classList.add('hide'); stage.focus(); setAudio(); flash('Throttle up (R or slider) · rotate at 150 kt'); }
ov.addEventListener('pointerdown',e=>{ if(e.pointerType==='touch') stage.classList.add('touch'); startGame(); });
addEventListener('keydown',e=>{ const k=e.code; input.keys[k]=true;
  if(k==='KeyM') toggleMute(); if(k==='KeyC') toggleCam();
  if(k==='KeyG'){ P.flaps=!P.flaps; $('bFlap').classList.toggle('on',P.flaps); flash(P.flaps?'Flaps down':'Flaps up'); }
  if(mode!=='play' && (k==='Space'||k==='Enter')) startGame();
  if(/Arrow|Space|Page/.test(k)) e.preventDefault(); });
addEventListener('keyup',e=>{ input.keys[e.code]=false; });
$('cam').addEventListener('pointerdown',e=>{ e.stopPropagation(); toggleCam(); });
const joy=$('joy'), knob=$('knob'); let joyId=null;
function joyMove(e){ const r=joy.getBoundingClientRect(); let dx=(e.clientX-r.left-r.width/2)/(r.width/2), dy=(e.clientY-r.top-r.height/2)/(r.height/2);
  const l=Math.hypot(dx,dy); if(l>1){dx/=l;dy/=l;} input.tx=dx; input.ty=dy; knob.style.transform=`translate(${dx*80}%,${dy*80}%)`; }
joy.addEventListener('pointerdown',e=>{ joyId=e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
joy.addEventListener('pointermove',e=>{ if(e.pointerId===joyId) joyMove(e); });
const joyEnd=e=>{ if(e.pointerId!==joyId) return; joyId=null; input.tx=input.ty=0; knob.style.transform=''; };
joy.addEventListener('pointerup',joyEnd); joy.addEventListener('pointercancel',joyEnd);
const thr=$('thr'); let thrId=null;
function thrMove(e){ const r=thr.getBoundingClientRect(); P.thr=clamp(1-(e.clientY-r.top)/r.height,0,1); }
thr.addEventListener('pointerdown',e=>{ thrId=e.pointerId; thr.setPointerCapture(e.pointerId); thrMove(e); });
thr.addEventListener('pointermove',e=>{ if(e.pointerId===thrId) thrMove(e); });
thr.addEventListener('pointerup',()=>thrId=null); thr.addEventListener('pointercancel',()=>thrId=null);
$('bFlap').addEventListener('pointerdown',()=>{ P.flaps=!P.flaps; $('bFlap').classList.toggle('on',P.flaps); });
const bb=$('bBrk'); bb.addEventListener('pointerdown',e=>{ input.tbrake=true; bb.classList.add('on'); bb.setPointerCapture(e.pointerId); });
const bbu=()=>{ input.tbrake=false; bb.classList.remove('on'); }; bb.addEventListener('pointerup',bbu); bb.addEventListener('pointercancel',bbu);
stage.addEventListener('pointerdown',e=>{ if(e.pointerType==='touch') stage.classList.add('touch'); });

// ---------- Audio ----------
let ac=null, eng=null, muted=false, focused=true, visible=true, stallBeepT=0;
function audioInit(){ if(ac) return; try{ ac=new (window.AudioContext||window.webkitAudioContext)();
  const len=ac.sampleRate*2, b=ac.createBuffer(1,len,ac.sampleRate), d=b.getChannelData(0); let l=0; for(let i=0;i<len;i++){ l=(l+.02*(Math.random()*2-1))/1.02; d[i]=l*3; }
  const src=ac.createBufferSource(); src.buffer=b; src.loop=true; const f=ac.createBiquadFilter(); f.type='lowpass'; f.frequency.value=400;
  const g=ac.createGain(); g.gain.value=.2; src.connect(f).connect(g).connect(ac.destination); src.start();
  const o=ac.createOscillator(); o.type='sawtooth'; o.frequency.value=180; const og=ac.createGain(); og.gain.value=0; const of=ac.createBiquadFilter(); of.frequency.value=900;
  o.connect(of).connect(og).connect(ac.destination); o.start(); eng={f,g,o,og}; }catch(e){ ac=null; } }
function beep(fr,len,vol=.12){ if(!ac||muted) return; const t=ac.currentTime, o=ac.createOscillator(), g=ac.createGain(); o.frequency.value=fr; g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.001,t+len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t+len); }
function chime(good){ (good?[660,880,1320]:[200,140]).forEach((f,i)=>setTimeout(()=>beep(f,.6,.15),i*120)); }
function setAudio(){ if(!ac) return; if(muted||mode!=='play'||!focused||!visible) ac.suspend(); else ac.resume(); }
function toggleMute(){ muted=!muted; stage.classList.toggle('muted',muted); setAudio(); }
$('mute').addEventListener('pointerdown',e=>{ e.stopPropagation(); toggleMute(); });
addEventListener('blur',()=>{ focused=false; input.keys={}; setAudio(); }); addEventListener('focus',()=>{ focused=true; setAudio(); });
document.addEventListener('visibilitychange',()=>{ visible=!document.hidden; setAudio(); });
new IntersectionObserver(e=>{ visible=e[0].isIntersecting; setAudio(); }).observe(stage);
let msgT=0; function flash(t){ if(!t) return; const m=$('msg'); m.textContent=t; m.style.opacity=1; msgT=2.2; }

// ---------- HUD ----------
let W=0,H=0,DPR=1;
function resize(){ W=stage.clientWidth; H=stage.clientHeight; DPR=Math.min(devicePixelRatio,2); renderer.setSize(W,H,false); hud.width=W*DPR; hud.height=H*DPR;
  camera.aspect=W/H; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(stage); resize();
function box(x,y,w,h){ ctx.fillStyle='rgba(10,14,30,.55)'; ctx.beginPath(); ctx.roundRect(x,y,w,h,6); ctx.fill(); }
function drawHUD(){ ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,W,H); if(mode==='title') return;
  const u=Math.min(W/640, H/360);
  if(camMode===1){ // cockpit frame
    ctx.fillStyle='#1a1c22'; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(W*.07,0); ctx.lineTo(W*.17,H*.72); ctx.lineTo(0,H*.72); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W,0); ctx.lineTo(W*.93,0); ctx.lineTo(W*.83,H*.72); ctx.lineTo(W,H*.72); ctx.fill();
    ctx.fillRect(0,0,W,H*.04); ctx.beginPath(); ctx.moveTo(W*.495,0); ctx.lineTo(W*.505,0); ctx.lineTo(W*.51,H*.72); ctx.lineTo(W*.49,H*.72); ctx.fill();
    const gr=ctx.createLinearGradient(0,H*.7,0,H); gr.addColorStop(0,'#2a2c33'); gr.addColorStop(1,'#15161a'); ctx.fillStyle=gr; ctx.fillRect(0,H*.7,W,H*.3); }
  ctx.font=`700 ${11*u}px -apple-system,Segoe UI,Arial`; ctx.textBaseline='middle'; ctx.textAlign='center';
  // artificial horizon
  const r=46*u, cx=W/2, cy=H-r-10*u;
  ctx.save(); ctx.beginPath(); ctx.arc(cx,cy,r,0,7); ctx.clip(); ctx.translate(cx,cy); ctx.rotate(-P.bank);
  const ppd=r/30, off=THREE.MathUtils.radToDeg(P.pitch)*ppd;
  ctx.fillStyle='#3b7bd0'; ctx.fillRect(-r*2,-r*3+off,r*4,r*3); ctx.fillStyle='#8a5a2e'; ctx.fillRect(-r*2,off,r*4,r*3);
  ctx.strokeStyle='#fff'; ctx.lineWidth=1.5*u; ctx.beginPath(); ctx.moveTo(-r*2,off); ctx.lineTo(r*2,off); ctx.stroke();
  ctx.lineWidth=1*u; for(let d=-30;d<=30;d+=10){ if(!d) continue; const y=off-d*ppd, w=(d%20?8:14)*u; ctx.beginPath(); ctx.moveTo(-w,y); ctx.lineTo(w,y); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle='#ffc040'; ctx.lineWidth=3*u; ctx.beginPath(); ctx.moveTo(cx-r*.6,cy); ctx.lineTo(cx-r*.2,cy); ctx.lineTo(cx-r*.1,cy+6*u); ctx.moveTo(cx+r*.6,cy); ctx.lineTo(cx+r*.2,cy); ctx.lineTo(cx+r*.1,cy+6*u); ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,.7)'; ctx.lineWidth=2*u; ctx.beginPath(); ctx.arc(cx,cy,r,0,7); ctx.stroke();
  // speed & alt boxes
  const bw=62*u, bh=34*u, by=cy-bh/2;
  const sx=cx-r-bw-8*u, ax=cx+r+8*u;
  box(sx,by,bw,bh); box(ax,by,bw,bh);
  ctx.fillStyle=P.stall?'#ff4040':'#fff'; ctx.font=`800 ${15*u}px -apple-system,Arial`; ctx.fillText(Math.round(P.ias)+'', sx+bw/2, by+bh*.42);
  ctx.fillStyle='#fff'; ctx.fillText(Math.round(P.pos.y*3.281/10)*10+'', ax+bw/2, by+bh*.42);
  ctx.font=`600 ${8*u}px -apple-system,Arial`; ctx.fillStyle='#bcd'; ctx.fillText('KT IAS', sx+bw/2, by+bh*.82); ctx.fillText(`FT  ${P.vs>=0?'+':''}${Math.round(P.vs/50)*50} fpm`, ax+bw/2, by+bh*.82);
  // throttle/flaps box under speed
  box(sx,by-bh-6*u,bw,bh); ctx.fillStyle='#ffb060'; ctx.fillRect(sx+5*u, by-bh-6*u+bh-7*u, (bw-10*u)*P.thr, 3*u);
  ctx.fillStyle='#fff'; ctx.font=`700 ${10*u}px -apple-system,Arial`; ctx.fillText(`THR ${Math.round(P.thr*100)}%`, sx+bw/2, by-bh-6*u+bh*.35);
  ctx.font=`600 ${8*u}px -apple-system,Arial`; ctx.fillStyle='#bcd'; ctx.fillText(`FLAPS ${P.flaps?'DN':'UP'}${(P.brake&&P.onGround)?' · BRK':''}`, sx+bw/2, by-bh-6*u+bh*.62);
  // nav box over alt
  const dx=DEST.x-P.pos.x, dz=DEST.z+RWY_LEN/2-P.pos.z, dist=Math.hypot(dx,dz)/1852, brg=(THREE.MathUtils.radToDeg(Math.atan2(dx,-dz))+360)%360;
  box(ax,by-bh-6*u,bw,bh); ctx.fillStyle='#7fe0ff'; ctx.font=`700 ${10*u}px -apple-system,Arial`; ctx.fillText(`BLC ${dist.toFixed(1)} nm`, ax+bw/2, by-bh-6*u+bh*.35);
  ctx.font=`600 ${8*u}px -apple-system,Arial`; ctx.fillStyle='#bcd'; ctx.fillText(`BRG ${String(Math.round(brg)).padStart(3,'0')}° · AGL ${Math.round(Math.max(0,P.agl)*3.281)}`, ax+bw/2, by-bh-6*u+bh*.62);
  // heading tape top
  const tw=200*u, tx=W/2-tw/2, ty=8*u, th=22*u; box(tx,ty,tw,th);
  ctx.save(); ctx.beginPath(); ctx.rect(tx,ty,tw,th); ctx.clip(); ctx.fillStyle='#fff'; ctx.strokeStyle='#fff'; ctx.lineWidth=1;
  const pxd=tw/60; for(let d=Math.floor(P.hdg/5)*5-35; d<=P.hdg+35; d+=5){ const x=W/2+(d-P.hdg)*pxd; const dd=(d+360)%360;
    ctx.beginPath(); ctx.moveTo(x,ty+th); ctx.lineTo(x,ty+th-(dd%10?4:7)*u); ctx.stroke();
    if(dd%10===0){ ctx.font=`600 ${8*u}px -apple-system,Arial`; ctx.fillText(({0:'N',90:'E',180:'S',270:'W'})[dd]||String(dd/10).padStart(2,'0'), x, ty+th*.38); } }
  let bd=((brg-P.hdg+540)%360)-180; const bx=W/2+clamp(bd,-29,29)*pxd; ctx.fillStyle='#7fe0ff'; ctx.beginPath(); ctx.moveTo(bx,ty+th); ctx.lineTo(bx-4*u,ty+th-6*u); ctx.lineTo(bx+4*u,ty+th-6*u); ctx.fill();
  ctx.restore(); ctx.fillStyle='#ffc040'; ctx.beginPath(); ctx.moveTo(W/2,ty+th+5*u); ctx.lineTo(W/2-4*u,ty+th+11*u); ctx.lineTo(W/2+4*u,ty+th+11*u); ctx.fill();
  ctx.fillStyle='#fff'; ctx.font=`800 ${10*u}px -apple-system,Arial`; ctx.fillText(String(Math.round(P.hdg)%360).padStart(3,'0')+'°', W/2, ty+th+20*u);
  // destination marker projected
  tmp.set(DEST.x, 30, DEST.z+RWY_LEN/2).project(camera);
  if(tmp.z<1 && Math.abs(tmp.x)<1 && Math.abs(tmp.y)<1){ const mx=(tmp.x+1)/2*W, my=(1-tmp.y)/2*H; ctx.strokeStyle='#7fe0ff'; ctx.lineWidth=2*u;
    ctx.beginPath(); ctx.moveTo(mx,my-8*u); ctx.lineTo(mx+8*u,my); ctx.lineTo(mx,my+8*u); ctx.lineTo(mx-8*u,my); ctx.closePath(); ctx.stroke();
    ctx.fillStyle='#7fe0ff'; ctx.font=`700 ${9*u}px -apple-system,Arial`; ctx.fillText('BLC RWY 36', mx, my-15*u); }
  // warnings
  const warn = P.stall ? 'STALL' : (!P.onGround && P.agl<300 && P.vs<-1500) ? 'SINK RATE' : (!P.onGround && P.agl<150 && Math.abs(P.bank)>.35) ? 'BANK ANGLE' : '';
  if(warn && (P.time*3%1)<.6){ ctx.fillStyle='#ff3b3b'; ctx.font=`900 ${16*u}px -apple-system,Arial`; ctx.fillText(warn, W/2, H*.33); }
  ctx.textAlign='left'; ctx.fillStyle='rgba(255,255,255,.8)'; ctx.font=`600 ${8*u}px -apple-system,Arial`;
  ctx.fillText(camMode?'COCKPIT':'CHASE', 8*u, 14*u);
}

// ---------- Loop ----------
const clock=new THREE.Clock(), camPos=new V3(), camQ=new THREE.Quaternion(), wantPos=new V3();
reset(); camPos.set(0,30,RWY_LEN/2);
let titleT=0;
function frame(){ const dt=Math.min(clock.getDelta(),.05);
  const k=input.keys;
  let roll=(k.ArrowRight||k.KeyD?1:0)-(k.ArrowLeft||k.KeyA?1:0)+input.tx;
  let pitch=(k.ArrowDown||k.KeyS?1:0)-(k.ArrowUp||k.KeyW?1:0)+input.ty;
  let yaw=(k.KeyE?1:0)-(k.KeyQ?1:0);
  if(k.KeyR||k.Equal||k.PageUp||k.NumpadAdd) P.thr=Math.min(1,P.thr+dt*.5);
  if(k.KeyF||k.Minus||k.PageDown||k.NumpadSubtract) P.thr=Math.max(0,P.thr-dt*.5);
  P.brake = !!(k.KeyB||input.tbrake);
  const a=Math.min(1,dt*6); input.roll+=(clamp(roll,-1,1)-input.roll)*a; input.pitch+=(clamp(pitch,-1,1)-input.pitch)*a; input.yaw+=(yaw-input.yaw)*a;
  if(mode==='play'){ const n=4; for(let i=0;i<n;i++){ if(mode!=='play') break; step(dt/n, input); } }
  if(mode==='crash'){ tilt=Math.min(1,tilt+dt); }
  $('thrFill').style.height=(P.thr*100)+'%';
  // plane mesh
  plane.position.copy(P.pos); plane.quaternion.copy(P.q);
  if(mode==='crash') plane.rotateZ(tilt*.4), plane.rotateX(-tilt*.08);
  plane.userData.strobe.forEach(l=>l.visible=(performance.now()/1000*1.2%1)<.12);
  plane.updateMatrixWorld(); axes();
  // camera
  if(mode==='title'){ titleT+=dt*.08; camera.position.set(P.pos.x+Math.sin(titleT)*70, 18, P.pos.z+Math.cos(titleT)*70); camera.up.set(0,1,0); camera.lookAt(P.pos); plane.visible=true; }
  else if(camMode===1 && mode!=='crash'){ plane.visible=false; camera.position.copy(P.pos).addScaledVector(fwd,13).addScaledVector(up,1.4); camera.quaternion.copy(P.q); camera.rotateX(-.08); }
  else { plane.visible=true; const flat=tmp.set(fwd.x,0,fwd.z).normalize();
    wantPos.copy(P.pos).addScaledVector(fwd,-55).addScaledVector(up,12);
    if(P.onGround) wantPos.copy(P.pos).addScaledVector(flat,-55).add(tmp2.set(0,13,0));
    camPos.lerp(wantPos, Math.min(1,dt*4)); camera.position.copy(camPos);
    camera.up.lerp(up,Math.min(1,dt*3)).normalize(); camera.lookAt(tmp2.copy(P.pos).addScaledVector(fwd,25)); }
  const tg=terrainH(camera.position.x,camera.position.z)+2; if(camera.position.y<tg) camera.position.y=tg;
  camera.fov = camMode?62:60; camera.updateProjectionMatrix();
  sky.position.copy(camera.position);
  // clouds recycle + whiteout
  let white=0;
  for(const p of puffs){ const dx=p.position.x-camera.position.x, dz=p.position.z-camera.position.z;
    if(Math.abs(dx)>CL_SPAN) p.position.x-=Math.sign(dx)*CL_SPAN*2; if(Math.abs(dz)>CL_SPAN) p.position.z-=Math.sign(dz)*CL_SPAN*2;
    const d=p.position.distanceTo(camera.position); if(d<p.userData.r) white=Math.max(white, 1-d/p.userData.r); }
  $('white').style.opacity=Math.min(.92, white*1.6);
  // audio
  if(eng){ eng.f.frequency.value=250+P.thr*900; eng.g.gain.value=.12+P.thr*.25; eng.o.frequency.value=120+P.thr*220; eng.og.gain.value=.01+P.thr*.03;
    stallBeepT-=dt; if(mode==='play' && P.stall && stallBeepT<0){ beep(520,.15); stallBeepT=.3; } }
  if(msgT>0){ msgT-=dt; if(msgT<=0) $('msg').style.opacity=0; }
  renderer.render(scene,camera); drawHUD(); requestAnimationFrame(frame); }
frame();
window.__game = { P, start:startGame, get mode(){return mode;} };
if(/demo=1/.test(location.search)) startGame();
})();
