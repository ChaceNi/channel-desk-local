import test from 'node:test';
import assert from 'node:assert/strict';
import {shopDay,shopifyPresetRange,previousDateRange,dates,loadReportCalendar} from '../lib/dashboard.js';
import {reportCalendar} from '../server/shopify.mjs';

test('Shopify rolling presets match the observed range and previous-period calendar boundaries',()=>{
 const now=new Date('2026-12-01T12:00:00Z');
 const range=shopifyPresetRange('30','America/Chicago',true,now);
 assert.deepEqual(range,{start:'2026-11-01',end:'2026-12-01'});
 assert.equal(dates(range.start,range.end).length,31);
 assert.deepEqual(previousDateRange(range),{start:'2026-10-01',end:'2026-10-31'});
 assert.deepEqual(shopifyPresetRange('30','America/Chicago',false,now),{start:'2026-11-01',end:'2026-11-30'});
 assert.deepEqual(shopifyPresetRange('7','America/Chicago',true,now),{start:'2026-11-24',end:'2026-12-01'});
 assert.deepEqual(shopifyPresetRange('14','America/Chicago',false,now),{start:'2026-11-17',end:'2026-11-30'});
});
test('today follows the selected store timezone rather than the computer timezone',()=>{
 const now=new Date('2026-12-02T00:30:00Z');
 assert.equal(shopDay('America/Chicago',now),'2026-12-01');
 assert.equal(shopDay('Asia/Shanghai',now),'2026-12-02');
 assert.deepEqual(shopifyPresetRange('yesterday','America/Chicago',true,now),{start:'2026-11-30',end:'2026-11-30'});
 assert.deepEqual(shopifyPresetRange('today','Asia/Shanghai',false,now),{start:'2026-12-02',end:'2026-12-02'});
});
test('DST, leap days and midnight refresh use calendar dates without 24-hour drift',()=>{
 const before=shopifyPresetRange('7','America/Chicago',true,new Date('2026-03-09T04:59:59Z'));
 const after=shopifyPresetRange('7','America/Chicago',true,new Date('2026-03-09T05:00:01Z'));
 assert.equal(before.end,'2026-03-08');assert.equal(after.end,'2026-03-09');
 assert.equal(dates(after.start,after.end).length,8);
 assert.deepEqual(shopifyPresetRange('yesterday','UTC',true,new Date('2028-03-01T12:00:00Z')),{start:'2028-02-29',end:'2028-02-29'});
});
const ids=['65380483281','66814050502'];
const dependencies=(different=false)=>({readConfig:async()=>Object.fromEntries(ids.map(id=>[id,{}])),now:()=>new Date('2026-12-02T00:30:00Z'),graphql:async id=>({data:{shop:{id:'gid://shopify/Shop/'+id,currencyCode:'USD',ianaTimezone:different&&id===ids[1]?'Asia/Shanghai':'America/Chicago'}}})});
test('report calendar reads actual shop metadata and rejects incompatible combined-store timezones',async()=>{
 assert.deepEqual(await reportCalendar(ids,dependencies()),{timeZone:'America/Chicago',currencyCode:'USD',now:'2026-12-02T00:30:00.000Z'});
 await assert.rejects(reportCalendar(ids,dependencies(true)),/时区不一致/);
 await assert.rejects(reportCalendar(['attacker'],dependencies()),/店铺选择无效/);
 await assert.rejects(reportCalendar([ids[0],ids[0]],dependencies()),/店铺选择无效/);
});
test('browser calendar bootstrap fails explicitly instead of falling back to an incorrect timezone',async()=>{
 const previous=globalThis.fetch;
 try{
  globalThis.fetch=async()=>new Response(JSON.stringify({status:'tool_error',message:'店铺授权失效'}),{status:502});
  await assert.rejects(loadReportCalendar(ids),/店铺授权失效/);
  globalThis.fetch=async()=>new Response(JSON.stringify({status:'success',result:{structuredContent:{timeZone:'bad-zone',now:'2026-12-02T00:30:00Z'}}}));
  await assert.rejects(loadReportCalendar(ids));
 }finally{globalThis.fetch=previous;}
});
