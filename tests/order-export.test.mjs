import test from 'node:test';
import assert from 'node:assert/strict';
import {exportOrders,midnightUTC,orderPlatform,csvCell,validateExport} from '../server/order-export.mjs';
const input={start:'2026-11-01',end:'2026-11-18',storeIds:['65380483281'],platform:'all'};
const shop={id:'gid://shopify/Shop/65380483281',name:'Lakeside',ianaTimezone:'America/Chicago',currencyCode:'USD'};
const node=(id,email='test@example.invalid')=>({id:'gid://shopify/Order/'+id,name:'#'+id,createdAt:'2026-11-02T10:00:00Z',email,sourceName:'web',tags:[],customAttributes:[],totalPriceSet:{shopMoney:{amount:'20.00',currencyCode:'USD'}},currentTotalPriceSet:{shopMoney:{amount:'15.00',currencyCode:'USD'}}});
const now=()=>new Date('2026-11-18T12:00:00Z');
test('order export follows full pagination, respects store timezone and preserves exact money and missing emails',async()=>{
 const vars=[];const result=await exportOrders(input,{now,request:async(id,q,v)=>{if(!v)return {data:{shop}};vars.push(v);return {data:{shop,orders:{nodes:[node(v.after?'2':'1',v.after?null:undefined)],pageInfo:{hasNextPage:!v.after,endCursor:'next'}}}};}});
 assert.equal(vars.length,2);assert.match(vars[0].query,/created_at:>=2026-11-01T05:00:00.000Z/);assert.match(vars[0].query,/created_at:<2026-11-19T06:00:00.000Z/);assert.equal(vars[1].after,'next');assert.equal(result.count,2);assert.equal(result.missing,1);assert.match(result.csv,/"20.00","15.00","USD"/);assert.match(result.csv,/未提供或渠道未同步/);
});
test('platform attribution matches connector metadata and export only includes selected platform',async()=>{
 const amazon={...node('2'),sourceName:'marketplace connector',tags:['Amazon']};assert.equal(orderPlatform(amazon),'amazon');
 const result=await exportOrders({...input,platform:'amazon'},{now,request:async(id,q,v)=>({data:{shop,...(v?{orders:{nodes:[node('1'),amazon],pageInfo:{hasNextPage:false}}}:{})}})});assert.equal(result.count,1);assert.match(result.csv,/"amazon"/);
});
test('exports reject historical windows, permission failures, partial stores and repeating pagination',async()=>{
 await assert.rejects(exportOrders({...input,start:'2026-08-01',end:'2026-08-02'},{now,request:async()=>({data:{shop}})}),/60天/);
 await assert.rejects(exportOrders(input,{now,request:async(id,q,v)=>{if(v)throw Error('protected email');return {data:{shop}};}}),/邮箱访问权限/);
 await assert.rejects(exportOrders({...input,storeIds:['65380483281','66814050502']},{now,request:async(id,q,v)=>{if(id==='66814050502')throw Error('offline');return {data:{shop,...(v?{orders:{nodes:[node('1')],pageInfo:{hasNextPage:false}}}:{})}};}}),/验证店铺/);
 await assert.rejects(exportOrders(input,{now,request:async(id,q,v)=>({data:{shop,...(v?{orders:{nodes:[node('1')],pageInfo:{hasNextPage:true,endCursor:'same'}}}:{})}})}),/重复记录/);
});
test('CSV neutralizes formula cells and rejects arbitrary store IDs and invalid calendar dates',()=>{
 assert.equal(csvCell(' \t=HYPERLINK("bad")'),'"\' \t=HYPERLINK(""bad"")"');
 assert.throws(()=>validateExport({...input,start:'2026-02-30'}));assert.throws(()=>validateExport({...input,storeIds:['123']}));
 assert.equal(midnightUTC('2026-03-09','America/Chicago'),'2026-03-09T05:00:00.000Z');
});
