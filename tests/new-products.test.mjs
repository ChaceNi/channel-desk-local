import test from 'node:test';
import assert from 'node:assert/strict';
import {getNewProducts,validateNewProducts,NEW_PRODUCT_ACCESS,NEW_PRODUCT_CATALOG} from '../server/new-products.mjs';
const a='65380483281',b='66814050502';
const input={storeIds:[a],publishedStart:'2026-11-01',publishedEnd:'2026-11-23',salesStart:'2026-11-01',salesEnd:'2026-11-23'};
const now=()=>new Date('2026-11-23T18:00:00Z');
const product=(id,publishedAt='2026-11-10T12:00:00Z')=>({id:'gid://shopify/Product/'+id,title:'Same title',createdAt:'2026-01-01T00:00:00Z',publishedAt});
const access=(id,scope=true)=>({data:{shop:{id:'gid://shopify/Shop/'+id,name:id,currencyCode:'USD',ianaTimezone:'America/Chicago'},currentAppInstallation:{accessScopes:scope?[{handle:'read_products'}]:[{handle:'read_reports'}]}}});
const catalog=(nodes,hasNextPage=false,endCursor=null)=>({data:{products:{nodes,pageInfo:{hasNextPage,endCursor}}}});
const sales=rows=>({data:{shopifyqlQuery:{parseErrors:[],tableData:{columns:[{name:'product_id'},{name:'net_items_sold'},{name:'net_sales'}],rows}}}});
test('cohort uses Online Store publication rather than creation, retains unsold products and joins by ID',async()=>{
 const result=await getNewProducts(input,{now,request:async(id,q,v)=>{
  if(q===NEW_PRODUCT_ACCESS)return access(id);
  if(q===NEW_PRODUCT_CATALOG){assert.match(v.query,/published_at:>=2026-11-01T05:00/);return catalog([product('10'),product('11'),product('12',null),product('13','2026-10-31T23:00:00Z'),product('14','2026-11-24T12:00:00Z')]);}
  assert.match(v.query,/product_id IN \(10, 11\)/);return sales([{product_id:'10',net_items_sold:'3',net_sales:'22.50'}]);
 }});
 assert.deepEqual(result.products.map(p=>[p.id,p.units,p.netSales]),[['10',3,22.5],['11',0,0]]);
});
test('both stores keep same IDs and same titles separate, pagination is complete',async()=>{
 let pages=0;const result=await getNewProducts({...input,storeIds:[a,b]},{now,request:async(id,q,v)=>{
  if(q===NEW_PRODUCT_ACCESS)return access(id);
  if(q===NEW_PRODUCT_CATALOG){pages++;return !v.after?catalog([product('1')],true,'next'):catalog([product('2')]);}
  return sales([[1,2,id===a?10:20]]);
 }});
 assert.equal(pages,4);assert.equal(result.products.length,4);assert.equal(result.products.reduce((sum,p)=>sum+p.netSales,0),30);
 assert.deepEqual(result.products.map(p=>p.shopId),[a,a,b,b]);
});
test('missing read_products, incomplete sales and failure of either store fail the whole response',async()=>{
 await assert.rejects(getNewProducts(input,{request:async()=>access(a,false)}),/read_products/);
 await assert.rejects(getNewProducts({...input,storeIds:[a,b]},{now,request:async(id,q)=>{if(id===b)throw Error('offline');if(q===NEW_PRODUCT_ACCESS)return access(id);if(q===NEW_PRODUCT_CATALOG)return catalog([product('1')]);return sales([]);}}),/验证店铺/);
 await assert.rejects(getNewProducts(input,{now,request:async(id,q)=>q===NEW_PRODUCT_ACCESS?access(id):q===NEW_PRODUCT_CATALOG?catalog([product('1')]):sales([{product_id:'1',net_sales:null,net_items_sold:0}])}),/数值无效/);
 await assert.rejects(getNewProducts(input,{now,request:async(id,q)=>q===NEW_PRODUCT_ACCESS?access(id):q===NEW_PRODUCT_CATALOG?catalog([product('1')]):sales([{product_id:'999',net_sales:2,net_items_sold:1}])}),/不匹配/);
});
test('no matched product is a valid empty list and does not make a sales request',async()=>{
 const result=await getNewProducts(input,{now,request:async(id,q)=>{if(q===NEW_PRODUCT_ACCESS)return access(id);assert.equal(q,NEW_PRODUCT_CATALOG);return catalog([]);}});assert.deepEqual(result.products,[]);
});
test('input rejects arbitrary stores, invalid dates, oversized ranges and duplicate stores',()=>{
 for(const body of [{...input,storeIds:['1']},{...input,publishedStart:'2026-02-30'},{...input,salesStart:'2020-01-01'},{...input,storeIds:[a,a]}])assert.throws(()=>validateNewProducts(body));
});
