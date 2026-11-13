import test from 'node:test';
import assert from 'node:assert/strict';
import {productSearchRows} from '../lib/dashboard.js';

const report=rows=>({data:{shopifyqlQuery:{tableData:{columns:[],rows}}}});
test('SKU search retains sales with a missing title and uses the matching SKU title',()=>{
 const rows=productSearchRows(report([
  {product_title:null,product_variant_sku_at_time_of_sale:'4000005',net_items_sold:'2',net_sales:'63.98'},
  {product_title:'Christmas Wreath',product_variant_sku_at_time_of_sale:'4000005',net_items_sold:'6',net_sales:'139.29'},
 ]));
 assert.equal(rows.length,2);
 assert.ok(rows.every(row=>row.title==='Christmas Wreath'&&row.sku==='4000005'));
 assert.equal(rows.reduce((sum,row)=>sum+row.units,0),8);
});
test('SKU search permits a product whose title is missing from every row',()=>{
 assert.deepEqual(productSearchRows(report([{product_title:null,product_variant_sku_at_time_of_sale:'4000005',net_items_sold:'2',net_sales:'63.98'}])),[{title:'未命名商品',sku:'4000005',units:2,sales:63.98}]);
});
test('SKU search still rejects invalid sales values',()=>{
 assert.throws(()=>productSearchRows(report([{product_title:null,product_variant_sku_at_time_of_sale:'4000005',net_sales:'invalid'}])),/无效字段/);
});
