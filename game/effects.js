import * as THREE from './vendor/three.module.js';

export function sectorGeometry(radius, arc, width = .05, filled = false) {
  const vertices = [], normals = [], steps = Math.max(16, Math.ceil(arc * 18));
  for (let i = 0; i < steps; i++) {
    const a = -arc / 2 + arc * i / steps, b = -arc / 2 + arc * (i + 1) / steps;
    const inner = filled ? 0 : radius - width;
    const points = [[Math.sin(a)*inner,0,Math.cos(a)*inner],[Math.sin(a)*radius,0,Math.cos(a)*radius],[Math.sin(b)*radius,0,Math.cos(b)*radius],[Math.sin(b)*inner,0,Math.cos(b)*inner]];
    for (const n of [0,1,2,0,2,3]) { vertices.push(...points[n]); normals.push(0,1,0); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3)); geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3)); return geo;
}

export function createTelegraph(scene, radius, arc) {
  const group = new THREE.Group();
  const fill = new THREE.Mesh(sectorGeometry(radius,arc,.05,true), new THREE.MeshBasicMaterial({color:0xb97b66,transparent:true,opacity:.08,side:THREE.DoubleSide,depthWrite:false}));
  const rim = new THREE.Mesh(sectorGeometry(radius,arc,.045), new THREE.MeshBasicMaterial({color:0xd4a08a,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}));
  group.add(fill,rim); group.visible=false; scene.add(group); group.userData={fill,rim,key:''}; return group;
}

function laneGeometry(range, width, outline = false) {
  const vertices = [], normals = [];
  const quad = (x1, z1, x2, z2) => {
    const points = [[x1,0,z1],[x1,0,z2],[x2,0,z2],[x2,0,z1]];
    for (const n of [0,1,2,0,2,3]) { vertices.push(...points[n]); normals.push(0,1,0); }
  };
  const half = width / 2;
  if (outline) { quad(-half,0,-half+.045,range);quad(half-.045,0,half,range);quad(-half,range-.045,half,range); }
  else quad(-half,0,half,range);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  return geo;
}

/** The painted footprint is the same shape and dimensions used by attackHits. */
export function updateTelegraph(group, {shape='sector',range=2,arc=1.65,width=1,progress=0,active=false}={}) {
  const {fill,rim}=group.userData,key=`${shape}:${range}:${arc}:${width}`;
  if (group.userData.key!==key) {
    fill.geometry.dispose();rim.geometry.dispose();
    fill.geometry=shape==='lane'?laneGeometry(range,width):sectorGeometry(range,arc,.05,true);
    rim.geometry=shape==='lane'?laneGeometry(range,width,true):sectorGeometry(range,arc,.055);
    group.userData.key=key;
  }
  fill.material.color.setHex(active?0xd8b5a3:0xa76e5d);
  rim.material.color.setHex(progress>.82||active?0xe0c5b6:0xc18d78);
  fill.material.opacity=active?.22:.075+progress*.16;
  rim.material.opacity=active?.85:.35+progress*.6;
}

