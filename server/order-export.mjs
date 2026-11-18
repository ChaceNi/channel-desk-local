import {graphql} from './shopify.mjs';
import {definitions} from './config.mjs';
import {classify,directPlatform,shiftDay} from '../lib/dashboard.js';
export const ORDER_EXPORT_QUERY=`query DashboardOrderExport($query: String!, $after: String) {
 shop { id name currencyCode ianaTimezone }
 orders(first: 100, after: $after, sortKey: CREATED_AT, query: $query) {
  nodes { id name createdAt email sourceName tags customAttributes { key value }
   attribution { displayName handle }
   totalPriceSet { shopMoney { amount currencyCode } }
   currentTotalPriceSet { shopMoney { amount currencyCode } }
  }
  pageInfo { hasNextPage endCursor }
 }
}`;
export class OrderExportError extends Error {}
const allowedPlatforms=['all','shopify','amazon','walmart','target','other','unassigned'];
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function validateExport(input){
 if(!validDate(input.start)||!validDate(input.end)||input.start>input.end||(Date.parse(input.end)-Date.parse(input.start))/86400000>=62)throw new OrderExportError('请选择有效日期，单次最多62天。');
 if(!allowedPlatforms.includes(input.platform)||!Array.isArray(input.storeIds)||!input.storeIds.length||input.storeIds.length>2||new Set(input.storeIds).size!==input.storeIds.length||input.storeIds.some(id=>!definitions.some(d=>d.id===id)))throw new OrderExportError('订单导出的店铺或平台无效。');
}
export function midnightUTC(day,zone){
 const target=Date.parse(day+'T00:00:00Z');let instant=target;
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 for(let i=0;i<3;i++){const v=Object.fromEntries(formatter.formatToParts(new Date(instant)).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));const local=Date.parse(`${v.year}-${v.month}-${v.day}T${v.hour}:${v.minute}:${v.second}Z`);instant+=target-local;}
 return new Date(instant).toISOString();
}
export function orderPlatform(order){
 const evidence=classify({id:order.id,tags:order.tags||[],customAttributes:order.customAttributes||[]});
 const channel=order.attribution?.displayName||order.sourceName||'';
 const direct=channel==='web'?'shopify':channel?directPlatform(channel):'unassigned';
 return ['unassigned','other'].includes(direct)&&evidence!=='unassigned'?evidence:direct;
}
export function csvCell(value){let s=String(value??'');if(/^[\s\uFEFF]*[=+@\-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
export async function exportOrders(input,{request=graphql,now=()=>new Date(),pause=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 validateExport(input);
 const rows=[];let scanned=0,missing=0;
 for(const id of input.storeIds){
  let identity;try{identity=(await request(id,'query DashboardExportShop { shop { id name currencyCode ianaTimezone } }')).data.shop;}catch{throw new OrderExportError('无法验证店铺，请检查店铺授权后重试。');}
  const zone=identity.ianaTimezone;
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now());
  if(input.start<shiftDay(today,-59))throw new OrderExportError('订单导出仅支持最近60天，请缩短日期范围；历史订单需要额外的 read_all_orders 授权。');
  const search=`created_at:>=${midnightUTC(input.start,zone)} created_at:<${midnightUTC(shiftDay(input.end,1),zone)} test:false`;
  let after=null;const seen=new Set();
  do{
   let result;try{result=await request(id,ORDER_EXPORT_QUERY,{query:search,after});}catch{throw new OrderExportError('订单或邮箱读取失败，请检查 read_orders 及受保护客户数据中的邮箱访问权限；本次未生成不完整文件。');}
   const connection=result.data?.orders;
   if(!connection||!Array.isArray(connection.nodes)||typeof connection.pageInfo?.hasNextPage!=='boolean')throw new OrderExportError('Shopify订单分页响应无效，未生成文件。');
   for(const order of connection.nodes){
    if(++scanned>20000)throw new OrderExportError('订单超过20,000笔，请缩短日期范围；未导出截断数据。');
    if(!order?.id||seen.has(order.id))throw new OrderExportError('订单分页出现重复记录，请重新导出。');seen.add(order.id);
    const platform=orderPlatform(order);if(input.platform!=='all'&&platform!==input.platform)continue;
    const original=order.totalPriceSet?.shopMoney,current=order.currentTotalPriceSet?.shopMoney;
    if(!original||!current||!/^-?\d+(\.\d+)?$/.test(original.amount)||!/^-?\d+(\.\d+)?$/.test(current.amount))throw new OrderExportError('订单金额不完整，未生成文件。');
    if(!order.email)missing++;
    rows.push([identity.name,id,order.name,order.id,order.createdAt,zone,platform,original.amount,current.amount,current.currencyCode,order.email||'',order.email?'已提供':'未提供或渠道未同步']);
   }
   if(!connection.pageInfo.hasNextPage)break;
   const cursor=connection.pageInfo.endCursor;if(typeof cursor!=='string'||!cursor||cursor===after)throw new OrderExportError('订单分页游标无效，未生成文件。');after=cursor;
   const cost=result.extensions?.cost,throttle=cost?.throttleStatus;
   if(throttle?.restoreRate>0){const wait=Math.max(0,((cost.requestedQueryCost||250)+10-throttle.currentlyAvailable)/throttle.restoreRate*1000);if(wait>0)await pause(Math.ceil(wait));}
  }while(true);
 }
 const header=['店铺','店铺ID','订单号','订单ID','创建时间','店铺时区','平台','原订单金额（含税运费）','当前订单金额（退改后）','币种','订单邮箱','邮箱状态'];
 return {csv:'\uFEFF'+[header,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n'),count:rows.length,missing};
}
