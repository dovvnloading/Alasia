import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../game/vendor/three.module.js';
import { createWorld } from '../game/world.js';
import { sampleMineral, buildMineralMaps, createMineralMaterial, addMineralUVs } from '../game/ground-material.js';

test('mineral textures are deterministic, periodic and subdued',()=>{
  for(let i=0;i<=30;i++){
    const t=i/30;
    assert.deepEqual(sampleMineral(0,t),sampleMineral(1,t));
    assert.deepEqual(sampleMineral(t,0),sampleMineral(t,1));
  }
  const a=buildMineralMaps(64), b=buildMineralMaps(64);
  assert.deepEqual(a,b);
  assert.equal(a.albedo.length,64*64*4);
  const colors=new Set(),heights=new Set();
  for(let i=0;i<a.albedo.length;i+=4){
    const c=a.albedo[i],h=a.relief[i];
    assert.ok(c>=150 && c<=255 && h>=35 && h<=245);
    assert.equal(c,a.albedo[i+1]);assert.equal(c,a.albedo[i+2]);
    assert.equal(a.albedo[i+3],255);assert.equal(a.relief[i+3],255);
    colors.add(c);heights.add(h);
  }
  assert.ok(colors.size>20 && heights.size>30);
  const base=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96});
  const mat=createMineralMaterial(base,'balanced');
  assert.equal(mat.map.image.width,256);
  assert.equal(mat.map.wrapS,THREE.RepeatWrapping);
  assert.equal(mat.map.wrapT,THREE.RepeatWrapping);
  assert.equal(mat.map.minFilter,THREE.LinearMipmapLinearFilter);
  assert.equal(mat.map.generateMipmaps,true);
  assert.equal(mat.map.colorSpace,THREE.NoColorSpace);
  assert.equal(mat.roughnessMap,mat.map);
  assert.equal(mat.bumpMap.image.width,256);
  assert.equal(base.map,null,'shared prop material must not be modified');
  const geometry=new THREE.BoxGeometry(2,1,2);
  addMineralUVs(geometry);
  assert.equal(geometry.attributes.uv.count,geometry.attributes.position.count);
  assert.ok(geometry.attributes.uv.array.every(Number.isFinite));
  geometry.dispose();mat.map.dispose();mat.bumpMap.dispose();mat.dispose();base.dispose();
});

// Build actual Three.js geometry without a WebGL context. Only the sign canvas
// needs a stand-in because no textures are uploaded during the unit test.
function snapshot(quality) {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(tag) {
      assert.equal(tag,'canvas');
      return {getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})};
    }
  }});
  const scene = new THREE.Scene();
  try {
    const world = createWorld(scene,{quality});
    const dressing = scene.children.filter(m=>m.name.startsWith('Ground detail —'));
    assert.equal(dressing.length,1);
    const mesh = dressing[0], geometry = mesh.geometry, stats = world.artStats.groundDetail;
    const wet=scene.children.find(m=>m.name==='Still water in tidal hollows');
    assert.ok(wet);
    assert.equal(wet.castShadow,false);
    assert.equal(wet.material.roughness,.29);
    assert.equal(wet.geometry.index.count/3,stats.wetTriangles);
    assert.equal(mesh.castShadow,false);
    assert.equal(mesh.receiveShadow,true);
    assert.equal(geometry.index.count/3+stats.wetTriangles,stats.triangles);
    assert.equal(geometry.attributes.position.count,geometry.attributes.normal.count);
    assert.equal(geometry.attributes.position.count,geometry.attributes.color.count);
    assert.ok(Number.isFinite(geometry.boundingSphere.radius));
    const ground=scene.children.find(m=>m.name.startsWith('Broken paving aprons'));
    assert.ok(ground.material.bumpMap && ground.material.map);
    assert.equal(ground.material.map.image.width,quality==='high'?512:256);
    assert.equal(ground.geometry.attributes.position.count,ground.geometry.attributes.uv.count);
    for(const obj of scene.children){
      for(const attr of Object.values(obj.geometry?.attributes||{})){
        assert.ok(attr.array.every(Number.isFinite),'non-finite geometry in '+obj.name);
      }
    }
    assert.ok(stats.terrainTriangles>1000 && stats.terrainTriangles<1500);
    assert.ok(stats.pools>0 && stats.runnels>0);
    assert.ok(stats.fragments>450 && stats.tufts>20);
    assert.ok(stats.handSetStones>1600 && stats.jointClusters>30);
    assert.ok(stats.grassClumps>80 && stats.beds>5);
    assert.ok(stats.netMats+stats.cargoPatches+stats.reedMats+stats.stoneRepairs>2);
    assert.ok(stats.surfaceTriangles<125000);
    assert.ok(stats.leafMats>65 && stats.wrackBands>15 && stats.wrackFragments>65);
    assert.ok(stats.apronClusters>=5 && stats.ropeGear>0 && stats.fishBoards>0 && stats.cargoGear>0);
    assert.ok(stats.fieldRows>=16 && stats.fieldSegments>100 && stats.stubble>30);
    assert.ok(stats.nets>0 && stats.pottery>0 && stats.reedBundles>0 && stats.repairKits>0);
    world.setMechanismState('gauge');
    world.update(1/60,1);
    assert.equal(world.heightAt(0,14),0);
    assert.ok(Math.abs(world.heightAt(0,-3)-.4)<1e-10);
    assert.equal(world.heightAt(0,-27),.8);
    assert.ok(world.isWalkable(-10,21));
    assert.ok(!world.isWalkable(30,30));
    return {stats,spawn:world.spawn,bounds:world.bounds,colliders:world.colliders,
      enemySpawns:world.enemySpawns,interactables:world.interactables,landmarks:world.landmarks};
  } finally {
    const materials=new Set(),textures=new Set();
    scene.traverse(obj=>{
      obj.geometry?.dispose();
      if(obj.material) materials.add(obj.material);
    });
    for(const material of materials){
      for(const key of ['map','bumpMap','roughnessMap']) if(material[key]) textures.add(material[key]);
      material.dispose();
    }
    for(const texture of textures) texture.dispose();
    if(previous) Object.defineProperty(globalThis,'document',previous);
    else delete globalThis.document;
  }
}

test('Marlbank ground dressing builds bounded real meshes at both quality settings',()=>{
  const high=snapshot('high'),balanced=snapshot('balanced');
  assert.ok(high.stats.triangles<100000);
  assert.ok(balanced.stats.triangles<60000);
  assert.ok(balanced.stats.triangles<high.stats.triangles*.85);
  assert.equal(high.colliders.length,78);
  assert.deepEqual(high.spawn,{x:0,z:14});
  for(const key of ['spawn','bounds','colliders','enemySpawns','interactables','landmarks']){
    assert.deepEqual(balanced[key],high[key],key+' must not depend on quality');
  }
});
