import * as THREE from './vendor/three.module.js';

/** Small original salvage silhouettes. No physics or new textures; no loot beams.
 * One group per authored enemy, hidden until its persistent bundle exists.
 */
export function createSalvageArt(scene, kind) {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({color:0xa5a8a0,roughness:.89});
  const iron = new THREE.MeshStandardMaterial({color:0x626566,roughness:.74,metalness:.25});
  const bronze = new THREE.MeshStandardMaterial({color:0xa58763,roughness:.68,metalness:.35});
  const cloth = new THREE.MeshStandardMaterial({color:0x62574d,roughness:1});
  const chalk = new THREE.MeshBasicMaterial({color:0xe3d8b8,transparent:true,opacity:.75,side:THREE.DoubleSide,depthWrite:false});
  function block(w,h,d,x,y,z,mat,angle=0) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);mesh.rotation.y=angle;mesh.castShadow=true;group.add(mesh);return mesh;
  }
  function collar(radius,tube,x,y,z,mat) {
    const mesh=new THREE.Mesh(new THREE.TorusGeometry(radius,tube,5,8),mat);
    mesh.rotation.x=Math.PI/2;mesh.position.set(x,y,z);mesh.castShadow=true;group.add(mesh);
  }
  if(kind==='bridleshell'){
    block(.55,.12,.31,-.14,.12,0,shell,.4);
    block(.45,.11,.24,.2,.17,.06,shell,-.65);
    block(.25,.10,.18,.07,.10,-.21,iron,.2);
  }else if(kind==='warden'){
    block(.72,.14,.22,0,.12,0,bronze,.2);
    collar(.26,.067,0,.24,0,bronze);
    block(.22,.13,.33,-.32,.13,.17,iron,.5);
    block(.22,.13,.33,.32,.13,-.17,iron,.5);
  }else{
    block(.59,.13,.4,0,.10,0,cloth,.22);
    collar(.18,.055,.07,.24,0,iron);
    block(.48,.085,.10,-.08,.23,.10,bronze,-.5);
    block(.42,.08,.08,0,.28,-.08,cloth,.22);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(.52,.57,32),chalk);
  ring.rotation.x=-Math.PI/2;ring.position.y=.045;group.add(ring);
  // The small chalk-colored point is a visual locator, separate from the physical bundle.
  const locator=new THREE.Mesh(new THREE.OctahedronGeometry(.085),chalk);
  locator.position.y=.73;group.add(locator);
  group.visible=false;scene.add(group);
  return { group, locator };
}
