import {readFileSync} from 'node:fs';
import {definitions} from './config.mjs';
import {createAccessControl} from './auth.mjs';

// No forwarded headers are used for identity, redirects, or cookie security.
export function cloudSettings(env=process.env){
 if(env.CHANNEL_DESK_CONFIG_FILE){
  let config;try{config=JSON.parse(readFileSync(env.CHANNEL_DESK_CONFIG_FILE,'utf8'));}catch{throw Error('服务器配置文件无法读取或 JSON 格式无效。');}
  const keys=['CHANNEL_DESK_PUBLIC_ORIGIN','SHOPIFY_CLIENT_ID','SHOPIFY_CLIENT_SECRET'];
  if(!config||typeof config!=='object'||Array.isArray(config)||keys.some(k=>typeof config[k]!=='string'))throw Error('服务器配置文件缺少必需字段。');
  env={...Object.fromEntries(keys.map(k=>[k,config[k]])),CHANNEL_DESK_PASSWORD_ACCESS:config.CHANNEL_DESK_PASSWORD_ACCESS,...env};
 }
 const origin=new URL(env.CHANNEL_DESK_PUBLIC_ORIGIN||'');
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('CHANNEL_DESK_PUBLIC_ORIGIN 必须为准确的 HTTPS 网站根地址。');
 const clientId=env.SHOPIFY_CLIENT_ID,clientSecret=env.SHOPIFY_CLIENT_SECRET;
 if(!clientId||!clientSecret||clientSecret.startsWith('@Microsoft.')||clientSecret.includes('REPLACE_'))throw Error('请通过服务端环境变量或受限配置文件提供 Shopify 应用凭据。');
 const stores=Object.fromEntries(definitions.map(d=>[d.id,{domain:d.defaultDomain,mode:'client_credentials',clientId,clientSecret}]));
 // Shopify credentials are only for server-side data access; viewer login uses a password.
 // Legacy CHANNEL_DESK_ALLOWED_USERS settings are not read.
 return {origin:origin.origin,clientId,clientSecret,stores,passwordAccess:env.CHANNEL_DESK_PASSWORD_ACCESS};
}
export function validatePasswordAccess(value){
 if(typeof value==='string')try{value=JSON.parse(value);}catch{value=null;}
 if(!value||value.version!==1||!/^([a-f0-9]{64})$/.test(value.salt)||!/^([a-f0-9]{128})$/.test(value.hash)||!/^([a-f0-9]{32})$/.test(value.revision)||value.sharingEnabled!==true)throw Error('请先运行 python3 deploy/server/password.py 配置服务器访问密码。');
 return value;
}
export function createCloudPasswordAccess({load=cloudSettings,now=Date.now}={}){
 const read=async()=>validatePasswordAccess(load().passwordAccess);
 // Fail closed at startup; an old OAuth session never becomes a password session.
 validatePasswordAccess(load().passwordAccess);
 const access=createAccessControl({load:read,now,secure:true});
 return {
  async state(req){return {...await access.state(req,{local:false}),canManageSettings:false,authMode:'password',deployment:'production',accessPolicy:'shared_password_both_stores'};},
  login:(req,password)=>access.login(req,password),
  logout:req=>access.logout(req),
  async route(req,res,url){if(!url.pathname.startsWith('/auth/shopify/'))return false;res.writeHead(410,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'已改为共享密码登录，请返回看板首页。'}));return true;},
 };
}
