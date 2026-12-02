import test from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cloudSettings,validatePasswordAccess,createCloudPasswordAccess} from '../server/cloud.mjs';
const password='test-only-cloud-password';
const record=()=>({version:1,salt:'a'.repeat(64),hash:scryptSync(password,'a'.repeat(64),64).toString('hex'),revision:'b'.repeat(32),sharingEnabled:true});
const environment={CHANNEL_DESK_PUBLIC_ORIGIN:'https://dashboard.example.com',SHOPIFY_CLIENT_ID:'test-id',SHOPIFY_CLIENT_SECRET:'test-secret'};
const req=(cookie='')=>({headers:{cookie},socket:{remoteAddress:'127.0.0.1'}});
test('cloud settings retain server credentials and password login fails closed without a valid hash',()=>{
 assert.equal(cloudSettings(environment).origin,'https://dashboard.example.com');
 assert.throws(()=>cloudSettings({...environment,CHANNEL_DESK_PUBLIC_ORIGIN:'http://dashboard.example.com'}));
 assert.throws(()=>createCloudPasswordAccess({load:()=>cloudSettings(environment)}),/password.py/);
 for(const bad of [null,{}, {...record(),sharingEnabled:false},{...record(),hash:'plaintext'}])assert.throws(()=>validatePasswordAccess(bad));
});
test('production password login never grants settings access; rotation, expiry and logout invalidate sessions',async()=>{
 let value=record(),time=1000;
 const access=createCloudPasswordAccess({load:()=>({passwordAccess:value}),now:()=>time});
 assert.equal((await access.state(req('__Host-channel_session=old-shopify-session'))).authenticated,false);
 assert.equal((await access.login(req(),'wrong-password')).status,401);
 const login=await access.login(req(),password);assert.equal(login.status,200);
 assert.match(login.cookie,/^__Host-channel_password=.*Secure/);
 const cookie=login.cookie.split(';')[0],state=await access.state(req(cookie));
 assert.equal(state.authenticated,true);assert.equal(state.canManageSettings,false);
 assert.equal(state.deployment,'production');assert.equal(state.authMode,'password');
 assert.ok(!JSON.stringify(state).includes(value.hash));
 value={...value,revision:'c'.repeat(32)};
 assert.equal((await access.state(req(cookie))).authenticated,false);
 const second=await access.login(req(),password);time+=8*3600*1000+1;
 assert.equal((await access.state(req(second.cookie.split(';')[0]))).authenticated,false);
 const third=await access.login(req(),password),thirdReq=req(third.cookie.split(';')[0]);
 assert.match(access.logout(thirdReq),/Secure/);
 assert.equal((await access.state(thirdReq)).authenticated,false);
});
test('Python provisioning generates a salted password hash compatible with Node scrypt',()=>{
 const code=String.raw`import importlib.util,json
spec=importlib.util.spec_from_file_location('password','deploy/server/password.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
value=m.password_record('test-only-python-password')
m.validate_record(value)
print(json.dumps(value))`;
 const value=JSON.parse(execFileSync('python3',['-c',code],{encoding:'utf8'}));
 assert.equal(scryptSync('test-only-python-password',value.salt,64).toString('hex'),value.hash);
 assert.ok(!JSON.stringify(value).includes('test-only-python-password'));
});
test('password migration preserves Shopify credentials and uses an atomic private config file',()=>{
 const code=String.raw`import importlib.util,json,tempfile,pathlib,sys,os,stat
spec=importlib.util.spec_from_file_location('password','deploy/server/password.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
if os.getuid()==0:sys.exit(0)
with tempfile.TemporaryDirectory() as d:
 p=pathlib.Path(d)/'runtime.config.json'
 original={'CHANNEL_DESK_PUBLIC_ORIGIN':'https://test.example.com','SHOPIFY_CLIENT_ID':'test-id','SHOPIFY_CLIENT_SECRET':'test-secret'}
 p.write_text(json.dumps(original));p.chmod(0o600)
 m.prompt_record=lambda:m.password_record('test-only-migration-password')
 sys.argv=['password.py','--config',str(p)]
 m.main();result=json.loads(p.read_text())
 for key,value in original.items():assert result[key]==value
 assert stat.S_IMODE(p.stat().st_mode)==0o600
 assert 'test-only-migration-password' not in p.read_text()
 first=result['CHANNEL_DESK_PASSWORD_ACCESS']['revision']
 m.main();assert json.loads(p.read_text())['CHANNEL_DESK_PASSWORD_ACCESS']['revision']!=first
 assert not list(pathlib.Path(d).glob('.password-*'))`;
 assert.doesNotThrow(()=>execFileSync('python3',['-c',code],{stdio:'pipe'}));
});
