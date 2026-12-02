import {useEffect,useRef,useState} from 'react';
import {Download,RefreshCw,Sparkles,Search} from 'lucide-react';
import {stores,storeIds,shopifyPresetRange,loadReportCalendar,DEFAULT_REPORT_TIME_ZONE,type StoreScope} from '../lib/dashboard';
type Product={id:string;shopId:string;shopName:string;title:string;publishedAt:string;createdAt:string;units:number;netSales:number};
type Result={products:Product[];currencyCode:string;timeZone:string;publishedRange:{start:string;end:string};salesRange:{start:string;end:string};storeIds:string[];loadedAt:string};
const defaultRange=()=>shopifyPresetRange('30',DEFAULT_REPORT_TIME_ZONE);
const cell=(v:unknown)=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+@\-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
export default function NewProducts(){
 const [scope,setScope]=useState<StoreScope>('all');
 const [publishedStart,setPublishedStart]=useState(()=>defaultRange().start),[publishedEnd,setPublishedEnd]=useState(()=>defaultRange().end);
 const [salesStart,setSalesStart]=useState(()=>defaultRange().start),[salesEnd,setSalesEnd]=useState(()=>defaultRange().end);
 const [data,setData]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [search,setSearch]=useState(''),[sort,setSort]=useState('published'),[limit,setLimit]=useState(100);
 const active=useRef<AbortController|null>(null),editedDates=useRef(false);
 const [timeZone,setTimeZone]=useState(DEFAULT_REPORT_TIME_ZONE);
 useEffect(()=>{const controller=new AbortController();void loadReportCalendar(storeIds(scope),controller.signal).then(context=>{
  setTimeZone(context.timeZone);if(!editedDates.current){const r=shopifyPresetRange('30',context.timeZone,true,new Date(context.now));setPublishedStart(r.start);setPublishedEnd(r.end);setSalesStart(r.start);setSalesEnd(r.end);}
 }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});return()=>controller.abort();},[scope]);
 useEffect(()=>()=>active.current?.abort(),[]);
 const settingsChanged=!!data&&(JSON.stringify(data.storeIds)!==JSON.stringify(storeIds(scope))||data.publishedRange.start!==publishedStart||data.publishedRange.end!==publishedEnd||data.salesRange.start!==salesStart||data.salesRange.end!==salesEnd);
 async function load(){
  active.current?.abort();const controller=new AbortController();active.current=controller;
  setBusy(true);setError('');setData(null);setLimit(100);
  try{
   const context=await loadReportCalendar(storeIds(scope),controller.signal);
   if(controller.signal.aborted)return;
   setTimeZone(context.timeZone);
   const defaults=shopifyPresetRange('30',context.timeZone,true,new Date(context.now));
   const selectedDates=editedDates.current?{publishedStart,publishedEnd,salesStart,salesEnd}:{publishedStart:defaults.start,publishedEnd:defaults.end,salesStart:defaults.start,salesEnd:defaults.end};
   if(!editedDates.current){setPublishedStart(defaults.start);setPublishedEnd(defaults.end);setSalesStart(defaults.start);setSalesEnd(defaults.end);}
   const response=await fetch('/api/new-products',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({storeIds:storeIds(scope),...selectedDates})});
   const value=await response.json();if(!response.ok)throw Error(value.message||'新品数据读取失败。');if(!controller.signal.aborted)setData(value);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'新品数据读取失败。');}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const products=(data?.products||[]).filter(p=>(p.title+' '+p.id+' '+p.shopName).toLowerCase().includes(search.toLowerCase())).sort((a,b)=>sort==='sales'?b.netSales-a.netSales:sort==='units'?b.units-a.units:b.publishedAt.localeCompare(a.publishedAt));
 const totals=(data?.products||[]).reduce((a,p)=>({units:a.units+p.units,sales:a.sales+p.netSales,selling:a.selling+(p.units!==0||p.netSales!==0?1:0)}),{units:0,sales:0,selling:0});
 const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:data?.currencyCode||'USD'}).format(n);
 const date=(value:string)=>new Intl.DateTimeFormat('zh-CN',{timeZone:data?.timeZone||timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
 function csv(){if(!data||settingsChanged)return;const lines=[['店铺','商品ID','商品名称','在线商店发布时间','店铺时区','净销量','净销售额','币种','上架筛选开始','上架筛选结束','销售统计开始','销售统计结束'],...products.map(p=>[p.shopName,p.id,p.title,p.publishedAt,data.timeZone,p.units,p.netSales,data.currencyCode,data.publishedRange.start,data.publishedRange.end,data.salesRange.start,data.salesRange.end])];const url=URL.createObjectURL(new Blob(['\uFEFF'+lines.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`channel-desk-new-products-${data.publishedRange.start}-${data.publishedRange.end}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <div className="new-products">
  <div className="title-row"><div><div className="eyebrow">NEW ARRIVALS / 新品经营看板</div><h1>新品上架，看见销售表现。</h1><p className="subtitle">按 Shopify 在线商店发布时间筛选商品，再查看指定期间的销售表现。</p></div><button className="button" disabled={!data||busy||settingsChanged} onClick={csv}><Download size={15}/>导出新品</button></div>
  <div className="store-switcher" role="group" aria-label="新品看板店铺"><button className={scope==='all'?'active':''} onClick={()=>setScope('all')}><span>两店合并</span><small>按店铺与商品ID分别统计</small></button>{stores.map(s=><button key={s.id} className={scope===s.id?'active':''} onClick={()=>setScope(s.id)}><span>{s.label}</span><small>单店新品表现</small></button>)}</div>
  <form className="new-product-filters" onSubmit={e=>{e.preventDefault();void load();}}>
   <fieldset><legend>上架日期 · 筛选哪些商品</legend><div><label>开始<input required type="date" value={publishedStart} onChange={e=>{editedDates.current=true;setPublishedStart(e.target.value);}}/></label><span>至</span><label>结束<input required type="date" min={publishedStart} value={publishedEnd} onChange={e=>{editedDates.current=true;setPublishedEnd(e.target.value);}}/></label></div><small>按在线商店发布时间；最多366天</small></fieldset>
   <fieldset><legend>销售日期 · 统计何时的表现</legend><div><label>开始<input required type="date" value={salesStart} onChange={e=>{editedDates.current=true;setSalesStart(e.target.value);}}/></label><span>至</span><label>结束<input required type="date" min={salesStart} value={salesEnd} onChange={e=>{editedDates.current=true;setSalesEnd(e.target.value);}}/></label></div><small>按店铺报表时区 {timeZone}；最多62天 · 全部销售渠道</small></fieldset>
   <button className="button primary" disabled={busy} type="submit"><RefreshCw className={busy?'spin':''} size={15}/>{busy?'正在读取新品…':'查看新品'}</button>
  </form>
  <p className="new-products-note">商品创建时间与上架时间不同。这里只统计当前已发布到在线商店、发布时间落入所选范围的商品；不是历史首次上架档案。没有销售的新品也会保留。</p>
  {error&&<div className="new-products-error" role="alert">{error}<button className="button" onClick={()=>void load()}>重试</button></div>}
  {settingsChanged&&<p className="new-products-error" role="status">筛选条件已修改，请点击“查看新品”更新。下方仍为上次成功读取的数据。</p>}
  {busy&&<div className="new-products-empty" role="status">正在读取商品与销售报表，请稍候…</div>}
  {!busy&&data&&<>
   <p className="new-products-note">上架范围 {data.publishedRange.start} — {data.publishedRange.end} · 销售范围 {data.salesRange.start} — {data.salesRange.end} · {data.currencyCode} / {data.timeZone}</p>
   <div className="new-products-metrics">{[['新品数量',data.products.length.toLocaleString(),'按商品统计，不合并跨店同名商品'],['有销售记录',totals.selling.toLocaleString(),'所选销售期间有销量或销售金额'],['净销量',totals.units.toLocaleString(),'已计入退货与冲回'],['净销售额',money(totals.sales),'扣除折扣与销售冲回，不含税运费']].map(([label,value,note])=><div key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></div>)}</div>
   <section className="new-products-table"><div className="new-products-table-head"><h2>新品明细</h2><label className="new-products-search"><Search size={15}/><input aria-label="搜索新品" placeholder="搜索商品名称、ID或店铺" value={search} onChange={e=>{setSearch(e.target.value);setLimit(100);}}/></label><select aria-label="新品排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="published">最近上架优先</option><option value="sales">净销售额优先</option><option value="units">净销量优先</option></select></div>
    <div className="table-scroll"><table><thead><tr><th>商品名称 / ID</th><th>店铺</th><th>在线商店上架日期</th><th>净销量</th><th>净销售额</th></tr></thead><tbody>{products.slice(0,limit).map(p=><tr key={p.shopId+':'+p.id}><td><strong>{p.title}</strong><small>{p.id}</small></td><td>{p.shopName}</td><td>{date(p.publishedAt)}</td><td>{p.units.toLocaleString()}</td><td>{money(p.netSales)}</td></tr>)}</tbody></table></div>
    {!products.length&&<div className="new-products-empty">{data.products.length?'没有匹配的商品。':'所选日期没有符合条件的已上架新品。'}</div>}
    <div className="new-products-table-head"><small>共 {products.length} 个商品，已显示 {Math.min(limit,products.length)} 个；导出包含当前搜索匹配的全部商品。</small>{products.length>limit&&<button className="button" onClick={()=>setLimit(limit+100)}>显示更多</button>}</div>
   </section>
  </>}
  {!busy&&!data&&!error&&<div className="new-products-empty"><Sparkles size={28}/><h2>从上架日期开始查看新品</h2><p>选择店铺、上架日期和销售日期，点击“查看新品”。</p></div>}
 </div>;
}
