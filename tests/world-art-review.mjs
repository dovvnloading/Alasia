/**
 * Art-only WebGL review of the actual world builder (no game shortcuts or save changes).
 * npm install --no-save playwright && npx playwright install chromium
 * npm run test:art
 * Optional: CHROMIUM_EXECUTABLE_PATH or @sparticuz/chromium, as in the journey tests.
 * PNGs and triangle counts are written to test-results/world-art-*.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),output=join(root,'test-results');
await mkdir(output,{recursive:true});
const require=createRequire(import.meta.url);
let playwright;
try { playwright=await import('playwright'); }
catch(error){
  if(!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES)throw error;
  playwright=require(join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'playwright'));
}
let executablePath=process.env.CHROMIUM_EXECUTABLE_PATH,args=[];
if(!executablePath){
  try{
    const {default:portable}=await import('@sparticuz/chromium');
    executablePath=await portable.executablePath();args=portable.args;
  }catch(error){
    if(!['ERR_MODULE_NOT_FOUND','MODULE_NOT_FOUND'].includes(error.code))throw error;
  }
}
const server=spawn(process.execPath,['scripts/serve.mjs','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe']});
const report={startedAt:new Date().toISOString(),commit:process.env.GITHUB_SHA??null,views:[],errors:[],pass:false};
let browser;
try{
  const port=await new Promise((resolvePort,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Art review server did not start')),10000);
    server.stdout.on('data',data=>{
      const match=data.toString().match(/localhost:(\d+)/);
      if(match){clearTimeout(timer);resolvePort(Number(match[1]));}
    });
    server.on('error',e=>{clearTimeout(timer);reject(e);});
    server.on('exit',code=>{clearTimeout(timer);reject(new Error('Server exited: '+code));});
  });
  const url='http://127.0.0.1:'+port;
  browser=await playwright.chromium.launch({headless:true,executablePath,args});
  report.browserVersion=browser.version();
  const scenes=[
    {quality:'high',width:1280,height:800,views:[
      ['low-quay',0,13,.58,24],['gauge-steps',-6,-3,.58,22],
      ['reedward',12,-9,.95,18],['south-cut',2,-25,.58,24],
      ['netmaker',-14,1,-.55,16],['jetty',10.8,17.7,.58,15]
    ]},
    {quality:'balanced',width:960,height:640,views:[
      ['low-quay',0,13,.58,24],['reedward',12,-9,.95,18]
    ]}
  ];
  for(const config of scenes){
    const page=await browser.newPage({viewport:{width:config.width,height:config.height}});
    page.on('pageerror',e=>report.errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
    await page.route('**/world-art-review.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><style>html,body{margin:0;background:#a8afb6;overflow:hidden}canvas{display:block}</style></head><body></body></html>'}));
    await page.goto(url+'/world-art-review.html');
    const stats=await page.evaluate(async({quality,width,height})=>{
      const THREE=await import('/game/vendor/three.module.js');
      const {createWorld}=await import('/game/world.js');
      const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
      renderer.setPixelRatio(1);renderer.setSize(width,height);
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      document.body.append(renderer.domElement);
      const scene=new THREE.Scene();scene.background=new THREE.Color('#a8afb6');scene.fog=new THREE.Fog('#a8afb6',48,116);
      const camera=new THREE.PerspectiveCamera(38,width/height,.2,240);
      scene.add(new THREE.HemisphereLight(0xd8e0eb,0x55545a,1.5));
      const sun=new THREE.DirectionalLight(0xfff1dd,2.25);
      sun.position.set(-24,43,21);sun.target.position.set(0,0,-6);scene.add(sun,sun.target);
      sun.castShadow=true;
      Object.assign(sun.shadow.camera,{left:-40,right:40,top:42,bottom:-42,near:1,far:110});
      const shadow=quality==='high'?2048:1024;sun.shadow.mapSize.set(shadow,shadow);
      sun.shadow.bias=-.00018;sun.shadow.normalBias=.025;sun.shadow.radius=2;
      const fill=new THREE.DirectionalLight(0xb9c6dd,.58);fill.position.set(20,15,-20);scene.add(fill);
      const world=createWorld(scene,{quality});
      world.update(0,0);
      window.reviewView=(x,z,angle,distance)=>{
        const target=new THREE.Vector3(x,world.heightAt(x,z)+.8,z);
        const elevation=.73,horizontal=Math.cos(elevation)*distance;
        camera.position.set(x+Math.sin(angle)*horizontal,target.y+Math.sin(elevation)*distance,z+Math.cos(angle)*horizontal);
        camera.lookAt(target);renderer.render(scene,camera);
        const gl=renderer.getContext();
        return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,glError:gl.getError(),contextLost:gl.isContextLost()};
      };
      return world.artStats;
    },config);
    assert.ok(stats.groundDetail.triangles>0);
    for(const [name,x,z,angle,distance] of config.views){
      const render=await page.evaluate(({x,z,angle,distance})=>window.reviewView(x,z,angle,distance),{x,z,angle,distance});
      assert.equal(render.glError,0,name+' WebGL error');
      assert.equal(render.contextLost,false);
      assert.ok(render.calls>0 && render.triangles>1000);
      const file='world-art-'+config.quality+'-'+name+'.png';
      await page.locator('canvas').screenshot({path:join(output,file),timeout:60000});
      report.views.push({quality:config.quality,name,file,render,stats:stats.groundDetail});
    }
    await page.close();
  }
  assert.deepEqual(report.errors,[]);
  report.pass=true;
  console.log('World art review: '+report.views.length+' rendered views; all WebGL checks passed.');
}finally{
  if(browser)await browser.close();
  server.kill();
  await writeFile(join(output,'world-art-report.json'),JSON.stringify(report,null,2));
}
