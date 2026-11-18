import test from 'node:test';
import assert from 'node:assert/strict';
import {tableRows,add} from '../lib/dashboard.js';
import {mergeReports} from '../server/shopify.mjs';
const columns=['day','sales_channel','total_sales','net_sales','orders','gross_sales','discounts','sales_reversals'].map(name=>({name}));
const report=(id,rows)=>({data:{shop:{id:`gid://shopify/Shop/${id}`,name:id,currencyCode:'USD',ianaTimezone:'America/Chicago'},shopifyqlQuery:{parseErrors:[],tableData:{columns,rows}}}});
test('Shopify null and empty channels retain all measures and remain unassigned',()=>{
 const rows=tableRows(report('66814050502',[
  {day:'2026-11-18',sales_channel:null,total_sales:'35.25',orders:'2'},
  {day:'2026-11-18',sales_channel:'  ',total_sales:'-5.00',orders:0},
 ])).rows;
 assert.equal(rows.length,2);assert.equal(add(rows).total_sales,30.25);assert.equal(add(rows).orders,2);
 assert.ok(rows.every(row=>row.platform==='unassigned'&&row.sales_channel==='未标记销售渠道'));
});
test('zero-valued current-day null channel does not prevent both-store totals',()=>{
 const merged=mergeReports([
  report('65380483281',[{day:'2026-11-18',sales_channel:'Online Store',total_sales:10,orders:1}]),
  report('66814050502',[{day:'2026-11-18',sales_channel:null,total_sales:0,orders:0}]),
 ],['65380483281','66814050502']);
 const parsed=tableRows(merged);assert.equal(parsed.rows.length,2);assert.equal(add(parsed.rows).total_sales,10);
 assert.deepEqual(parsed.rows.map(row=>row.shop_id),['65380483281','66814050502']);
});
test('array table rows accept null channel but missing dimensions and invalid metrics still fail',()=>{
 assert.equal(tableRows(report('66814050502',[['2026-11-18',null,0,0,0,0,0,0]])).rows[0].platform,'unassigned');
 for(const row of [{day:'2026-11-18'},{sales_channel:null},{day:'2026-11-18',sales_channel:{bad:true}},{day:'2026-11-18',sales_channel:null,total_sales:'broken'}])assert.throws(()=>tableRows(report('66814050502',[row])));
});
