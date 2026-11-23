import {graphql} from './shopify.mjs';
import {definitions} from './config.mjs';
import {midnightUTC} from './order-export.mjs';
import {shiftDay} from '../lib/dashboard.js';
export class NewProductsError extends Error {}
export const NEW_PRODUCT_ACCESS=`query DashboardNewProductAccess { shop { id name currencyCode ianaTimezone } currentAppInstallation { accessScopes { handle } } }`;
export const NEW_PRODUCT_CATALOG=`query DashboardNewProductCatalog($query: String!, $after: String) {
 shop { id }
 products(first: 100, query: $query, after: $after, sortKey: ID) {
  nodes { id title createdAt publishedAt }
  pageInfo { hasNextPage endCursor }
 }
}`;
export const NEW_PRODUCT_SALES=`query DashboardNewProductSales($query: String!) {
 shop { id }
 shopifyqlQuery(query: $query) { parseErrors tableData { columns { name } rows } }
}`;
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function validateNewProducts(body){
 if(!body||!Array.isArray(body.storeIds)||!body.storeIds.length||body.storeIds.length>2||new Set(body.storeIds).size!==body.storeIds.length||body.storeIds.some(id=>!definitions.some(d=>d.id===id)))throw new NewProductsError('请选择有效店铺。');
 for(const [start,end,max] of [[body.publishedStart,body.publishedEnd,366],[body.salesStart,body.salesEnd,62]])if(!validDate(start)||!validDate(end)||start>end||(Date.parse(end)-Date.parse(start))/86400000>=max)throw new NewProductsError('请选择有效日期：上架范围最多366天，销售统计范围最多62天。');
}
function idNumber(id){const value=String(id||'').replace(/^gid:\/\/shopify\/Product\//,'');if(!/^\d+$/.test(value))throw new NewProductsError('商品ID无效，已停止关联销售数据。');return value;}
export async function getNewProducts(body,{request=graphql,now=()=>new Date(),pause=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 validateNewProducts(body);
 const products=[],shops=[];
 for(const shopId of body.storeIds){
  let access;try{access=await request(shopId,NEW_PRODUCT_ACCESS);}catch{throw new NewProductsError('无法验证店铺授权，请检查连接后重试。');}
  const shop=access.data?.shop,scopes=access.data?.currentAppInstallation?.accessScopes||[];
  if(!scopes.some(s=>['read_products','write_products'].includes(s.handle)))throw new NewProductsError(`${definitions.find(d=>d.id===shopId).label} 尚未授权 read_products（商品只读）。请在 Shopify 应用中添加并批准该权限；销售概览仍可正常使用。`);
  if(!shop?.currencyCode||!shop?.ianaTimezone)throw new NewProductsError('店铺币种或时区无效。');
  shops.push(shop);
  if(shops.some(s=>s.currencyCode!==shops[0].currencyCode||s.ianaTimezone!==shops[0].ianaTimezone))throw new NewProductsError('两店币种或报表时区不一致，请分别查看新品数据。');
  const from=midnightUTC(body.publishedStart,shop.ianaTimezone),until=midnightUTC(shiftDay(body.publishedEnd,1),shop.ianaTimezone);
  const query=`published_at:>=${from} published_at:<${until} published_status:published`;
  let cursor=null,count=0;const selected=[],seen=new Set();
  do{
   let result;try{result=await request(shopId,NEW_PRODUCT_CATALOG,{query,after:cursor});}catch{throw new NewProductsError(`${shop.name} 的商品读取失败，请检查商品只读权限或稍后重试。`);}
   const connection=result.data?.products;
   if(!Array.isArray(connection?.nodes)||typeof connection.pageInfo?.hasNextPage!=='boolean')throw new NewProductsError('Shopify未返回完整商品列表，未生成部分合计。');
   for(const product of connection.nodes){
    if(++count>5000)throw new NewProductsError('候选商品超过5,000个，请缩小上架日期范围。');
    const id=idNumber(product.id);if(seen.has(id))throw new NewProductsError('商品分页存在重复，请重新读取。');seen.add(id);
    if(!product.publishedAt)continue;
    const time=Date.parse(product.publishedAt);if(!Number.isFinite(time))throw new NewProductsError('商品发布时间无效。');
    // Search may also match other publications. Only Online Store publishedAt defines the cohort.
    if(time<Date.parse(from)||time>=Date.parse(until)||time>now().getTime())continue;
    selected.push({id,shopId,shopName:shop.name,title:product.title||'未命名商品',publishedAt:product.publishedAt,createdAt:product.createdAt,units:0,netSales:0});
    if(selected.length>2000)throw new NewProductsError('新品超过2,000个，请缩小上架日期范围。');
   }
   if(!connection.pageInfo.hasNextPage)break;
   const next=connection.pageInfo.endCursor;if(!next||next===cursor)throw new NewProductsError('商品分页游标无效。');cursor=next;
   const cost=result.extensions?.cost,t=cost?.throttleStatus;if(t?.restoreRate>0){const wait=((cost.requestedQueryCost||150)+10-t.currentlyAvailable)/t.restoreRate*1000;if(wait>0)await pause(Math.ceil(wait));}
  }while(true);
  if(selected.length){
   let result;try{result=await request(shopId,NEW_PRODUCT_SALES,{query:`FROM sales SHOW net_items_sold, net_sales, product_id WHERE product_id IN (${selected.map(p=>p.id).join(', ')}) GROUP BY product_id SINCE ${body.salesStart} UNTIL ${body.salesEnd} LIMIT 20000`});}catch{throw new NewProductsError(`${shop.name} 的新品销售报表读取失败，未将错误按零销售处理。`);}
   const report=result.data?.shopifyqlQuery;
   if(report?.parseErrors?.length)throw new NewProductsError('新品销售报表查询未通过，请检查报表权限后重试。');
   const table=report?.tableData;if(!Array.isArray(table?.columns)||!Array.isArray(table.rows)||table.rows.length>=20000)throw new NewProductsError('新品销售报表缺失或达到上限，请缩小日期范围。');
   const columns=table.columns.map(c=>c.name),byId=new Map(selected.map(p=>[p.id,p])),salesSeen=new Set();
   for(const raw of table.rows){
    const row=Array.isArray(raw)?Object.fromEntries(columns.map((key,i)=>[key,raw[i]])):raw;
    const id=idNumber(row?.product_id),product=byId.get(id);
    if(!product||salesSeen.has(id))throw new NewProductsError('销售报表商品ID不匹配或重复，已停止合计。');salesSeen.add(id);
    const units=Number(row.net_items_sold),sales=Number(row.net_sales);
    if(row.net_items_sold==null||row.net_sales==null||!Number.isFinite(units)||!Number.isFinite(sales))throw new NewProductsError('新品销售报表数值无效。');
    product.units=units;product.netSales=sales;
   }
  }
  products.push(...selected);
 }
 return {products,currencyCode:shops[0].currencyCode,timeZone:shops[0].ianaTimezone,publishedRange:{start:body.publishedStart,end:body.publishedEnd},salesRange:{start:body.salesStart,end:body.salesEnd},storeIds:body.storeIds,loadedAt:now().toISOString()};
}
