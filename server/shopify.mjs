import { readConfig, definitions } from './config.mjs';
import { createHash } from 'node:crypto';
import { singleShopQuery } from '../lib/shopify-report-scope.js';
const VERSION = '2026-10';
const SHOP_QUERY = 'query DashboardConnectedShop { shop { id name currencyCode ianaTimezone } }';
const tokens = new Map();
function failure(message) { return { status: 'tool_error', message }; }
function wrap(payload) { return { status: 'success', result: { structuredContent: payload, content: [] } }; }
async function fetchJSON(url, init) { let response; try { response = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(45000) }); } catch { throw Error('无法连接 Shopify，请检查本机网络后重试。'); } let json; try { json = await response.json(); } catch { throw Error('Shopify 返回无效响应。'); } return { response, json }; }
export async function getToken(id, c, transport = fetchJSON) {
  if (c.mode === 'access_token') return c.accessToken; const fingerprint = createHash('sha256').update(JSON.stringify(c)).digest('hex'); const previous = tokens.get(id); if (previous?.fingerprint === fingerprint && previous.expiresAt > Date.now() + 90000) return previous.promise; const item = { fingerprint, expiresAt: Infinity };
  item.promise = (async () => { const { response, json } = await transport(`https://${c.domain}/admin/oauth/access_token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', client_id: c.clientId, client_secret: c.clientSecret }).toString() }); if (!response.ok || !json.access_token) { tokens.delete(id); if (json.error === 'shop_not_permitted') throw Error('应用与此店铺不属于同一组织。请为目标店铺使用其所属组织的应用凭据，或使用已完成 OAuth 的店铺令牌。'); throw Error('应用授权失败。请确认已在此店铺安装应用，且 Client ID / Secret 正确。'); } if (!Number.isFinite(Number(json.expires_in)) || Number(json.expires_in) <= 0) throw Error('Shopify 未返回有效令牌期限。'); item.expiresAt = Date.now() + Number(json.expires_in) * 1000; return json.access_token; })(); tokens.set(id, item); try { return await item.promise; } catch (e) { if (tokens.get(id) === item) tokens.delete(id); throw e; }
}
export async function graphql(id, query, variables = {}, transport = fetchJSON, configOverride) {
  const config = configOverride || await readConfig(), c = config[id]; const def = definitions.find(d => d.id === id); if (!def || !c) throw Error(`${def?.label || '店铺'} 尚未配置本地授权。请打开「店铺授权与设置」。`); const token = await getToken(id, c, transport);
  const { response, json } = await transport(`https://${c.domain}/admin/api/${VERSION}/graphql.json`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token }, body: JSON.stringify({ query, variables }) }); if (response.status === 401) { tokens.delete(id); throw Error(`${def.label} 的令牌已失效或授权被撤销，请重新授权。`); } if (response.status === 429) throw Error(`${def.label} 触发 Shopify 读取限流，请稍后刷新。`); if (!response.ok) throw Error(`${def.label} 的 Shopify 接口读取失败（${response.status}）。`);
  if (json.errors?.length) throw Error(`${def.label}：${json.errors.map(e => e.message).join('；')}`); if (json.data?.shop?.id !== `gid://shopify/Shop/${id}`) throw Error(`${def.label} 的凭据实际指向另一家店铺，已停止读取。请核对域名与授权。`); return json;
}
export function mergeReports(results, requestedIds) {
  if (results.length !== requestedIds.length || !results.length) throw Error('所选店铺的数据未全部返回，无法生成合计。'); const shops = results.map(r => r.data.shop); if (shops.some(s => s.currencyCode !== shops[0].currencyCode)) throw Error('两店币种不一致，不能直接相加。请分别查看。'); if (shops.some(s => s.ianaTimezone !== shops[0].ianaTimezone)) throw Error('两店报表时区不一致，请分别查看，避免日期错位。'); const rows = [], columns = new Map(); for (let i = 0; i < results.length; i++) { const report = results[i].data?.shopifyqlQuery; if (report?.parseErrors?.length) throw Error(`${shops[i].name}：${report.parseErrors.join('；')}`); const table = report?.tableData; if (!table || !Array.isArray(table.rows) || !Array.isArray(table.columns)) throw Error('Shopify 未返回有效报表。'); if (table.rows.length >= 20000) throw Error('某店报表达到 20,000 行上限，请缩短日期范围。'); for (const col of table.columns) columns.set(col.name, col); const names = table.columns.map(c => c.name); for (const row of table.rows) { const value = Array.isArray(row) ? Object.fromEntries(names.map((n, k) => [n, row[k]])) : row; rows.push({ ...value, shop_id: requestedIds[i], shop_name: shops[i].name }); } }
  for (const name of ['shop_id', 'shop_name']) columns.set(name, { name, dataType: 'STRING' }); return { data: { shop: { ...shops[0], name: shops.map(s => s.name).join(' + ') }, shopifyqlQuery: { parseErrors: [], tableData: { columns: [...columns.values()], rows } } }, dashboardScope: { requestedStoreIds: requestedIds, includedStoreIds: requestedIds, missingStoreIds: [] } };
}
export async function invokeReports(ids, query, variables, dependencies = { readConfig, graphql }) {
  try {
    if (!Array.isArray(ids) || !ids.length || ids.length > 2 || new Set(ids).size !== ids.length || ids.some(id => !definitions.some(d => d.id === id))) throw Error('店铺选择无效。'); const config = await dependencies.readConfig(); for (const id of ids) if (!config[id]) throw Error(`${definitions.find(d => d.id === id).label} 尚未配置本地授权，本次不会显示不完整的合计。请先打开「店铺授权与设置」。`);
    const actualVariables = { ...variables, ...(typeof variables.query === 'string' ? { query: singleShopQuery(variables.query) } : {}) }; const results = await Promise.all(ids.map(id => dependencies.graphql(id, query, actualVariables, undefined, config))); if (Array.isArray(variables.ids)) return wrap(results[0]); return wrap(mergeReports(results, ids));
  } catch (e) { return failure(e.message); }
}
export async function verifyStore(id) { const identity = await graphql(id, SHOP_QUERY); const probe = 'query VerifyReportAccess($query: String!) { shop { id name currencyCode ianaTimezone } shopifyqlQuery(query: $query) { parseErrors tableData { columns { name dataType } rows } } }'; const report = await graphql(id, probe, { query: 'FROM sales SHOW total_sales, orders SINCE yesterday UNTIL yesterday LIMIT 10' }); if (report.data?.shopifyqlQuery?.parseErrors?.length) throw Error(report.data.shopifyqlQuery.parseErrors.join('；')); if (!report.data?.shopifyqlQuery?.tableData) throw Error('报表权限尚未验证。'); return identity.data.shop; }

export async function reportCalendar(ids,{readConfig:read=readConfig,graphql:query=graphql,now=()=>new Date()}={}) {
 if(!Array.isArray(ids)||!ids.length||ids.length>2||new Set(ids).size!==ids.length||ids.some(id=>!definitions.some(d=>d.id===id)))throw Error('店铺选择无效。');
 const config=await read();
 const shops=await Promise.all(ids.map(async id=>{if(!config[id])throw Error('所选店铺尚未授权。');return (await query(id,SHOP_QUERY,{},undefined,config)).data.shop;}));
 if(shops.some(s=>s.ianaTimezone!==shops[0].ianaTimezone))throw Error('两店报表时区不一致，请分别查看，避免日期错位。');
 if(shops.some(s=>s.currencyCode!==shops[0].currencyCode))throw Error('两店币种不一致，请分别查看。');
 if(typeof shops[0].ianaTimezone!=='string'||!shops[0].ianaTimezone)throw Error('Shopify 未返回有效的店铺时区。');
 new Intl.DateTimeFormat('en-US',{timeZone:shops[0].ianaTimezone}).format(now());
 return {timeZone:shops[0].ianaTimezone,currencyCode:shops[0].currencyCode,now:now().toISOString()};
}
