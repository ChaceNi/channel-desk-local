import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {scryptSync} from 'node:crypto';
const password='test-only-shared-password';
const passwordAccess={version:1,salt:'a'.repeat(64),hash:scryptSync(password,'a'.repeat(64),64).toString('hex'),revision:'b'.repeat(32),sharingEnabled:true};

for(const deploymentMode of ['azure','production'])test(deploymentMode+' HTTP boundary: HTTPS proxy, exact Host, private setup blocked, shared password auth and blocked OAuth',async()=>{
 const child=spawn(process.execPath,['--input-type=module','-e',"import {createServer} from './server/index.mjs';const server=createServer(5203);server.listen(0,'127.0.0.1',()=>console.log('READY '+server.address().port));"],{cwd:new URL('..',import.meta.url),env:{...process.env,CHANNEL_DESK_MODE:deploymentMode,NODE_ENV:'production',CHANNEL_DESK_PUBLIC_ORIGIN:'https://dashboard.example.com',SHOPIFY_CLIENT_ID:'test-only-client',SHOPIFY_CLIENT_SECRET:'test-only-secret',CHANNEL_DESK_PASSWORD_ACCESS:JSON.stringify(passwordAccess)},stdio:['ignore','pipe','pipe']});
 let startup='';const port=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('startup timeout')),10000);child.stdout.on('data',chunk=>{startup+=chunk;const match=startup.match(/READY (\d+)/);if(match){clearTimeout(timer);resolve(Number(match[1]));}});child.once('error',reject);child.once('exit',code=>{clearTimeout(timer);reject(Error('startup exited '+code));});});
 function request(route,{method='GET',headers={},body}={}){return new Promise((resolve,reject)=>{const req=http.request({hostname:'127.0.0.1',port,path:route,method,headers:{Host:'dashboard.example.com','X-Forwarded-Proto':'https',...headers}},res=>{let text='';res.on('data',c=>text+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,text}));});req.on('error',reject);req.end(body);});}
 try{
  const health=await request('/api/health');assert.equal(health.status,200);assert.equal(JSON.parse(health.text).release.version,JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version);
  assert.equal((await request('/api/auth/session',{headers:{Host:'evil.example.com'}})).status,403);
  assert.equal((await request('/api/auth/session',{headers:{'X-Forwarded-Proto':'http'}})).status,403);
  const s=await request('/api/auth/session');assert.equal(JSON.parse(s.text).authMode,'password');assert.equal(JSON.parse(s.text).accessPolicy,'shared_password_both_stores');assert.equal(JSON.parse(s.text).authenticated,false);assert.ok(!s.text.includes('test-only-secret'));
  assert.equal((await request('/api/dashboard',{method:'POST',headers:{Origin:'https://dashboard.example.com','Content-Type':'application/json'},body:'{}'})).status,401);
  assert.equal((await request('/api/orders/export',{method:'POST',headers:{Origin:'https://dashboard.example.com','Content-Type':'application/json'},body:'{}'})).status,401);
  assert.equal((await request('/api/new-products',{method:'POST',headers:{Origin:'https://dashboard.example.com','Content-Type':'application/json'},body:'{}'})).status,401);
  for(const route of ['/setup','/api/local/settings','/api/local/verify'])assert.equal((await request(route)).status,403);
  assert.equal((await request('/api/auth/login',{method:'POST',headers:{Origin:'https://dashboard.example.com','Content-Type':'application/json'},body:'{}'})).status,401);
  assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Origin:'https://evil.example.com','Content-Type':'application/json'},body:'{}'})).status,403);
  assert.equal((await request('/.private/stores.json')).status,404);
  assert.equal((await request('/auth/shopify/start?storeId=65380483281')).status,410);
  assert.equal((await request('/auth/shopify/callback?state=invalid',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
  const headers={Origin:'https://dashboard.example.com','Content-Type':'application/json'};
  const login=await request('/api/auth/login',{method:'POST',headers,body:JSON.stringify({password})});
  assert.equal(login.status,200);
  assert.match(login.headers['set-cookie'][0],/^__Host-channel_password=.*HttpOnly.*SameSite=Strict.*Secure/);
  const cookie=login.headers['set-cookie'][0].split(';')[0];
  const logged=await request('/api/auth/session',{headers:{Cookie:cookie}});
  assert.equal(JSON.parse(logged.text).authenticated,true);
  assert.equal(JSON.parse(logged.text).canManageSettings,false);
  assert.ok(!logged.text.includes(passwordAccess.hash));
  assert.equal((await request('/api/dashboard',{method:'POST',headers:{...headers,Cookie:cookie},body:JSON.stringify({kind:'invalid'})})).status,400);
  assert.equal((await request('/api/auth/logout',{method:'POST',headers:{...headers,Cookie:cookie},body:'{}'})).status,200);
  assert.equal(JSON.parse((await request('/api/auth/session',{headers:{Cookie:cookie}})).text).authenticated,false);
  assert.equal((await request('/',{headers:{'Sec-Fetch-Site':'cross-site','Sec-Fetch-Mode':'navigate'}})).status,200);
 }finally{child.kill('SIGTERM');await once(child,'exit');}
});
