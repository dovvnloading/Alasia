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
  group.add(fill,rim); group.visible=false; scene.add(group); group.userData={fill,rim}; return group;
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
    const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(21,28,21,.38)');g.addColorStop(.45,'rgba(21,28,21,.20)');g.addColorStop(1,'rgba(21,28,21,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    this.shadowTexture=new THREE.CanvasTexture(c);
  }
  shadow(size=1.6) {
    const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshBasicMaterial({map:this.shadowTexture,transparent:true,depthWrite:false,color:0xffffff}));m.rotation.x=-Math.PI/2;this.scene.add(m);return m;
  }
  burst(x,y,z,color='#c4c4b2',count=20,power=1) {
    const col=new THREE.Color(color);
    for(let n=0;n<count;n++){
      const i=this.next++%this.capacity,a=Math.random()*Math.PI*2;
      this.particles[i]={x,y,z,vx:Math.sin(a)*(Math.random()*2+.3)*power,vz:Math.cos(a)*(Math.random()*2+.3)*power,vy:(1+Math.random()*3)*power,life:.5+Math.random()*.5,max:1,size:.035+Math.random()*.055,spin:Math.random()*6};
      this.mesh.setColorAt(i,col);
    }
    this.mesh.instanceColor.needsUpdate=true;
  }
  ring(x,y,z,{radius=3.7,color=0xe1deca,duration=.55,arc=Math.PI*2,angle=0,expand=true,width=.06}={}) {
    const mesh=new THREE.Mesh(sectorGeometry(radius,arc,width),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}));mesh.position.set(x,y+.06,z);mesh.rotation.y=angle;this.scene.add(mesh);this.items.push({mesh,life:duration,max:duration,expand});
  }
  update(dt) {
    for(let i=0;i<this.capacity;i++){
      const p=this.particles[i]; if(!p||p.life<=0)continue;
      p.life-=dt;p.vy-=9*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
      const s=p.life>0?p.size*Math.min(1,p.life*4):0;
      this.helper.position.set(p.x,p.y,p.z);this.helper.rotation.set(p.spin+p.life,p.spin*p.life,0);this.helper.scale.setScalar(s);this.helper.updateMatrix();this.mesh.setMatrixAt(i,this.helper.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate=true;
    for(let i=this.items.length-1;i>=0;i--){const e=this.items[i];e.life-=dt;if(e.life<=0){this.scene.remove(e.mesh);e.mesh.geometry.dispose();e.mesh.material.dispose();this.items.splice(i,1);continue;} const t=1-e.life/e.max;e.mesh.material.opacity=.7*(1-t);if(e.expand)e.mesh.scale.setScalar(.16+.84*t);}
  }
}