export class ShoreEffects {
  constructor(scene) {
    this.scene=scene; this.items=[]; this.particles=[]; this.capacity=420; this.next=0;
    this.mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),this.capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.frustumCulled=false;
    this.helper=new THREE.Object3D(); this.helper.scale.setScalar(0);this.helper.updateMatrix();
    for(let i=0;i<this.capacity;i++){this.mesh.setMatrixAt(i,this.helper.matrix);this.mesh.setColorAt(i,new THREE.Color('#b7b5a2'));}
    scene.add(this.mesh);
    const c=document.createElement('canvas');c.width=c.height=64;
    const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(18,20,24,.48)');g.addColorStop(.45,'rgba(18,20,24,.22)');g.addColorStop(1,'rgba(18,20,24,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    this.shadowTexture=new THREE.CanvasTexture(c);
  }
  shadow(size=1.6) {
    const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshBasicMaterial({map:this.shadowTexture,transparent:true,depthWrite:false,color:0xffffff}));m.rotation.x=-Math.PI/2;this.scene.add(m);return m;
  }
  burst(x,y,z,color='#c4c1b9',count=20,power=1,direction=null) {
    const col=new THREE.Color(color);
    for(let n=0;n<count;n++){
      const i=this.next++%this.capacity,a=Math.random()*Math.PI*2;
      this.particles[i]={x,y,z,vx:(Math.sin(a)*(Math.random()*2+.3)+(direction?.x||0)*2)*power,vz:(Math.cos(a)*(Math.random()*2+.3)+(direction?.z||0)*2)*power,vy:(1+Math.random()*3)*power,life:.35+Math.random()*.45,max:1,size:.025+Math.random()*.05,spin:Math.random()*6};
      this.mesh.setColorAt(i,col);
    }
    this.mesh.instanceColor.needsUpdate=true;
  }
  ring(x,y,z,{radius=3.7,color=0xd7d2c8,duration=.55,arc=Math.PI*2,angle=0,expand=true,width=.06}={}) {
    const mesh=new THREE.Mesh(sectorGeometry(radius,arc,width),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}));mesh.position.set(x,y+.06,z);mesh.rotation.y=angle;this.scene.add(mesh);this.items.push({mesh,life:duration,max:duration,expand});
  }
  /** The Heron-foot shoe draws the exact forward sector, not a misleading full ring. */
  directedRelease(x,y,z,angle,step) {
    const fill=new THREE.Mesh(sectorGeometry(step.range,step.arc,.05,true),
      new THREE.MeshBasicMaterial({color:0xd5cbb1,transparent:true,opacity:.18,side:THREE.DoubleSide,depthWrite:false}));
    fill.position.set(x,y+.09,z);fill.rotation.y=angle;this.scene.add(fill);
    this.items.push({mesh:fill,life:.26,max:.26,expand:false,opacity:.18});
    this.ring(x,y+.05,z,{radius:step.range,arc:step.arc,angle,duration:.45,width:.07,expand:false,color:0xd5cbb1});
  }
  sweep(x,y,z,angle,combo=0) {
    const vertices=[],steps=18,radius=2.05,arc=combo===2?1.5:2.05;
    for(let i=0;i<steps;i++){
      const a=-arc/2+arc*i/steps,b=-arc/2+arc*(i+1)/steps;
      const point=(v,r)=>combo===2?[.12+Math.sin(v)*.09,Math.cos(v)*r-.25,Math.sin(v)*r+.75]:[Math.sin(v)*r,.82+(combo===0?1:-1)*Math.sin(v)*.34,Math.cos(v)*r];
      const p=[point(a,radius-.12),point(a,radius),point(b,radius),point(b,radius-.12)];
      for(const n of [0,1,2,0,2,3])vertices.push(...p[n]);
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0xd5cfc3,transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false}));
    mesh.position.set(x,y,z);mesh.rotation.y=angle;this.scene.add(mesh);this.items.push({mesh,life:.13,max:.13,expand:false,opacity:.3});
  }
  impact(x,y,z,direction,{heavy=false,armored=false,perfect=false}={}) {
    this.burst(x,y,z,perfect?'#e1d9ca':armored?'#a69e94':'#c5b6a4',heavy?24:perfect?19:11,heavy?1.25:.68,direction);
    if(heavy||perfect)this.ring(x,y-.7,z,{radius:perfect?1.35:2.2,duration:perfect?.22:.34,color:perfect?0xe0d5c3:0xb6a698,width:perfect?.055:.035});
  }
  update(dt) {
    for(let i=0;i<this.capacity;i++){
      const p=this.particles[i]; if(!p||p.life<=0)continue;
      p.life-=dt;p.vy-=9*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
      const s=p.life>0?p.size*Math.min(1,p.life*4):0;
      this.helper.position.set(p.x,p.y,p.z);this.helper.rotation.set(p.spin+p.life,p.spin*p.life,0);this.helper.scale.setScalar(s);this.helper.updateMatrix();this.mesh.setMatrixAt(i,this.helper.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate=true;
    for(let i=this.items.length-1;i>=0;i--){const e=this.items[i];e.life-=dt;if(e.life<=0){this.scene.remove(e.mesh);e.mesh.geometry.dispose();e.mesh.material.dispose();this.items.splice(i,1);continue;} const t=1-e.life/e.max;e.mesh.material.opacity=(e.opacity??.7)*(1-t);if(e.expand)e.mesh.scale.setScalar(.16+.84*t);}
  }
}
