import NewProducts from "./NewProducts";
import { useLocalAccess } from "./Access";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Database,
  Download,
  ExternalLink,
  Globe2,
  LayoutDashboard,
  Link2,
  LoaderCircle,
  Menu,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import {
  add,
  shopDay,
  shopifyPresetRange,
  previousDateRange,
  loadReportCalendar,
  DEFAULT_REPORT_TIME_ZONE,
  type DatePreset,
  classify,
  dates,
  directPlatform,
  engagementRows,
  keys,
  platforms,
  productOrderRows,
  productRows,
  productSearchRows,
  productTrendRows,
  reconcile,
  reportWarnings,
  revenueSourceRows,
  shiftDay,
  storeIds,
  stores,
  tableRows,
  unwrap,
  type EngagementRow,
  type Metrics,
  type OrderMeta,
  type Platform,
  type ProductOrderRow,
  type ProductRow,
  type ProductSearchRow,
  type ProductTrendRow,
  type RevenueSourceRow,
  type Row,
  type StoreScope,
} from "../lib/dashboard";

type Range = { start: string; end: string };
type SingleStoreScope = StoreScope;
type ConnectedStore = {
  id: string;
  scope: SingleStoreScope;
  name: string;
  currencyCode: string;
  ianaTimezone: string;
};
type Loaded = {
  rows: Row[];
  engagement: EngagementRow[];
  salesSources: RevenueSourceRow[];
  products: ProductRow[];
  topProducts: ProductRow[];
  scope: StoreScope;
  range: Range;
  previous: Range;
  shop: { name: string; currencyCode: string; ianaTimezone: string };
  at: string;
  warnings: string[];
  mode: "live" | "demo";
};
type View = "overview" | "compare" | "sources" | "new-products";
type ProductSortMetric = "units" | "sales";
type SortDirection = "desc" | "asc";
const today = (timeZone=DEFAULT_REPORT_TIME_ZONE) => shopDay(timeZone);
const initialRange = (): Range => {
  const day = today();
  return { start: day, end: day };
};
const rangeLabel = (r: Range) =>
  r.start.replaceAll("-", ".") + " — " + r.end.replaceAll("-", ".");
const previousRange = previousDateRange;
const nameOf = (p: Platform) => platforms.find((x) => x.id === p)?.name || p;
const sessionChannelName = (name: string) =>
  name === "direct"
    ? "Direct"
    : name === "unattributed"
      ? "Unattributed"
      : name === "unknown"
        ? "Unknown"
        : name
            .split(/[_\s-]+/)
            .map((x) => (x ? x[0]!.toUpperCase() + x.slice(1) : x))
            .join(" ");
const salesSourceName = (row: RevenueSourceRow) =>
  `${row.marketing_channel.trim() || "Unattributed"}\u0000${row.traffic_type.trim() || "Unknown"}`;
const sortProducts = (
  products: ProductRow[],
  metric: ProductSortMetric,
  direction: SortDirection,
) =>
  products
    .slice()
    .sort((a, b) => (direction === "desc" ? -1 : 1) * (a[metric] - b[metric]));
function Mark({ id, small = false }: { id: Platform; small?: boolean }) {
  const p = platforms.find((x) => x.id === id)!;
  return (
    <span
      className={"mark mark-" + id + (small ? " small" : "")}
      aria-hidden="true"
    >
      {id === "all" ? (
        <Globe2 size={small ? 14 : 17} />
      ) : id === "shopify" ? (
        <Store size={small ? 14 : 17} />
      ) : id === "walmart" ? (
        <span className="spark">✳</span>
      ) : (
        p.mark
      )}
    </span>
  );
}
function demoData(r: Range, scope: StoreScope): Loaded {
  const prev = previousRange(r);
  const rows: Row[] = [];
  const engagement: EngagementRow[] = [];
  const salesSources: RevenueSourceRow[] = [];
  const selectedStores = stores.filter(
    (s) => scope === "all" || s.id === scope,
  );
  const sourceNames = [
    "direct",
    "klaviyo",
    "google",
    "facebook",
    "unattributed",
    "bing",
    "listrak",
    "pinterest",
  ];
  dates(prev.start, r.end).forEach((day, i) =>
    selectedStores.forEach((s, si) => {
      const channelTypes =
        s.id === "lakeside"
          ? (["shopify", "amazon", "walmart", "target"] as const)
          : (["shopify"] as const);
      channelTypes.forEach((p, j) => {
        const orders = Math.round(
          (30 + ((i * 17 + j * 23) % 47)) * (1 - j * 0.19) * (si ? 0.8 : 1),
        );
        const gross = orders * (32 + j * 8) * (1 + Math.sin(i * 0.5) * 0.15);
        rows.push({
          day,
          platform: p,
          sales_channel: j === 0 ? "Online Store" : "StoreAutomator Connector",
          orders,
          gross_sales: gross,
          discounts: -gross * 0.065,
          sales_reversals: -gross * 0.024,
          net_sales: gross * 0.911,
          total_sales: gross * 1.035,
          shop_id: s.shopId,
          shop_name: s.shopName,
        });
      });
      sourceNames.forEach((channel, j) => {
        const sessions = Math.round(
          (680 + ((i * 73 + j * 37) % 410)) * (si ? 0.74 : 1),
        );
        engagement.push({
          day,
          sessions,
          completed: Math.round(sessions * (0.018 + ((i + j) % 7) * 0.001)),
          shop_id: s.shopId,
          shop_name: s.shopName,
          referring_channel: channel,
        });
        const amount =
          Math.round(
            sessions *
              (j === 2
                ? 1.45
                : j === 1
                  ? 0.72
                  : j === 3
                    ? 0.48
                    : j === 0
                      ? 0.92
                      : 0.35) *
              100,
          ) / 100;
        salesSources.push({
          day,
          total_sales: amount,
          shop_id: s.shopId,
          shop_name: s.shopName,
          marketing_channel:
            channel === "klaviyo"
              ? "Klaviyo"
              : channel === "google"
                ? "Google Ads"
                : channel === "facebook"
                  ? "Meta Ads"
                  : channel === "direct"
                    ? "Direct"
                    : channel === "unattributed"
                      ? "Unattributed"
                      : channel,
          traffic_type:
            channel === "direct"
              ? "Direct"
              : channel === "unattributed"
                ? "Unattributed"
                : channel === "google" ||
                    channel === "facebook" ||
                    channel === "bing"
                  ? "Paid"
                  : "Organic",
        });
      });
    }),
  );
  const products: ProductRow[] =
    scope === "ltd"
      ? [
          { title: "LTD Home Essentials Set", units: 88, sales: 2198 },
          { title: "Classic Storage Basket", units: 66, sales: 1584 },
          { title: "Everyday Kitchen Towel Set", units: 52, sales: 780 },
        ]
      : scope === "lakeside"
        ? [
            { title: "Cozy Cabin Plaid Throw", units: 126, sales: 3022.74 },
            { title: "Harvest Pumpkin Centerpiece", units: 98, sales: 1861.02 },
            { title: "Autumn Leaf Welcome Sign", units: 74, sales: 1109.26 },
            { title: "Woodland LED Lantern Set", units: 58, sales: 1740 },
          ]
        : [
            { title: "Cozy Cabin Plaid Throw", units: 126, sales: 3022.74 },
            { title: "LTD Home Essentials Set", units: 88, sales: 2198 },
            { title: "Harvest Pumpkin Centerpiece", units: 98, sales: 1861.02 },
            { title: "Classic Storage Basket", units: 66, sales: 1584 },
          ];
  return {
    rows,
    engagement,
    salesSources,
    products,
    topProducts: products.slice(0, 3),
    scope,
    range: r,
    previous: prev,
    shop: {
      name: "演示店铺",
      currencyCode: "USD",
      ianaTimezone: "America/Chicago",
    },
    at: new Date().toISOString(),
    warnings: [],
    mode: "demo",
  };
}
type AnalysisPreset = "today" | "yesterday" | "7" | "30" | "custom";
type ProductSuggestion = {
  kind: "product" | "sku";
  title: string;
  sku?: string;
  units: number;
  sales: number;
};
function productPresetRange(preset: Exclude<AnalysisPreset, "custom">,timeZone:string): Range {
  return shopifyPresetRange(preset,timeZone,true);
}
function ProductAnalysisPanel({
  scope,
  currencyCode,
  timeZone,
}: {
  scope: StoreScope;
  currencyCode: string;
  timeZone: string;
}) {
  const [scopeWarning, setScopeWarning] = useState("");
  const [preset, setPreset] = useState<AnalysisPreset>("today");
  const [range, setRange] = useState<Range>(initialRange);
  useEffect(()=>{if(preset!=="custom")setRange(productPresetRange(preset,timeZone));},[timeZone]);
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<ProductSuggestion[]>([]);
  const [selected, setSelected] = useState("");
  const [selectedSku, setSelectedSku] = useState("");
  const [isEditingSearch, setIsEditingSearch] = useState(false);
  const [resultRange, setResultRange] = useState<Range>(initialRange);
  const [trend, setTrend] = useState<ProductTrendRow[]>([]);
  const [orders, setOrders] = useState<ProductOrderRow[]>([]);
  const [orderError, setOrderError] = useState("");
  const [metric, setMetric] = useState<"units" | "sales">("units");
  const [chartHover, setChartHover] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [error, setError] = useState("");
  const [signIn, setSignIn] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const active = useRef<AbortController | null>(null);
  const latest = useRef(0);
  const money = (value: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    }).format(value);
  const num = (value: number) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
  const validRange =
    !!range.start &&
    !!range.end &&
    range.start <= range.end &&
    dates(range.start, range.end).length <= 62 &&
    range.end <= today(timeZone);
  async function query(
    args: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<unknown> {
    const response = await fetch("/api/dashboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal,
    });
    const value = (await response.json()) as {
      status: string;
      message?: string;
      chatGPTSignInPath?: string;
      result?: unknown;
    };
    if (value.status !== "success") {
      if (value.status === "reauthentication_required") setSignIn("/setup");
      throw new Error(value.message || "Shopify 数据读取失败。");
    }
    const payload = unwrap(value.result);
    setScopeWarning(reportWarnings(payload).join(" "));
    return payload;
  }
  async function readDetails(
    title: string,
    r: Range,
    signal: AbortSignal,
    sku = "",
  ) {
    const storeList = storeIds(scope);
    const [trendResult, orderResult] = await Promise.allSettled([
      query(
        {
          kind: "productTrend",
          start: r.start,
          end: r.end,
          storeIds: storeList,
          productTitle: title,
          ...(sku ? { productSku: sku } : {}),
        },
        signal,
      ).then(productTrendRows),
      query(
        {
          kind: "productOrders",
          start: r.start,
          end: r.end,
          storeIds: storeList,
          productTitle: title,
          ...(sku ? { productSku: sku } : {}),
        },
        signal,
      ).then(productOrderRows),
    ]);
    if (trendResult.status === "rejected") throw trendResult.reason;
    return {
      trend: trendResult.value,
      orders: orderResult.status === "fulfilled" ? orderResult.value : [],
      orderError:
        orderResult.status === "rejected"
          ? orderResult.reason instanceof Error
            ? orderResult.reason.message
            : "读取订单明细失败。"
          : "",
    };
  }
  async function searchProducts(
    event?: React.FormEvent,
    passive = false,
    termValue = search,
  ) {
    event?.preventDefault();
    const term = termValue.trim();
    if (term.length < 2 || !validRange) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const ticket = ++latest.current;
    setSuggesting(true);
    if (!passive) setShowSuggestions(true);
    setError("");
    setSignIn("");
    try {
      const raw = productSearchRows(
        await query(
          {
            kind: "productSearch",
            start: range.start,
            end: range.end,
            storeIds: storeIds(scope),
            search: term,
          },
          controller.signal,
        ),
      );
      const byVariant = new Map<string, ProductSearchRow>();
      for (const row of raw) {
        const key = `${row.title}\u0000${row.sku}`;
        const previous = byVariant.get(key);
        if (previous) {
          previous.units += row.units;
          previous.sales += row.sales;
        } else byVariant.set(key, { ...row });
      }
      const variants = [...byVariant.values()];
      const byTitle = new Map<string, ProductSuggestion>();
      for (const row of variants) {
        const previous = byTitle.get(row.title);
        if (previous) {
          previous.units += row.units;
          previous.sales += row.sales;
        } else
          byTitle.set(row.title, {
            kind: "product",
            title: row.title,
            units: row.units,
            sales: row.sales,
          });
      }
      const products = [...byTitle.values()]
        .sort((a, b) => b.sales - a.sales)
        .slice(0, 10);
      const normalizedTerm = term.toLowerCase();
      const skuMatches = variants
        .filter(
          (row) => row.sku && row.sku.toLowerCase().includes(normalizedTerm),
        )
        .sort((a, b) => {
          const aMatch = a.sku.toLowerCase().startsWith(normalizedTerm) ? 0 : 1;
          const bMatch = b.sku.toLowerCase().startsWith(normalizedTerm) ? 0 : 1;
          return aMatch - bMatch || b.sales - a.sales;
        })
        .slice(0, 10)
        .map((row) => ({
          kind: "sku" as const,
          title: row.title,
          sku: row.sku,
          units: row.units,
          sales: row.sales,
        }));
      // A SKU hit is the product variant itself; don't also list its parent product.
      const found = skuMatches.length ? skuMatches : products;
      if (ticket === latest.current) {
        setMatches(found);
        setHasSearched(true);
      }
    } catch (reason) {
      if (!controller.signal.aborted && ticket === latest.current)
        setError(
          reason instanceof Error ? reason.message : "产品建议暂不可用。",
        );
    } finally {
      if (ticket === latest.current) setSuggesting(false);
    }
  }
  function chooseProduct(option: ProductSuggestion) {
    active.current?.abort();
    latest.current++;
    setBusy(true);
    setError("");
    setSignIn("");
    setIsEditingSearch(false);
    setSelected(option.title);
    setSelectedSku(option.kind === "sku" ? option.sku || "" : "");
    setMatches([]);
    setShowSuggestions(false);
    setTrend([]);
    setOrders([]);
    setOrderError("");
  }
  function changePreset(value: AnalysisPreset) {
    setPreset(value);
    if (value !== "custom") setRange(productPresetRange(value,timeZone));
  }
  function changeCustomRange(part: "start" | "end", value: string) {
    setRange((r) => ({ ...r, [part]: value }));
    setPreset("custom");
  }
  useEffect(() => {
    if (selected && !isEditingSearch) return;
    if (search.trim().length < 2 || !validRange) {
      setMatches([]);
      setHasSearched(false);
      setSuggesting(false);
      return;
    }
    setShowSuggestions(true);
    const timer = setTimeout(
      () => void searchProducts(undefined, true, search),
      300,
    );
    return () => clearTimeout(timer);
  }, [selected, isEditingSearch, search, range.start, range.end, scope]);
  useEffect(() => {
    if (!selected) return;
    if (isEditingSearch) {
      setBusy(false);
      return;
    }
    if (!validRange) {
      setTrend([]);
      setOrders([]);
      setOrderError("");
      setBusy(false);
      return;
    }
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const ticket = ++latest.current;
    setBusy(true);
    setError("");
    setSignIn("");
    setOrderError("");
    setTrend([]);
    setOrders([]);
    const requestRange = { ...range };
    const timer = window.setTimeout(() => {
      void readDetails(selected, requestRange, controller.signal, selectedSku)
        .then((result) => {
          if (ticket === latest.current) {
            setTrend(result.trend);
            setOrders(result.orders);
            setOrderError(result.orderError);
            setResultRange(requestRange);
          }
        })
        .catch((reason) => {
          if (!controller.signal.aborted && ticket === latest.current)
            setError(
              reason instanceof Error ? reason.message : "产品分析暂不可用。",
            );
        })
        .finally(() => {
          if (ticket === latest.current) setBusy(false);
        });
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    selected,
    selectedSku,
    isEditingSearch,
    range.start,
    range.end,
    scope,
    validRange,
  ]);
  const trendDays = validRange ? dates(range.start, range.end) : [];
  const series = trendDays.map((day) => ({
    day,
    value: trend
      .filter((row) => row.day === day)
      .reduce((sum, row) => sum + row[metric], 0),
  }));
  const chartHeight = 230,
    padLeft = 58,
    padRight = 20,
    padTop = 18,
    padBottom = 35,
    chartWidth = Math.max(860, series.length * 24 + padLeft + padRight),
    maxValue = Math.max(1, ...series.map((row) => row.value)) * 1.15;
  const x = (index: number) =>
    padLeft +
    (index * (chartWidth - padLeft - padRight)) /
      Math.max(1, series.length - 1);
  const y = (value: number) =>
    padTop + (1 - value / maxValue) * (chartHeight - padTop - padBottom);
  const line = series
    .map((row, index) => `${index ? "L" : "M"}${x(index)},${y(row.value)}`)
    .join(" ");
  const totalUnits = trend.reduce((sum, row) => sum + row.units, 0),
    totalSales = trend.reduce((sum, row) => sum + row.sales, 0);
  return (
    <section className="panel single-product-analysis">
      {scopeWarning && (
        <div className="notice warning" role="status">
          {scopeWarning}
        </div>
      )}
      <div className="panel-heading">
        <div>
          <span className="section-kicker">PRODUCT PERFORMANCE</span>
          <h2>单品销售分析</h2>
          <p>搜索产品查看销量与订单；选定后调整日期会自动更新结果。</p>
        </div>
        <Package size={17} />
      </div>
      <form
        className="product-analysis-filters"
        onSubmit={(event) => {
          event.preventDefault();
          if (search.trim().length >= 2 && validRange) setShowSuggestions(true);
        }}
      >
        <label className="analysis-search">
          <span>SKU / 产品标题关键词</span>
          <div>
            <Search size={15} />
            <input
              value={search}
              onFocus={() => setShowSuggestions(true)}
              onChange={(event) => {
                active.current?.abort();
                latest.current++;
                setBusy(false);
                setSuggesting(false);
                setSearch(event.target.value);
                setIsEditingSearch(true);
                setMatches([]);
                setHasSearched(false);
                setShowSuggestions(true);
              }}
              placeholder="输入 SKU 或产品标题的部分关键词"
            />
          </div>
        </label>
        <label className="analysis-period">
          <span>分析周期</span>
          <select
            value={preset}
            onChange={(event) =>
              changePreset(event.target.value as AnalysisPreset)
            }
          >
            <option value="today">今天</option>
            <option value="yesterday">昨天</option>
            <option value="7">过去 7 天</option>
            <option value="30">过去 30 天</option>
            <option value="custom">自定义</option>
          </select>
        </label>
        {preset === "custom" && (
          <div className="analysis-custom-dates">
            <label>
              <span>开始</span>
              <input
                type="date"
                value={range.start}
                max={today(timeZone)}
                onChange={(event) =>
                  changeCustomRange("start", event.target.value)
                }
              />
            </label>
            <label>
              <span>结束</span>
              <input
                type="date"
                value={range.end}
                max={today(timeZone)}
                onChange={(event) =>
                  changeCustomRange("end", event.target.value)
                }
              />
            </label>
          </div>
        )}
        <button
          className="button primary"
          type="submit"
          disabled={busy || search.trim().length < 2 || !validRange}
        >
          <Search size={14} />
          {suggesting ? "查找中" : "搜索产品"}
        </button>
      </form>
      {!validRange && preset === "custom" && (
        <div className="product-analysis-hint">
          请选择有效日期范围（最多 62 天）。
        </div>
      )}
      {showSuggestions &&
        (!selected || isEditingSearch) &&
        search.trim().length >= 2 &&
        matches.length > 0 && (
          <div className="product-match-list" role="listbox">
            <div className="match-heading">
              智能建议 · 选择产品标题查看全部 SKU，或选择具体 SKU
            </div>
            {matches.map((option) => (
              <button
                type="button"
                role="option"
                aria-selected={false}
                key={`${option.kind}-${option.title}-${option.sku || ""}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => chooseProduct(option)}
              >
                <span className="suggestion-kind">
                  {option.kind === "sku" ? "SKU" : "产品"}
                </span>
                <span className="suggestion-title">
                  <strong>{option.title}</strong>
                  {option.sku && <small>SKU: {option.sku}</small>}
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        )}
      {suggesting && showSuggestions && search.trim().length >= 2 && (
        <div className="product-analysis-hint">
          正在查找匹配的产品标题和 SKU…
        </div>
      )}
      {hasSearched &&
        !matches.length &&
        !suggesting &&
        (!selected || isEditingSearch) && (
          <div className="product-analysis-empty">
            所选店铺在当前日期范围内没有匹配的销售记录，请尝试扩大日期范围或切换店铺。
          </div>
        )}
      {error && (
        <div className="product-analysis-error" role="alert">
          {error}
          {signIn && (
            <>
              {" "}
              <a href={signIn}>重新连接 Shopify</a>
            </>
          )}
        </div>
      )}
      {selected && isEditingSearch && search.trim().length > 0 && (
        <div className="product-analysis-editing-note">
          正在查找下一款产品；当前分析会保留，选中结果后将在这里更新。
        </div>
      )}
      {selected && (
        <div className="product-analysis-result">
          <div className="analysis-selected">
            <div>
              <span>{selectedSku ? "当前 SKU" : "当前产品"}</span>
              <strong>{selected}</strong>
              {selectedSku && (
                <small className="selected-sku">SKU: {selectedSku}</small>
              )}
            </div>
            <span>{rangeLabel(resultRange)}</span>
          </div>
          {busy ? (
            <div className="product-analysis-empty">
              正在读取销量走势和订单明细…
            </div>
          ) : (
            <>
              <div className="analysis-kpis">
                <div>
                  <span>净售件数</span>
                  <strong>{num(totalUnits)}</strong>
                </div>
                <div>
                  <span>净销售额</span>
                  <strong>{money(totalSales)}</strong>
                </div>
                <div>
                  <span>订单数</span>
                  <strong>{orderError ? "—" : num(orders.length)}</strong>
                </div>
              </div>
              <div className="analysis-chart-panel">
                <div className="analysis-chart-heading">
                  <div>
                    <strong>销量走势图</strong>
                    <span>
                      {metric === "units" ? "按净售件数" : "按净销售额"}
                    </span>
                  </div>
                  <div className="product-controls">
                    <button
                      className={metric === "units" ? "active" : ""}
                      onClick={() => setMetric("units")}
                      type="button"
                    >
                      件数
                    </button>
                    <button
                      className={metric === "sales" ? "active" : ""}
                      onClick={() => setMetric("sales")}
                      type="button"
                    >
                      Revenue
                    </button>
                  </div>
                </div>
                {trend.length ? (
                  <div className="analysis-chart-wrap">
                    <svg
                      style={{
                        minWidth: `${chartWidth}px`,
                        height: `${chartHeight}px`,
                      }}
                      viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                      role="img"
                      aria-label={`${selected} ${metric === "units" ? "净售件数" : "净销售额"}趋势`}
                      onMouseLeave={() => setChartHover(null)}
                    >
                      <line
                        x1={padLeft}
                        x2={chartWidth - padRight}
                        y1={chartHeight - padBottom}
                        y2={chartHeight - padBottom}
                        stroke="#e7ebe2"
                      />
                      {[0, 1, 2, 3].map((i) => (
                        <g key={i}>
                          <line
                            x1={padLeft}
                            x2={chartWidth - padRight}
                            y1={
                              padTop +
                              (i * (chartHeight - padTop - padBottom)) / 3
                            }
                            y2={
                              padTop +
                              (i * (chartHeight - padTop - padBottom)) / 3
                            }
                            stroke="#edf0e9"
                            strokeDasharray="3 5"
                          />
                          <text
                            x={padLeft - 9}
                            y={
                              padTop +
                              (i * (chartHeight - padTop - padBottom)) / 3 +
                              3
                            }
                            textAnchor="end"
                            className="svg-label"
                          >
                            {metric === "units"
                              ? num(maxValue * (1 - i / 3))
                              : money(maxValue * (1 - i / 3))}
                          </text>
                        </g>
                      ))}
                      {series.length > 1 && (
                        <path
                          d={line}
                          fill="none"
                          stroke="#426b4c"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {series.map((point, index) => (
                        <g
                          key={point.day}
                          className="analysis-chart-point"
                          tabIndex={0}
                          role="group"
                          aria-label={`${point.day}: ${metric === "units" ? `${num(point.value)} 件` : money(point.value)}`}
                          onMouseEnter={() => setChartHover(index)}
                          onFocus={() => setChartHover(index)}
                          onBlur={() => setChartHover(null)}
                        >
                          <circle
                            cx={x(index)}
                            cy={y(point.value)}
                            r="13"
                            fill="transparent"
                            className="analysis-chart-hitarea"
                          />
                          <circle
                            cx={x(index)}
                            cy={y(point.value)}
                            r={chartHover === index ? 6 : 4}
                            fill="#426b4c"
                            stroke="white"
                            strokeWidth="2"
                            className="analysis-chart-dot"
                          />
                          <text
                            x={x(index)}
                            y={Math.max(
                              padTop + 9,
                              y(point.value) - (index % 2 === 0 ? 11 : 21),
                            )}
                            textAnchor="middle"
                            className="analysis-point-value"
                            paintOrder="stroke"
                            stroke="#fff"
                            strokeWidth="3"
                            strokeLinejoin="round"
                          >
                            {metric === "units"
                              ? new Intl.NumberFormat("en-US", {
                                  notation: "compact",
                                  maximumFractionDigits: 1,
                                }).format(point.value)
                              : new Intl.NumberFormat("en-US", {
                                  style: "currency",
                                  currency: currencyCode,
                                  notation: "compact",
                                  maximumFractionDigits: 1,
                                }).format(point.value)}
                          </text>
                          <text
                            x={x(index)}
                            y={chartHeight - 10}
                            textAnchor="middle"
                            className="svg-label"
                          >
                            {index === 0 ||
                            index === series.length - 1 ||
                            index === Math.floor(series.length / 2)
                              ? point.day.slice(5).replace("-", "/")
                              : ""}
                          </text>
                        </g>
                      ))}
                      {chartHover !== null &&
                        series[chartHover] &&
                        (() => {
                          const point = series[chartHover],
                            tipX = Math.max(
                              padLeft,
                              Math.min(
                                chartWidth - padRight - 122,
                                x(chartHover) - 61,
                              ),
                            ),
                            tipY = Math.max(3, y(point.value) - 48);
                          return (
                            <g
                              className="analysis-chart-tooltip"
                              pointerEvents="none"
                            >
                              <line
                                x1={x(chartHover)}
                                x2={x(chartHover)}
                                y1={padTop}
                                y2={chartHeight - padBottom}
                                stroke="#90a589"
                                strokeDasharray="3 4"
                              />
                              <rect
                                x={tipX}
                                y={tipY}
                                width="122"
                                height="40"
                                rx="6"
                                fill="#314d39"
                              />
                              <text
                                x={tipX + 9}
                                y={tipY + 15}
                                className="analysis-tooltip-date"
                              >
                                {point.day}
                              </text>
                              <text
                                x={tipX + 9}
                                y={tipY + 31}
                                className="analysis-tooltip-value"
                              >
                                {metric === "units"
                                  ? `${num(point.value)} 件`
                                  : money(point.value)}
                              </text>
                            </g>
                          );
                        })()}
                    </svg>
                  </div>
                ) : (
                  <div className="product-analysis-empty">
                    该产品在此时间段没有销量趋势数据。
                  </div>
                )}
              </div>
              <div className="analysis-orders">
                <div className="analysis-orders-heading">
                  <div>
                    <strong>订单明细</strong>
                    <span>按订单日期倒序</span>
                  </div>
                  <small>
                    {orderError
                      ? "暂不可用"
                      : `${orders.length.toLocaleString()} 笔`}
                  </small>
                </div>
                {orderError && (
                  <div className="product-analysis-order-warning">
                    订单明细暂时无法读取：{orderError} 销量、销售额和趋势仍按
                    Shopify 商品报表显示。
                  </div>
                )}
                <div className="table-scroll analysis-orders-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>日期</th>
                        <th>订单号</th>
                        <th>净售件数</th>
                        <th>净销售额</th>
                        <th>店铺</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((order) => (
                        <tr
                          key={`${order.shopId}-${order.orderId}-${order.day}`}
                        >
                          <td>{order.day}</td>
                          <td>#{order.orderId.split("/").pop()}</td>
                          <td>{num(order.units)}</td>
                          <td className="number-strong">
                            {money(order.sales)}
                          </td>
                          <td>{order.shopName}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!orders.length && !orderError && (
                    <div className="product-analysis-empty">
                      所选周期没有订单明细。
                    </div>
                  )}
                </div>
                {orders.length >= 20000 && (
                  <div className="product-analysis-hint">
                    订单明细达到 20,000 笔显示上限，请缩短日期范围。
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
export default function Dashboard() {
  const { canManageSettings, cloud, logout } = useLocalAccess();
  const [connectionBusy, setConnectionBusy] = useState(false);
  const [orderExportBusy, setOrderExportBusy] = useState(false);

  const [storeScope, setStoreScope] = useState<SingleStoreScope>("all");
  const [platform, setPlatform] = useState<Platform>("all");
  const [view, setView] = useState<View>("overview");
  const [range, setRange] = useState<Range>(initialRange);
  const [preset, setPreset] = useState<DatePreset|"custom">("today");
  const [includeToday,setIncludeToday]=useState(true);
  const [timeZone,setTimeZone]=useState(DEFAULT_REPORT_TIME_ZONE);
  const [topSortMetric, setTopSortMetric] =
    useState<ProductSortMetric>("units");
  const [topSortDirection, setTopSortDirection] =
    useState<SortDirection>("desc");
  const [detailSortMetric, setDetailSortMetric] =
    useState<ProductSortMetric>("units");
  const [detailSortDirection, setDetailSortDirection] =
    useState<SortDirection>("desc");
  const [data, setData] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [signIn, setSignIn] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  const [metric, setMetric] = useState<keyof Metrics>("total_sales");
  const [search, setSearch] = useState("");
  const [info, setInfo] = useState(false);
  const [menu, setMenu] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [draft, setDraft] = useState<Range>(initialRange);
  const [toast, setToast] = useState("");
  const active = useRef<AbortController | null>(null);
  const latest = useRef(0);
  async function load(r: Range, scope: StoreScope = storeScope, dateOptions={preset,includeToday}) {
    const ticket = ++latest.current;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setData(null);
    setError("");
    setSignIn("");
    setProgress("读取店铺时区与销售报表");
    const scopeWarnings = new Set<string>();
    async function call(args: Record<string, unknown>) {
      const response = await fetch("/api/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(args),
        signal: controller.signal,
      });
      const value = (await response.json()) as {
        status: string;
        message?: string;
        chatGPTSignInPath?: string;
        retryAfterMs?: number;
        result?: unknown;
      };
      if (value.status !== "success") {
        if (value.status === "reauthentication_required") setSignIn("/setup");
        if (value.retryAfterMs) setRetryAt(Date.now() + value.retryAfterMs);
        throw new Error(value.message || "数据读取未成功。");
      }
      const payload = unwrap(value.result);
      for (const warning of reportWarnings(payload)) scopeWarnings.add(warning);
      return payload;
    }
    try {
      const ids = storeIds(scope);
      const calendar=await loadReportCalendar(ids,controller.signal);
      if(ticket!==latest.current||controller.signal.aborted)return;
      setTimeZone(calendar.timeZone);
      if(dateOptions.preset!=="custom"){
        r=shopifyPresetRange(dateOptions.preset,calendar.timeZone,dateOptions.includeToday,new Date(calendar.now));
        setRange(r);
      }
      const prev = previousRange(r);
      const daily = tableRows(
        await call({
          kind: "daily",
          start: prev.start,
          end: r.end,
          storeIds: ids,
        }),
      );
      const warnings: string[] = [];
      let rows = daily.rows;
      const channels = [
        ...new Set(
          rows
            .filter(
              (x) =>
                x.shop_id === stores[0].shopId && x.platform === "unassigned" && x.sales_channel !== "未标记销售渠道",
            )
            .map((x) => x.sales_channel),
        ),
      ];
      if (channels.length) {
        setProgress("拆分聚合渠道中的平台订单");
        try {
          const detail = tableRows(
            await call({
              kind: "detail",
              start: prev.start,
              end: r.end,
              storeIds: [stores[0].shopId],
              channels,
            }),
          ).rows;
          const ids = [
            ...new Set(
              detail
                .map((r) => "gid://shopify/Order/" + r.order_id)
                .filter((id) => /^gid:\/\/shopify\/Order\/\d+$/.test(id)),
            ),
          ];
          if (ids.length > 5000)
            warnings.push(
              "需识别的订单超过 5,000 笔，本次只识别前 5,000 笔，其余保留为待识别。",
            );
          const limited = ids.slice(0, 5000);
          const metadata = new Map<string, OrderMeta>();
          // Two bounded batches at a time reduce latency without unbounded provider requests.
          for (let i = 0; i < limited.length; i += 500) {
            const batches = [
              limited.slice(i, i + 250),
              limited.slice(i + 250, i + 500),
            ].filter((ids) => ids.length);
            setProgress(
              `识别平台订单 ${Math.min(i + 500, limited.length).toLocaleString()} / ${limited.length.toLocaleString()}`,
            );
            const results = await Promise.all(
              batches.map((ids) => call({ kind: "attribution", ids })),
            );
            for (const result of results) {
              const raw = result as {
                data?: { nodes: (OrderMeta | null)[] };
                errors?: { message: string }[];
              };
              if (raw.errors?.length || !raw.data?.nodes)
                throw new Error("部分平台订单属性未能读取。");
              for (const node of raw.data.nodes)
                if (node) metadata.set(node.id, node);
            }
          }
          const resolved = reconcile(rows, detail, metadata);
          rows = resolved.rows;
          if (resolved.mismatch)
            warnings.push(
              "部分订单明细与渠道汇总未对齐，已保留原始渠道汇总并标为待识别。",
            );
        } catch (e) {
          if (controller.signal.aborted) throw e;
          warnings.push(
            "平台拆分未完成：" +
              (e instanceof Error ? e.message : "请刷新重试。") +
              " 聚合渠道暂显示为待识别。",
          );
        }
      }
      let engagement: EngagementRow[] = [];
      let salesSources: RevenueSourceRow[] = [];
      let products: ProductRow[] = [];
      let topProducts: ProductRow[] = [];
      try {
        engagement = engagementRows(
          await call({
            kind: "engagement",
            start: prev.start,
            end: r.end,
            storeIds: ids,
          }),
        );
      } catch (e) {
        if (controller.signal.aborted) throw e;
        warnings.push(
          "Session / CR 暂不可用：" +
            (e instanceof Error ? e.message : "请稍后刷新。"),
        );
      }
      // Attribution revenue is shown for the selected range only. Do not fetch the
      // comparison period here: Shopify's attribution report can otherwise look
      // like it is carrying the prior range into a one-day selection.
      try {
        salesSources = revenueSourceRows(
          await call({
            kind: "revenueSources",
            start: r.start,
            end: r.end,
            storeIds: ids,
          }),
        );
      } catch (e) {
        if (controller.signal.aborted) throw e;
        warnings.push(
          "来源营收暂不可用：" +
            (e instanceof Error ? e.message : "请稍后刷新。"),
        );
      }
      try {
        products = productRows(
          await call({
            kind: "products",
            start: r.start,
            end: r.end,
            storeIds: ids,
          }),
        );
        topProducts = products;
      } catch (e) {
        if (controller.signal.aborted) throw e;
        warnings.push(
          "商品销量明细暂不可用：" +
            (e instanceof Error ? e.message : "请稍后刷新。"),
        );
      }
      if (ticket === latest.current)
        setData({
          rows,
          engagement,
          salesSources,
          products,
          topProducts,
          scope,
          range: r,
          previous: prev,
          shop: daily.shop,
          at: new Date().toISOString(),
          warnings: [...scopeWarnings, ...warnings],
          mode: "live",
        });
    } catch (e) {
      if (ticket === latest.current && !controller.signal.aborted)
        setError(e instanceof Error ? e.message : "数据读取失败。");
    } finally {
      if (ticket === latest.current) {
        setBusy(false);
        setProgress("");
      }
    }
  }
  async function detectConnection() {
    await load(range, storeScope);
  }
  useEffect(() => {
    void load(range, "all");
    return () => {
      active.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 3500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  function changeRange(r: Range, nextPreset:DatePreset|"custom"="custom", nextIncludeToday=includeToday) {
    setRange(r);
    setHover(null);
    if (data?.mode === "demo") {
      setData(demoData(r, storeScope));
      setError("");
    } else void load(r,storeScope,{preset:nextPreset,includeToday:nextIncludeToday});
  }
  function changeStore(scope: StoreScope) {
    setStoreScope(scope);
    setPlatform("all");
    setHover(null);
    setData(null);
    if (data?.mode === "demo") setData(demoData(range, scope));
    else void load(range, scope);
  }

  function demo() {
    ++latest.current;
    active.current?.abort();
    setBusy(false);
    setError("");
    setSignIn("");
    setData(demoData(range, storeScope));
  }
  const current =
    data?.scope === storeScope
      ? data.rows.filter(
          (r) => r.day >= data.range.start && r.day <= data.range.end,
        )
      : [];
  const before =
    data?.scope === storeScope
      ? data.rows.filter(
          (r) => r.day >= data.previous.start && r.day <= data.previous.end,
        )
      : [];
  const selected = current.filter(
    (r) => platform === "all" || r.platform === platform,
  );
  const selectedBefore = before.filter(
    (r) => platform === "all" || r.platform === platform,
  );
  const totals = add(selected),
    prior = add(selectedBefore),
    all = add(current);
  const money = (n: number, digits = 0) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: data?.shop.currencyCode || "USD",
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(n);
  const num = (n: number) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n);
  const change = (now: number, prev: number) =>
    prev > 0 ? ((now - prev) / prev) * 100 : null;
  const discountNow = Math.abs(totals.discounts),
    discountBefore = Math.abs(prior.discounts),
    discountDelta = change(discountNow, discountBefore);
  const engagementNow =
    data?.scope === storeScope
      ? data.engagement.filter(
          (r) => r.day >= data.range.start && r.day <= data.range.end,
        )
      : [];
  const engagementBefore =
    data?.scope === storeScope
      ? data.engagement.filter(
          (r) => r.day >= data.previous.start && r.day <= data.previous.end,
        )
      : [];
  const sessionsNow = engagementNow.reduce((sum, r) => sum + r.sessions, 0),
    sessionsBefore = engagementBefore.reduce((sum, r) => sum + r.sessions, 0);
  const completedNow = engagementNow.reduce((sum, r) => sum + r.completed, 0),
    completedBefore = engagementBefore.reduce((sum, r) => sum + r.completed, 0);
  const crNow = sessionsNow ? (completedNow / sessionsNow) * 100 : null,
    crBefore = sessionsBefore ? (completedBefore / sessionsBefore) * 100 : null;
  const revenueRangeMatches =
    !!data &&
    data.scope === storeScope &&
    data.range.start === range.start &&
    data.range.end === range.end;
  const salesRevenueRows = revenueRangeMatches
    ? data!.salesSources.filter(
        (r) => r.day >= range.start && r.day <= range.end,
      )
    : [];
  const sessionChannels = [
    ...new Set(
      [...engagementNow, ...engagementBefore].map((r) => r.referring_channel),
    ),
  ]
    .map((name) => {
      const now = engagementNow
        .filter((r) => r.referring_channel === name)
        .reduce((sum, r) => sum + r.sessions, 0);
      return {
        name,
        now,
        prior: engagementBefore
          .filter((r) => r.referring_channel === name)
          .reduce((sum, r) => sum + r.sessions, 0),
        share: sessionsNow ? (now / sessionsNow) * 100 : 0,
      };
    })
    .sort((a, b) => b.now - a.now);
  const salesRevenueTotal = salesRevenueRows.reduce(
    (sum, r) => sum + r.total_sales,
    0,
  );
  const revenueAttributionUnavailable = !!data?.warnings.some((w) =>
    w.startsWith("来源营收暂不可用"),
  );
  const salesChannels = [...new Set(salesRevenueRows.map(salesSourceName))]
    .map((key) => {
      const [name, trafficType] = key.split("\u0000");
      return {
        key,
        name,
        trafficType,
        revenue: salesRevenueRows
          .filter((r) => salesSourceName(r) === key)
          .reduce((sum, r) => sum + r.total_sales, 0),
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
  const sessionPeak = Math.max(
    1,
    ...sessionChannels.flatMap((row) => [row.now, row.prior]),
  );
  const topSessionChannel = sessionChannels[0];
  const rankedTopProducts = sortProducts(
    data?.topProducts || [],
    topSortMetric,
    topSortDirection,
  ).slice(0, 20);
  const sortedProducts = sortProducts(
    data?.products || [],
    detailSortMetric,
    detailSortDirection,
  );
  const topRankValue = (p: ProductRow) => p[topSortMetric];
  const topRankMax = Math.max(1, ...rankedTopProducts.map(topRankValue));
  const aov = (m: Metrics) =>
    m.orders ? (m.gross_sales + m.discounts) / m.orders : 0;
  const metricDefs = [
    {
      id: "total_sales" as const,
      label: "销售总额",
      value: money(totals.total_sales, 2),
      delta: change(totals.total_sales, prior.total_sales),
      note: "包含运费、税费与销售调整",
      icon: TrendingUp,
    },
    {
      id: "orders" as const,
      label: "订单数",
      value: num(totals.orders),
      delta: change(totals.orders, prior.orders),
      note: "Shopify 报表订单口径",
      icon: Store,
    },
    {
      id: "net_sales" as const,
      label: "净销售额",
      value: money(totals.net_sales, 2),
      delta: change(totals.net_sales, prior.net_sales),
      note: "商品销售减折扣及销售冲回",
      icon: BarChart3,
    },
  ];
  const deltaBadge = (delta: number | null) => (
    <span
      className={
        "delta " +
        (delta === null ? "neutral" : delta >= 0 ? "positive" : "negative")
      }
    >
      {delta === null ? (
        "—"
      ) : (
        <>
          {delta >= 0 ? (
            <ArrowUpRight size={13} />
          ) : (
            <ArrowDownRight size={13} />
          )}{" "}
          {Math.abs(delta).toFixed(1)}%
        </>
      )}
    </span>
  );
  const scopeName =
    storeScope === "all"
      ? "Lakeside + LTD 两店合并"
      : stores.find((s) => s.id === storeScope)?.label || "当前店铺";
  const salesDelta = change(totals.total_sales, prior.total_sales),
    sessionDelta = change(sessionsNow, sessionsBefore),
    orderDelta = change(totals.orders, prior.orders),
    aovDelta = change(aov(totals), aov(prior));
  const crPointDelta =
    crNow !== null && crBefore !== null ? crNow - crBefore : null;
  const topSkuByRevenue = data?.products
    .slice()
    .sort((a, b) => b.sales - a.sales)[0];
  const funnelConclusion = !data
    ? "等待读取真实数据。"
    : crPointDelta !== null && crPointDelta <= -0.3
      ? `转化效率走弱：CR 较上期下降 ${Math.abs(crPointDelta).toFixed(2)} 个百分点，当前为 ${crNow!.toFixed(2)}%。`
      : sessionDelta !== null &&
          sessionDelta <= -10 &&
          salesDelta !== null &&
          salesDelta < 0
        ? `当前销售回落伴随 Sessions 下降 ${Math.abs(sessionDelta).toFixed(1)}%，优先关注获客流量是否减少。`
        : sessionDelta !== null &&
            sessionDelta >= 10 &&
            (salesDelta === null || salesDelta < sessionDelta / 2)
          ? `流量增长（Sessions +${sessionDelta.toFixed(1)}%）尚未等比例转化为销售，需检查新增渠道流量质量与落地页承接。`
          : salesDelta !== null && salesDelta >= 5
            ? `销售额增长 ${salesDelta.toFixed(1)}%；结合订单 ${orderDelta === null ? "无可比基数" : `${orderDelta >= 0 ? "+" : ""}${orderDelta.toFixed(1)}%`} 与 AOV ${aovDelta === null ? "无可比基数" : `${aovDelta >= 0 ? "+" : ""}${aovDelta.toFixed(1)}%`} 判断增长来自订单量还是客单价。`
            : `销售额 ${salesDelta === null ? "暂无可比基数" : `${salesDelta >= 0 ? "上升" : "下降"} ${Math.abs(salesDelta).toFixed(1)}%`}；Session ${sessionDelta === null ? "暂无可比基数" : `${sessionDelta >= 0 ? "上升" : "下降"} ${Math.abs(sessionDelta).toFixed(1)}%`}，CR ${crNow === null ? "暂无数据" : `${crNow.toFixed(2)}%（上期 ${crBefore!.toFixed(2)}%）`}。`;
  const aiSummary = !data
    ? "读取 Shopify 报表后，将结合销售、订单、Session、CR、来源结构与 SKU 表现给出运营判断。"
    : `${scopeName} · ${nameOf(platform)} · ${rangeLabel(data.range)}。销售总额 ${money(totals.total_sales, 2)}，订单 ${num(totals.orders)}（${orderDelta === null ? "上期无可比基数" : `${orderDelta >= 0 ? "+" : ""}${orderDelta.toFixed(1)}%`}）；Sessions ${num(sessionsNow)}，CR ${crNow === null ? "—" : crNow.toFixed(2) + "%"}。${funnelConclusion}${topSessionChannel ? ` 来源贡献最高为 ${sessionChannelName(topSessionChannel.name)}，占 Sessions ${topSessionChannel.share.toFixed(1)}%。` : ""}${topSkuByRevenue ? ` SKU 销售额领先：${topSkuByRevenue.title}（${num(topSkuByRevenue.units)} 件，${money(topSkuByRevenue.sales, 2)}）。` : ""}`;
  const actions: string[] = [];
  if (data && crPointDelta !== null && crPointDelta <= -0.3)
    actions.push(
      `先拆分 ${sessionChannelName(topSessionChannel?.name || "")} 来源的落地页与设备表现；检查高流量商品 PDP 库存、运费/促销信息和结账报错，定位 CR 下滑环节。`,
    );
  if (data && sessionDelta !== null && sessionDelta <= -10) {
    const weakest = sessionChannels
      .filter((s) => s.prior > 0)
      .sort((a, b) => change(a.now, a.prior)! - change(b.now, b.prior)!)[0];
    actions.push(
      `Sessions 环比下降 ${Math.abs(sessionDelta).toFixed(1)}%；优先复核${weakest ? `${sessionChannelName(weakest.name)}来源（${change(weakest.now, weakest.prior)!.toFixed(1)}%）` : "主要流量来源"}的投放/EDM排期、链接有效性及站内入口曝光。`,
    );
  }
  if (
    data &&
    salesDelta !== null &&
    salesDelta < 0 &&
    orderDelta !== null &&
    orderDelta <= -5
  )
    actions.push(
      `订单同步下降 ${Math.abs(orderDelta).toFixed(1)}%；检查畅销 SKU 的可售库存、价格/优惠展示和首页/集合页曝光，优先恢复有库存且有流量的商品。`,
    );
  if (data && aovDelta !== null && aovDelta <= -5)
    actions.push(
      `AOV 环比下降 ${Math.abs(aovDelta).toFixed(1)}%；核对折扣是否过深及低价商品占比，测试套装、关联推荐和满额门槛，避免只靠降价拉单。`,
    );
  if (data && topSkuByRevenue)
    actions.push(
      `为「${topSkuByRevenue.title}」确认未来 7–14 天库存覆盖，并在 PDP/购物车加入相关搭配；观察加购率和连带件数验证增量。`,
    );
  if (data && topSessionChannel && topSessionChannel.share >= 50)
    actions.push(
      `${sessionChannelName(topSessionChannel.name)}贡献 ${topSessionChannel.share.toFixed(1)}% Sessions，避免单一来源依赖；为第二大来源安排一个可追踪的商品/促销入口并比较其 Session 与订单表现。`,
    );
  if (!actions.length && data) {
    const nextChannel = sessionChannels.find(
      (s) => s.name !== topSessionChannel?.name,
    );
    actions.push(
      `当前未触发明显下滑预警；维持主力来源 ${topSessionChannel ? sessionChannelName(topSessionChannel.name) : "的流量入口"}，选取${nextChannel ? sessionChannelName(nextChannel.name) : "第二来源"}做小规模素材或落地页测试，并用 CR、订单和 AOV 评估是否放量。`,
    );
    if (topSkuByRevenue)
      actions.push(
        `保持「${topSkuByRevenue.title}」库存与核心坑位，增加一个关联 SKU/套装测试，按净售件数和净销售额复盘。`,
      );
  }
  if (!actions.length) actions.push("等待完整数据后再生成运营动作。");
  const comparison = platforms
    .filter((p) => p.id !== "all")
    .map((p) => ({
      ...p,
      metrics: add(current.filter((r) => r.platform === p.id)),
      prior: add(before.filter((r) => r.platform === p.id)),
    }));
  const visibleComparison = comparison.filter(
    (p) =>
      current.some((r) => r.platform === p.id) ||
      ["shopify", "amazon", "walmart", "target"].includes(p.id),
  );
  const days = data
    ? dates(data.range.start, data.range.end)
    : dates(range.start, range.end);
  const series = days.map((day, i) => ({
    day,
    value: add(selected.filter((r) => r.day === day))[metric],
    previous: add(
      selectedBefore.filter(
        (r) => r.day === shiftDay(data?.previous.start || range.start, i),
      ),
    )[metric],
  }));
  const maxY =
    Math.max(1, ...series.flatMap((r) => [r.value, r.previous])) * 1.18;
  const chartW = 860,
    chartH = 240,
    padL = 65,
    padR = 18,
    padT = 24,
    padB = 34;
  const ix = (i: number) =>
    padL + (i * (chartW - padL - padR)) / Math.max(1, series.length - 1);
  const iy = (v: number) => padT + (1 - v / maxY) * (chartH - padT - padB);
  const path = (field: "value" | "previous") =>
    series.map((r, i) => `${i ? "L" : "M"}${ix(i)},${iy(r[field])}`).join(" ");
  const metricName = metric === "orders" ? "订单数" : "销售额";
  const coverage = all.orders
    ? Math.max(
        0,
        ((all.orders -
          add(current.filter((r) => r.platform === "unassigned")).orders) /
          all.orders) *
          100,
      )
    : null;
  const sources = [...new Set(selected.map((r) => r.sales_channel))]
    .map((name) => ({
      name,
      rows: selected.filter((r) => r.sales_channel === name),
    }))
    .filter((s) => s.name.toLowerCase().includes(search.toLowerCase()));
  function csv() {
    if (!data) return;
    const body = [
      [
        "日期",
        "店铺",
        "平台",
        "原始渠道",
        "销售总额 (" + data.shop.currencyCode + ")",
        "净销售额",
        "订单数",
        "折扣",
        "销售冲回",
      ],
      ...selected.map((r) => [
        r.day,
        r.shop_name,
        nameOf(r.platform),
        r.sales_channel,
        r.total_sales,
        r.net_sales,
        r.orders,
        r.discounts,
        r.sales_reversals,
      ]),
    ]
      .map((line) =>
        line
          .map((v) => {
            let s = String(v);
            if (typeof v === "string" && /^[=+@\-\t\r]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `channel-desk-${data.mode}-${storeScope}-${platform}-${data.range.start}-${data.range.end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setToast("已导出当前平台与日期范围的数据");
  }
  async function downloadOrders() {
    if (!data || busy || orderExportBusy || data.mode !== "live") return;
    const selectedRange = { ...data.range };
    const selectedScope = storeScope, selectedPlatform = platform;
    setOrderExportBusy(true);
    setToast("正在读取订单，订单较多时可能需要几分钟…");
    try {
      const response = await fetch("/api/orders/export", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...selectedRange, storeIds: storeIds(selectedScope), platform: selectedPlatform }),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.message || "订单导出失败，请稍后重试。");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url;
      a.download = `channel-desk-orders-${selectedScope}-${selectedPlatform}-${selectedRange.start}-${selectedRange.end}.csv`;
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      const missing = Number(response.headers.get("X-Missing-Email-Count") || 0);
      setToast(`已导出 ${response.headers.get("X-Order-Count") || 0} 笔订单${missing ? `，${missing} 笔未提供或未同步邮箱` : ""}。按订单创建日期筛选，金额含税运费，与销售报表口径可能不同。`);
    } catch (e) { setToast(e instanceof Error ? e.message : "订单导出失败，请稍后重试。"); }
    finally { setOrderExportBusy(false); }
  }
  function nav(v: View) {
    setView(v);
    setMenu(false);
  }
  return (
    <div className="app-shell">
      <aside className={"sidebar" + (menu ? " open" : "")}>
        <a className="brand" href="/" aria-label="Channel Desk 首页">
          <span className="brand-icon">
            <BarChart3 size={23} />
          </span>
          <span>
            channel<span className="brand-light">desk</span>
            <sup>®</sup>
          </span>
        </a>
        <div className="workspace">
          <span className="workspace-icon">L</span>
          <div>
            <strong>
              {data?.mode === "demo" ? "Demo workspace" : scopeName}
            </strong>
            <small>{cloud ? "双店零售工作空间" : "本地双店零售工作空间"}</small>
          </div>
          <ShieldCheck size={15} />
        </div>
        <div className="nav-label">工作空间</div>
        <nav>
          <button
            className={view === "overview" ? "active" : ""}
            onClick={() => nav("overview")}
          >
            <LayoutDashboard size={18} />
            销售概览
            <span className="nav-dot" />
          </button>
          <button
            className={view === "compare" ? "active" : ""}
            onClick={() => nav("compare")}
          >
            <BarChart3 size={18} />
            渠道对比
          </button>
          <button className={view === "new-products" ? "active" : ""} onClick={() => nav("new-products")}><Sparkles size={18} />新品看板</button>
          <button
            className={view === "sources" ? "active" : ""}
            onClick={() => nav("sources")}
          >
            <Link2 size={18} />
            数据源与口径
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="hosting-note">
            <ShieldCheck size={21} />
            <strong>只读连接，按需读取</strong>
            <p>
              {cloud
                ? "通过 Shopify 授权读取报表"
                : "仅在本机运行 · 无需数据库"}
              <br />
              {cloud
                ? "持有共享密码的同事可以访问"
                : "本机直接只读访问 Shopify"}
            </p>
          </div>
          <button className="help-link" onClick={() => setInfo(true)}>
            <CircleHelp size={17} />
            指标说明
            <ArrowUpRight size={15} />
          </button>
          <div className="profile">
            <span>LC</span>
            <div>
              <strong>零售运营工作台</strong>
              <small>Channel Desk / {cloud ? "Sales" : "Local"}</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-button"
              aria-label="打开菜单"
              onClick={() => setMenu(!menu)}
            >
              <Menu size={20} />
            </button>
            <span>工作空间</span>
            <ChevronRight size={13} />
            <strong>
              {view === "new-products" ? "新品看板" : view === "overview"
                ? "销售概览"
                : view === "compare"
                  ? "渠道对比"
                  : "数据源与口径"}
            </strong>
          </div>
          <div className="topbar-right">
            <span
              className={
                "connection-pill " + (data?.mode === "live" ? "connected" : "")
              }
            >
              <span />
              {data?.mode === "demo"
                ? "演示数据"
                : busy
                  ? "正在读取"
                  : data
                    ? "Shopify 已连接"
                    : "等待连接"}
            </span>
            <button
              className="text-button logout-button"
              onClick={() => void logout()}
            >
              退出登录
            </button>
            <span className="top-avatar">LC</span>
          </div>
        </header>
        <main>
          {view === "new-products" ? <NewProducts /> : <>
          <div className="title-row">
            <div>
              <div className="eyebrow">
                COMMERCE INTELLIGENCE <span>/</span> 多店铺经营看板
              </div>
              <h1>
                {view === "overview"
                  ? "业务表现，一屏看清。"
                  : view === "compare"
                    ? "渠道表现，按需展开。"
                    : "让每笔销售，有据可循。"}
              </h1>
              <p className="subtitle">
                {view === "overview"
                  ? "选择店铺查看整体表现，再按需筛选销售渠道。"
                  : view === "compare"
                    ? "平台明细作为可选视图，查看渠道销售贡献。"
                    : "直接读取 Shopify，用真实的平台属性还原销售来源。"}
              </p>
            </div>
            <div className="export-actions">
            <button className="button export" onClick={downloadOrders}
              disabled={!data || busy || orderExportBusy || data.mode !== "live"}
              title="按当前店铺、平台及创建日期导出最近60天订单，含金额和邮箱；当前看板访问者均可使用">
              {orderExportBusy ? <LoaderCircle className="spin" size={15} /> : <Download size={15} />}
              {orderExportBusy ? "正在导出订单…" : "导出订单"}
            </button>
            <button
              className="button export"
              onClick={csv}
              disabled={!data || busy}
            >
              <Download size={15} />
              导出报表
            </button>
            </div>
          </div>
          <div
            className="store-switcher"
            role="group"
            aria-label="选择店铺与合并范围"
          >
            <button
              className={storeScope === "all" ? "active" : ""}
              onClick={() => changeStore("all")}
            >
              <span>两店合并</span>
              <small>
                {cloud ? "分别读取 · 合并汇总" : "分别读取 · 本地汇总"}
              </small>
            </button>
            {stores.map((s) => (
              <button
                key={s.id}
                className={storeScope === s.id ? "active" : ""}
                onClick={() => changeStore(s.id)}
              >
                <span>{s.label}</span>
                <small>单店数据</small>
              </button>
            ))}
          </div>
          <div className="personal-connection">
            <ShieldCheck size={15} />
            <span>
              {cloud ? "双店销售看板" : "本地双店看板"}
              <small>
                {cloud
                  ? "共享密码登录 · 可查看和导出双店数据 · 两店分别读取"
                  : "凭据只保存在本机 · 两店分别授权 · 缺少任一店数据时不生成合计"}
              </small>
            </span>
            {canManageSettings && (
              <a className="button" href="/setup">
                店铺授权与设置
              </a>
            )}
          </div>
          <div className="toolbar">
            <div className="filter-controls">
              {storeScope === "ltd" ? (
                <div className="platform-locked">
                  <span>平台筛选</span>
                  <strong>仅 Shopify</strong>
                  <small>LTD Commodities 无第三方平台销售数据</small>
                </div>
              ) : (
                <label className="platform-select">
                  <span>
                    平台筛选 <em>可选</em>
                  </span>
                  <select
                    value={platform}
                    onChange={(e) => {
                      setPlatform(e.target.value as Platform);
                      setHover(null);
                    }}
                  >
                    {platforms.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="date-control">
              <button
                className="button date-button"
                onClick={() => {
                  setDraft(range);
                  setDateOpen(!dateOpen);
                }}
              >
                <CalendarDays size={15} />
                {preset === "today"
                  ? "今天"
                  : preset === "yesterday"
                    ? "昨天"
                    : ["7", "14", "30"].includes(preset)
                      ? "最近 " + preset + " 天"
                      : "自定义日期"}
                <ChevronDown size={13} />
              </button>
              {dateOpen && (
                <div className="date-popover">
                  <strong>选择日期范围</strong>
                  <div className="quick-dates">
                    {[
                      ["today", "今天"],
                      ["yesterday", "昨天"],
                      ["7", "近 7 天"],
                      ["14", "近 14 天"],
                      ["30", "近 30 天"],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        onClick={() => {
                          const next=key as DatePreset;
                          const chosen=shopifyPresetRange(next,timeZone,includeToday);
                          setPreset(next);
                          changeRange(chosen,next);
                          setDateOpen(false);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {["7","14","30"].includes(preset)&&<label style={{display:"flex",alignItems:"center",gap:8}}>
                    <input type="checkbox" checked={includeToday} onChange={event=>{
                      const include=event.target.checked;setIncludeToday(include);
                      changeRange(shopifyPresetRange(preset as DatePreset,timeZone,include),preset,include);
                    }}/>包含今天（进行中）
                  </label>}
                  <small>按店铺时区计算；滚动范围为前 N 个完整日，勾选后加上今天。</small>
                  <label>
                    开始日期
                    <input
                      type="date"
                      value={draft.start}
                      onChange={(e) =>
                        setDraft({ ...draft, start: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    结束日期
                    <input
                      type="date"
                      value={draft.end}
                      max={today(timeZone)}
                      onChange={(e) =>
                        setDraft({ ...draft, end: e.target.value })
                      }
                    />
                  </label>
                  <small>最多 31 天，同时读取等长的上一周期。</small>
                  <button
                    className="button primary"
                    disabled={
                      !draft.start ||
                      !draft.end ||
                      draft.start > draft.end ||
                      draft.end > today(timeZone) ||
                      dates(draft.start, draft.end).length > 31
                    }
                    onClick={() => {
                      setPreset("custom");
                      changeRange(draft);
                      setDateOpen(false);
                    }}
                  >
                    应用日期
                  </button>
                </div>
              )}
            </div>
            <button
              className="icon-button refresh"
              aria-label="刷新真实数据"
              title="刷新真实数据"
              disabled={busy || connectionBusy || Date.now() < retryAt}
              onClick={() => void detectConnection()}
            >
              <RefreshCw size={16} className={busy ? "spin" : ""} />
            </button>
          </div>
          <div className="range-meta">
            <span>
              {rangeLabel(data?.range || range)}{" "}
              <span className="muted">· 对比 {rangeLabel(data?.previous||previousRange(range))}{range.end===today(timeZone)?" · 今天数据进行中":""}</span>
            </span>
            <span>
              {data?.shop.currencyCode || "USD"}{" "}
              <span className="muted">
                / {data?.shop.ianaTimezone || "店铺时区"}
              </span>
            </span>
          </div>
          {busy && (
            <div className="notice loading" role="status">
              <LoaderCircle size={16} className="spin" />
              {progress}
              <span>按需读取，不存储销售明细</span>
            </div>
          )}
          {error && (
            <div className="notice error" role="alert">
              <CircleHelp size={18} />
              <div>
                <strong>本次数据读取未完成</strong>
                <p>
                  {error}
                  {data ? " 下方保留上次成功读取的数据。" : ""}
                </p>
              </div>
              {signIn && (
                <a className="button" href={signIn}>
                  配置本地授权
                  <ExternalLink size={14} />
                </a>
              )}
              <button
                className="button"
                disabled={busy || connectionBusy || Date.now() < retryAt}
                onClick={() => void detectConnection()}
              >
                重试
              </button>
              <button className="text-button" onClick={demo}>
                查看演示
              </button>
            </div>
          )}
          {data?.mode === "demo" && (
            <div className="notice demo">
              <CircleHelp size={17} />
              <span>
                <strong>演示模式</strong> · 以下为模拟数据，不代表实际业务。
              </span>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => void load(range)}
              >
                切回真实数据
                <ArrowRight size={14} />
              </button>
            </div>
          )}
          {data?.warnings.map((w, i) => (
            <div className="notice warning" key={i}>
              <CircleHelp size={16} />
              {w}
            </div>
          ))}
          {!busy && error && data && (
            <div className="stale-label">
              上次成功读取：{rangeLabel(data.range)} ·{" "}
              {new Date(data.at).toLocaleString("zh-CN")} · 当前显示的是旧数据
            </div>
          )}
          {view !== "sources" && (
            <section
              className="platform-overview"
              aria-labelledby="platform-overview-title"
            >
              <div className="platform-overview-heading">
                <div>
                  <span className="section-kicker">SALES PLATFORMS</span>
                  <h2 id="platform-overview-title">销售平台</h2>
                  <p>点击平台，查看对应销售指标与趋势</p>
                </div>
                <button
                  className="text-button"
                  onClick={() => {
                    setView(view === "compare" ? "overview" : "compare");
                    setPlatform("all");
                  }}
                >
                  {view === "compare" ? "返回概览" : "平台详细对比"}
                  <ArrowRight size={14} />
                </button>
              </div>
              <div
                className="platform-overview-grid"
                role="group"
                aria-label="销售平台销售额与订单数"
              >
                {platforms
                  .filter((p) =>
                    ["all", "shopify", "amazon", "walmart", "target"].includes(
                      p.id,
                    ),
                  )
                  .map((p) => {
                    const rows =
                        p.id === "all"
                          ? current
                          : current.filter((r) => r.platform === p.id),
                      amounts = p.id === "all" ? all : add(rows),
                      has = !!data && rows.length > 0;
                    return (
                      <button
                        key={p.id}
                        className={
                          "platform-peek-card" +
                          (platform === p.id ? " active" : "")
                        }
                        aria-pressed={platform === p.id}
                        onClick={() => {
                          setPlatform(p.id);
                          setHover(null);
                        }}
                      >
                        <span className="platform-peek-title">
                          <Mark id={p.id} small />
                          {p.name}
                          {platform === p.id && <Check size={14} />}
                        </span>
                        <strong>
                          {has ? money(amounts.total_sales, 2) : "—"}
                        </strong>
                        <small>
                          {!data
                            ? busy
                              ? "正在读取平台订单…"
                              : "等待数据"
                            : has
                              ? `${num(amounts.orders)} 单`
                              : "本周期未识别到销售记录"}
                        </small>
                      </button>
                    );
                  })}
              </div>
              <div className="platform-overview-foot">
                <span>
                  {scopeName} · {rangeLabel(data?.range || range)}
                </span>
                <div>
                  {platforms
                    .filter((p) => ["other", "unassigned"].includes(p.id))
                    .map((p) => {
                      const amounts = add(
                        current.filter((r) => r.platform === p.id),
                      );
                      return (
                        <button
                          className={platform === p.id ? "selected" : ""}
                          key={p.id}
                          onClick={() => {
                            setPlatform(p.id);
                            setHover(null);
                          }}
                          aria-pressed={platform === p.id}
                        >
                          {p.name}
                          <strong>
                            {data ? money(amounts.total_sales, 2) : "—"}
                          </strong>
                          <span>{data ? `${num(amounts.orders)} 单` : ""}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </section>
          )}
          {view !== "sources" && (
            <>
              <section
                className="overview-section"
                aria-labelledby="overview-title"
              >
                <div className="section-title">
                  <span>BUSINESS SNAPSHOT</span>
                  <h2 id="overview-title">Overview</h2>
                  <p>关键经营指标 · 当前周期对比紧邻的上一等长周期</p>
                </div>
                <div className="metrics-grid" aria-label="关键销售指标">
                  {metricDefs.map((m) => (
                    <button
                      key={m.id}
                      className={
                        "metric-card" + (metric === m.id ? " focused" : "")
                      }
                      onClick={() => setMetric(m.id)}
                    >
                      <div className="metric-title">
                        {m.label}
                        <m.icon size={16} />
                      </div>
                      <div className="metric-value">
                        {data ? (
                          m.value
                        ) : (
                          <span className="skeleton value-skeleton" />
                        )}
                      </div>
                      <div className="metric-foot">
                        {data ? (
                          deltaBadge(m.delta)
                        ) : (
                          <span className="delta neutral">—</span>
                        )}
                        <span>较上一周期</span>
                      </div>
                      <p>{m.note}</p>
                    </button>
                  ))}
                  <div className="metric-card aov-card">
                    <div className="metric-title">
                      平均订单金额
                      <Globe2 size={16} />
                    </div>
                    <div className="metric-value">
                      {data ? (
                        money(aov(totals), 2)
                      ) : (
                        <span className="skeleton value-skeleton" />
                      )}
                    </div>
                    <div className="metric-foot">
                      {data ? (
                        deltaBadge(change(aov(totals), aov(prior)))
                      ) : (
                        <span className="delta neutral">—</span>
                      )}
                      <span>较上一周期</span>
                    </div>
                    <p>折后商品销售额 ÷ 订单数</p>
                  </div>
                  <div className="metric-card">
                    <div className="metric-title">
                      Sessions · Online Store
                      <Users size={16} />
                    </div>
                    <div className="metric-value">
                      {data ? (
                        num(sessionsNow)
                      ) : (
                        <span className="skeleton value-skeleton" />
                      )}
                    </div>
                    <div className="metric-foot">
                      {data ? (
                        deltaBadge(change(sessionsNow, sessionsBefore))
                      ) : (
                        <span className="delta neutral">—</span>
                      )}
                      <span>较上一周期</span>
                    </div>
                    <p>Shopify 在线商店访问次数 · 不按平台筛选</p>
                  </div>
                  <div className="metric-card">
                    <div className="metric-title">
                      CR · Online Store
                      <TrendingUp size={16} />
                    </div>
                    <div className="metric-value">
                      {data && crNow !== null ? crNow.toFixed(2) + "%" : "—"}
                    </div>
                    <div className="metric-foot">
                      {data && crNow !== null && crBefore !== null ? (
                        deltaBadge(
                          crBefore
                            ? ((crNow - crBefore) / crBefore) * 100
                            : null,
                        )
                      ) : (
                        <span className="delta neutral">—</span>
                      )}
                      <span>较上一周期</span>
                    </div>
                    <p>完成结账 Session ÷ Sessions · 全店口径</p>
                  </div>
                </div>
              </section>
              <section className="ai-panel">
                <div className="ai-icon">
                  <Sparkles size={17} />
                </div>
                <div className="ai-copy">
                  <div className="ai-heading">
                    <strong>AI 关键数据小结</strong>
                    <span>基于当前筛选与 Shopify 报表</span>
                  </div>
                  <p>{aiSummary}</p>
                  <div className="action-list">
                    <span>建议运营动作</span>
                    {actions.map((action, i) => (
                      <div key={i}>
                        <b>{String(i + 1).padStart(2, "0")}</b>
                        {action}
                      </div>
                    ))}
                  </div>
                </div>
                <span className="ai-tag">INSIGHTS</span>
              </section>
              <section className="panel session-panel">
                <div className="panel-heading">
                  <div>
                    <span className="section-kicker">
                      TRAFFIC & ATTRIBUTION
                    </span>
                    <h2>Session</h2>
                    <p>
                      按 Shopify referring channel 查看访问量、占总 Sessions
                      比例及与上一等长周期的变化。
                    </p>
                  </div>
                  {topSessionChannel && (
                    <div className="session-leader">
                      <span>TOP SOURCE</span>
                      <strong>
                        {sessionChannelName(topSessionChannel.name)}
                      </strong>
                      <small>
                        {num(topSessionChannel.now)} sessions ·{" "}
                        {topSessionChannel.share.toFixed(1)}%
                      </small>
                    </div>
                  )}
                </div>
                <div className="session-legend">
                  <span>
                    <i className="current-key" />
                    当前周期
                  </span>
                  <span>
                    <i className="prior-key" />
                    上一周期
                  </span>
                </div>
                <div className="session-source-list">
                  {sessionChannels.slice(0, 8).map((source, i) => (
                    <div className="session-source-row" key={source.name}>
                      <div className="session-source-meta">
                        <span className={"source-rank rank-" + (i + 1)}>
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <strong>{sessionChannelName(source.name)}</strong>
                        <span className="session-stat-group">
                          <span className="session-count">
                            {num(source.now)} sessions
                          </span>
                          <span
                            className="session-share"
                            title="占当前日期范围总 Sessions 的比例"
                          >
                            {source.share.toFixed(1)}%
                          </span>
                        </span>
                        {deltaBadge(change(source.now, source.prior))}
                      </div>
                      <div
                        className="session-bars"
                        aria-label={`${sessionChannelName(source.name)}：当前 ${num(source.now)}，占比 ${source.share.toFixed(1)}%，上一周期 ${num(source.prior)}`}
                      >
                        <span
                          className="session-bar prior"
                          style={{
                            width: (source.prior / sessionPeak) * 100 + "%",
                          }}
                        />
                        <span
                          className="session-bar current"
                          style={{
                            width: (source.now / sessionPeak) * 100 + "%",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  {data && !sessionChannels.length && (
                    <div className="product-empty">
                      所选日期范围没有会话来源记录
                    </div>
                  )}
                  {!data && (
                    <div className="product-empty">
                      读取成功后展示来源渠道和周期变化
                    </div>
                  )}
                </div>
                <div className="session-foot">
                  来源：Shopify Sessions 报表 · referring_channel ·
                  当前周期与等长上一周期。
                </div>
              </section>
              <div
                className={
                  view === "compare"
                    ? "charts-grid with-share"
                    : "charts-grid with-revenue"
                }
              >
                <section className="panel trend-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>
                        {metric === "orders"
                          ? "订单趋势"
                          : metric === "net_sales"
                            ? "净销售额趋势"
                            : "销售总额趋势"}
                      </h2>
                      <p>
                        {nameOf(platform)}的每日{metricName}变化
                      </p>
                    </div>
                    <div className="chart-toggle">
                      <button
                        className={metric !== "orders" ? "active" : ""}
                        onClick={() => setMetric("total_sales")}
                      >
                        销售额
                      </button>
                      <button
                        className={metric === "orders" ? "active" : ""}
                        onClick={() => setMetric("orders")}
                      >
                        订单数
                      </button>
                    </div>
                  </div>
                  <div className="chart-summary">
                    <strong>
                      {data
                        ? metric === "orders"
                          ? num(totals.orders)
                          : money(totals[metric], 2)
                        : "—"}
                    </strong>
                    <span className="legend">
                      <i />
                      本周期 <i className="previous" />
                      上一周期
                    </span>
                  </div>
                  {data && (
                    <>
                      <div
                        className="chart-wrap"
                        onMouseLeave={() => setHover(null)}
                      >
                        <svg
                          viewBox={`0 0 ${chartW} ${chartH}`}
                          role="img"
                          aria-label={`${nameOf(platform)}每日${metricName}趋势，横轴日期，纵轴${metric === "orders" ? "订单数（笔）" : data.shop.currencyCode + " 金额"}`}
                        >
                          {[0, 1, 2, 3, 4].map((i) => (
                            <g key={i}>
                              <line
                                x1={padL}
                                x2={chartW - padR}
                                y1={iy((maxY * i) / 4)}
                                y2={iy((maxY * i) / 4)}
                                stroke="#eceee8"
                                strokeDasharray="3 5"
                              />
                              <text
                                x={padL - 12}
                                y={iy((maxY * i) / 4) + 4}
                                textAnchor="end"
                                className="svg-label"
                              >
                                {metric === "orders"
                                  ? num((maxY * i) / 4)
                                  : money((maxY * i) / 4)}
                              </text>
                            </g>
                          ))}
                          <path
                            d={path("previous")}
                            fill="none"
                            stroke="#c6cdc5"
                            strokeWidth="2"
                            strokeDasharray="5 5"
                          />
                          <path
                            d={path("value")}
                            fill="none"
                            stroke="#38624c"
                            strokeWidth="2.8"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                          {series.map((r, i) => (
                            <g key={r.day}>
                              {(i %
                                Math.max(1, Math.floor(series.length / 6)) ===
                                0 ||
                                i === series.length - 1) && (
                                <text
                                  x={ix(i)}
                                  y={chartH - 10}
                                  textAnchor="middle"
                                  className="svg-label"
                                >
                                  {r.day.slice(5).replace("-", "/")}
                                </text>
                              )}
                              <rect
                                x={
                                  ix(i) -
                                  (chartW - padL - padR) /
                                    Math.max(1, series.length - 1) /
                                    2
                                }
                                y={padT}
                                width={
                                  (chartW - padL - padR) /
                                  Math.max(1, series.length - 1)
                                }
                                height={chartH - padT - padB}
                                fill="transparent"
                                onMouseEnter={() => setHover(i)}
                              />
                            </g>
                          ))}
                          {hover !== null && series[hover] && (
                            <g>
                              <line
                                x1={ix(hover)}
                                x2={ix(hover)}
                                y1={padT}
                                y2={chartH - padB}
                                stroke="#9caa9e"
                                strokeDasharray="3 3"
                              />
                              <circle
                                cx={ix(hover)}
                                cy={iy(series[hover].value)}
                                r="5"
                                fill="#38624c"
                                stroke="white"
                                strokeWidth="2"
                              />
                            </g>
                          )}
                        </svg>
                        {hover !== null && series[hover] && (
                          <div
                            className="chart-tooltip"
                            style={{
                              left:
                                Math.min(
                                  78,
                                  Math.max(16, (ix(hover) / chartW) * 100),
                                ) + "%",
                            }}
                          >
                            <strong>{series[hover].day}</strong>
                            <span>
                              本周期{" "}
                              <b>
                                {metric === "orders"
                                  ? num(series[hover].value)
                                  : money(series[hover].value, 2)}
                              </b>
                            </span>
                            <span>
                              上一周期{" "}
                              <b>
                                {metric === "orders"
                                  ? num(series[hover].previous)
                                  : money(series[hover].previous, 2)}
                              </b>
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="chart-caption">
                        横轴：日期 · 纵轴：
                        {metric === "orders"
                          ? "订单数（笔）"
                          : `${data.shop.currencyCode} 金额`}{" "}
                        · 来源：Shopify Analytics · {rangeLabel(data.range)}
                      </div>
                    </>
                  )}
                  {!data && (
                    <div className="chart-pending">
                      <BarChart3 size={33} />
                      <strong>
                        {busy ? "正在获取销售趋势" : "等待 Shopify 数据"}
                      </strong>
                      <span>成功读取后展示真实的每日销售表现</span>
                      {!busy && (
                        <button className="button" onClick={demo}>
                          体验演示看板
                        </button>
                      )}
                    </div>
                  )}
                </section>
                {view === "overview" && (
                  <section className="panel revenue-channel-panel">
                    <div className="panel-heading">
                      <div>
                        <span className="section-kicker">
                          SALES ATTRIBUTION
                        </span>
                        <h2>营销来源营收</h2>
                        <p>
                          Shopify Online Store · Direct / Klaviyo / Google
                          等营销来源
                        </p>
                      </div>
                      <strong className="revenue-total">
                        {!revenueRangeMatches
                          ? busy
                            ? "读取中…"
                            : "—"
                          : salesRevenueRows.length
                            ? money(salesRevenueTotal, 2)
                            : revenueAttributionUnavailable
                              ? "—"
                              : "等待报表"}
                      </strong>
                    </div>
                    <div className="revenue-channel-list">
                      {salesChannels.map((channel, i) => (
                        <div className="revenue-channel-row" key={channel.name}>
                          <span className="revenue-rank">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <strong>{channel.name}</strong>
                          <span className="traffic-type">
                            {channel.trafficType}
                          </span>
                          <span className="revenue-amount">
                            {money(channel.revenue, 2)}
                          </span>
                          <span className="revenue-share">
                            {salesRevenueTotal
                              ? (
                                  (channel.revenue / salesRevenueTotal) *
                                  100
                                ).toFixed(1) + "%"
                              : "—"}
                          </span>
                          <i className="revenue-track">
                            <b
                              style={{
                                width:
                                  (salesRevenueTotal
                                    ? (channel.revenue / salesRevenueTotal) *
                                      100
                                    : 0) + "%",
                              }}
                            />
                          </i>
                        </div>
                      ))}
                      {!salesChannels.length && (
                        <div className="product-empty">
                          {!revenueRangeMatches && busy
                            ? "正在读取所选日期的渠道营收…"
                            : data
                              ? "当前日期范围暂无来源营收明细"
                              : "读取成功后展示各来源 Revenue 和占比"}
                        </div>
                      )}
                    </div>
                    <div className="revenue-channel-foot">
                      口径与 Shopify Growth → Attribution 一致：Marketing
                      channel × Traffic type，Last non-direct click；仅含
                      Shopify Online Store 订单。占比以当前店铺和日期范围内报表
                      Revenue 合计为分母。
                    </div>
                  </section>
                )}
                {view === "compare" && (
                  <section className="panel share-panel">
                    <div className="panel-heading">
                      <div>
                        <h2>渠道销售结构</h2>
                        <p>当前店铺范围 · 可选拆分视图</p>
                      </div>
                      <Globe2 size={17} />
                    </div>
                    <div className="share-total">
                      <span>所选平台销售总额</span>
                      <strong>{data ? money(all.total_sales) : "—"}</strong>
                    </div>
                    <div className="share-bar">
                      {comparison
                        .filter((p) => p.metrics.total_sales > 0)
                        .map((p) => (
                          <button
                            key={p.id}
                            title={`${p.name} ${money(p.metrics.total_sales, 2)}`}
                            style={{
                              flex: p.metrics.total_sales,
                              background: p.color,
                            }}
                            onClick={() => setPlatform(p.id)}
                            aria-label={`查看 ${p.name}`}
                          />
                        ))}
                    </div>
                    <div className="share-list">
                      {visibleComparison
                        .slice()
                        .sort(
                          (a, b) =>
                            b.metrics.total_sales - a.metrics.total_sales,
                        )
                        .map((p) => (
                          <button key={p.id} onClick={() => setPlatform(p.id)}>
                            <span
                              className="share-dot"
                              style={{ background: p.color }}
                            />
                            <span>{p.name}</span>
                            <strong>
                              {data
                                ? all.total_sales > 0
                                  ? (
                                      (p.metrics.total_sales /
                                        all.total_sales) *
                                      100
                                    ).toFixed(1) + "%"
                                  : "—"
                                : "—"}
                            </strong>
                          </button>
                        ))}
                    </div>
                    <div className="share-foot">
                      <ShieldCheck size={14} />
                      {coverage !== null
                        ? `订单平台识别覆盖率 ${coverage.toFixed(1)}%`
                        : "平台来源以订单属性为准"}
                    </div>
                  </section>
                )}
              </div>
              {view === "compare" && (
                <section className="panel table-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>销售平台拆分</h2>
                      <p>
                        平台拆分为可选视图；仅 Lakeside Collection
                        有第三方平台销售数据。
                      </p>
                    </div>
                    <button
                      className="text-button"
                      onClick={() => {
                        setView(view === "compare" ? "overview" : "compare");
                        setPlatform("all");
                      }}
                    >
                      {view === "compare" ? "返回概览" : "查看全部平台"}
                      <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>销售平台</th>
                          <th>销售总额</th>
                          <th>净销售额</th>
                          <th>订单数</th>
                          <th>平均订单金额</th>
                          <th>销售额环比</th>
                          <th>销售占比</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleComparison.map((p) => {
                          const delta = change(
                            p.metrics.total_sales,
                            p.prior.total_sales,
                          );
                          const has = current.some((r) => r.platform === p.id);
                          return (
                            <tr
                              key={p.id}
                              className={
                                platform === p.id ? "highlight-row" : ""
                              }
                              onClick={() => {
                                setPlatform(p.id);
                                setView("overview");
                              }}
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  setPlatform(p.id);
                                  setView("overview");
                                }
                              }}
                            >
                              <td>
                                <div className="platform-cell">
                                  <Mark id={p.id} />
                                  <div>
                                    <strong>{p.name}</strong>
                                    <small>
                                      {!data
                                        ? "等待数据"
                                        : has
                                          ? p.id === "unassigned"
                                            ? "平台属性尚未确认"
                                            : "已识别销售来源"
                                          : "本周期未识别到销售记录"}
                                    </small>
                                  </div>
                                </div>
                              </td>
                              <td className="number-strong">
                                {data && has
                                  ? money(p.metrics.total_sales, 2)
                                  : "—"}
                              </td>
                              <td>
                                {data && has
                                  ? money(p.metrics.net_sales, 2)
                                  : "—"}
                              </td>
                              <td>
                                {data && has ? num(p.metrics.orders) : "—"}
                              </td>
                              <td>
                                {data && has ? money(aov(p.metrics), 2) : "—"}
                              </td>
                              <td>
                                {delta !== null && has ? (
                                  <span
                                    className={
                                      "delta " +
                                      (delta >= 0 ? "positive" : "negative")
                                    }
                                  >
                                    {delta >= 0 ? (
                                      <ArrowUpRight size={13} />
                                    ) : (
                                      <ArrowDownRight size={13} />
                                    )}{" "}
                                    {Math.abs(delta).toFixed(1)}%
                                  </span>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td>
                                <div className="table-share">
                                  <span>
                                    {has && all.total_sales > 0
                                      ? (
                                          (p.metrics.total_sales /
                                            all.total_sales) *
                                          100
                                        ).toFixed(1) + "%"
                                      : "—"}
                                  </span>
                                  <i>
                                    <b
                                      style={{
                                        width:
                                          Math.max(
                                            0,
                                            all.total_sales
                                              ? (p.metrics.total_sales /
                                                  all.total_sales) *
                                                  100
                                              : 0,
                                          ) + "%",
                                        background: p.color,
                                      }}
                                    />
                                  </i>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="table-footer">
                    <span>点击平台行，联动筛选上方指标和趋势。</span>
                    <span>
                      {data?.mode === "demo"
                        ? "模拟演示数据"
                        : data
                          ? "Shopify 实时读取结果"
                          : "尚未读取数据"}{" "}
                      · {data?.shop.currencyCode || "USD"}
                    </span>
                  </div>
                </section>
              )}
              <section className="product-grid">
                <div className="panel top-products-panel">
                  <div className="panel-heading product-heading">
                    <div>
                      <h2>销量 Top 20</h2>
                      <p>
                        {data
                          ? `${rangeLabel(data.range)} · 所选日期范围`
                          : "所选日期范围"}{" "}
                        · 依据所选指标排名
                      </p>
                    </div>
                    <div className="product-controls" aria-label="Top 20 排序">
                      <button
                        className={topSortMetric === "units" ? "active" : ""}
                        onClick={() => setTopSortMetric("units")}
                      >
                        件数
                      </button>
                      <button
                        className={topSortMetric === "sales" ? "active" : ""}
                        onClick={() => setTopSortMetric("sales")}
                      >
                        Revenue
                      </button>
                      <button
                        className="sort-direction"
                        onClick={() =>
                          setTopSortDirection(
                            topSortDirection === "desc" ? "asc" : "desc",
                          )
                        }
                        aria-label={
                          topSortDirection === "desc"
                            ? "切换为升序"
                            : "切换为降序"
                        }
                      >
                        {topSortDirection === "desc" ? "降序 ↓" : "升序 ↑"}
                      </button>
                    </div>
                  </div>
                  <div className="top-product-list">
                    {rankedTopProducts.length ? (
                      rankedTopProducts.map((product, i) => (
                        <div
                          className={"top-product top-product-" + (i + 1)}
                          key={product.title}
                        >
                          <span className={"rank rank-" + (i + 1)}>
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <div className="top-product-main">
                            <div className="top-product-name">
                              <strong>{product.title}</strong>
                              <small>
                                净售 {num(product.units)} 件 <span>·</span>{" "}
                                Revenue {money(product.sales, 2)}
                              </small>
                            </div>
                            <div className="sku-bar-track">
                              <i
                                style={{
                                  width:
                                    (topRankValue(product) / topRankMax) * 100 +
                                    "%",
                                }}
                              />
                            </div>
                          </div>
                          <b>
                            {topSortMetric === "units"
                              ? `${num(product.units)} 件`
                              : money(product.sales, 2)}
                          </b>
                        </div>
                      ))
                    ) : (
                      <div className="product-empty">
                        {data
                          ? "所选日期暂无商品销量"
                          : "读取成功后显示热销商品"}
                      </div>
                    )}
                  </div>
                </div>
                <section className="panel products-panel">
                  <div className="panel-heading product-heading">
                    <div>
                      <h2>产品销量明细</h2>
                      <p>当前日期范围 · Shopify Analytics 商品口径</p>
                    </div>
                    <div className="product-controls" aria-label="商品明细排序">
                      <button
                        className={detailSortMetric === "units" ? "active" : ""}
                        onClick={() => setDetailSortMetric("units")}
                      >
                        件数
                      </button>
                      <button
                        className={detailSortMetric === "sales" ? "active" : ""}
                        onClick={() => setDetailSortMetric("sales")}
                      >
                        Revenue
                      </button>
                      <button
                        className="sort-direction"
                        onClick={() =>
                          setDetailSortDirection(
                            detailSortDirection === "desc" ? "asc" : "desc",
                          )
                        }
                        aria-label={
                          detailSortDirection === "desc"
                            ? "切换为升序"
                            : "切换为降序"
                        }
                      >
                        {detailSortDirection === "desc" ? "降序 ↓" : "升序 ↑"}
                      </button>
                    </div>
                    <span className="product-count">
                      {data ? `${data.products.length} 个商品` : ""}
                    </span>
                  </div>
                  <div className="table-scroll products-table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>商品</th>
                          <th>净售件数</th>
                          <th>净销售额</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedProducts.map((product) => (
                          <tr key={product.title}>
                            <td>
                              <strong>{product.title}</strong>
                            </td>
                            <td>{num(product.units)}</td>
                            <td className="number-strong">
                              {money(product.sales, 2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {data && !data.products.length && (
                      <div className="product-empty">
                        所选日期范围没有商品销售记录
                      </div>
                    )}
                    {!data && (
                      <div className="product-empty">
                        读取成功后显示商品销售明细
                      </div>
                    )}
                  </div>
                  <div className="product-foot">
                    净售件数已扣除退回或冲回数量；商品统计来自 Shopify
                    报表，覆盖已同步至 Shopify 的销售。
                  </div>
                </section>
              </section>
              {
                <ProductAnalysisPanel
                  key={storeScope}
                  scope={storeScope}
                  currencyCode={data?.shop.currencyCode || "USD"}
                  timeZone={timeZone}
                />
              }
              <section className="bottom-strip">
                <div>
                  <span className="mini-label">折扣金额</span>
                  <strong>{data ? money(discountNow, 2) : "—"}</strong>
                  <span
                    className="discount-compare"
                    title={
                      data ? `上一等长周期：${rangeLabel(data.previous)}` : ""
                    }
                  >
                    较上期 {data ? money(discountBefore, 2) : "—"} ·{" "}
                    {discountDelta === null
                      ? "无可比基数"
                      : `${discountDelta >= 0 ? "+" : ""}${discountDelta.toFixed(1)}%`}
                  </span>
                </div>
                <div>
                  <span className="mini-label">销售冲回金额</span>
                  <strong>
                    {data ? money(Math.abs(totals.sales_reversals), 2) : "—"}
                  </strong>
                  <span>包含退货等销售减少，不等同现金退款</span>
                </div>
                <div className="definition-note">
                  <ShieldCheck size={22} />
                  <div>
                    <strong>数据来自同一个可信来源</strong>
                    <p>
                      Shopify Analytics + 订单平台属性
                      <br />
                      聚合渠道拆分后与原始报表核对
                    </p>
                  </div>
                  <button
                    className="icon-button"
                    onClick={() => setInfo(true)}
                    aria-label="查看数据口径"
                  >
                    <ArrowUpRight size={18} />
                  </button>
                </div>
              </section>
            </>
          )}
          {view === "sources" && (
            <div className="sources-view">
              <section className="source-hero">
                <div className="source-logo">
                  <Store size={30} />
                </div>
                <div>
                  <div className="eyebrow">CONNECTED SOURCE</div>
                  <h2>Shopify 统一销售数据</h2>
                  <p>
                    {scopeName} · {data?.shop.ianaTimezone || "使用店铺时区"}
                  </p>
                </div>
                <span className="badge">只读权限</span>
              </section>
              <div className="source-explainer">
                <div>
                  <span>01</span>
                  <h3>读取销售报表</h3>
                  <p>
                    本机服务使用各店独立授权直接读取
                    Shopify；两店均读取成功后才生成合计。
                  </p>
                </div>
                <div>
                  <span>02</span>
                  <h3>按需拆分平台</h3>
                  <p>
                    平台按原始销售渠道识别；Lakeside
                    的聚合连接器还会读取订单标签和渠道属性以核对平台归属。
                  </p>
                </div>
                <div>
                  <span>03</span>
                  <h3>保留可追溯口径</h3>
                  <p>
                    Session 按 referring channel
                    查看来源贡献及上期对比；销售保留原始渠道，无法确认的平台归属不会估算。
                  </p>
                </div>
              </div>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Shopify 原始销售渠道</h2>
                    <p>渠道不等同于平台，一个连接器可能包含多个平台。</p>
                  </div>
                  <label className="search">
                    <Search size={15} />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="搜索原始渠道"
                    />
                  </label>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>原始渠道名称</th>
                        <th>归属平台</th>
                        <th>订单数</th>
                        <th>销售总额</th>
                        <th>识别方式</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sources.map((s) => (
                        <tr key={s.name}>
                          <td>
                            <strong>{s.name}</strong>
                          </td>
                          <td>
                            {[
                              ...new Set(s.rows.map((r) => nameOf(r.platform))),
                            ].join(" / ")}
                          </td>
                          <td>{num(add(s.rows).orders)}</td>
                          <td>{money(add(s.rows).total_sales, 2)}</td>
                          <td>
                            {directPlatform(s.name) === "unassigned"
                              ? "订单属性 / 平台标签"
                              : "原始渠道名称"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!sources.length && (
                  <div className="no-results">
                    {data
                      ? "没有匹配的原始渠道"
                      : "读取成功后展示原始渠道及识别依据。"}
                  </div>
                )}
              </section>
              <div className="privacy-block">
                <ShieldCheck size={22} />
                <div>
                  <h3>本机运行，无需数据库</h3>
                  <p>
                    网页与只读查询服务都运行在本机。密钥仅存于本机受限文件，报表按需从
                    Shopify
                    读取，不写入数据库，也不会将销售快照打包到网页源码。关闭页面后，浏览器中的报表内存随之释放。
                  </p>
                </div>
              </div>
            </div>
          )}
          <footer>
            <span>
              <span className="footer-dot" />
              {data?.mode === "demo"
                ? "演示数据 · 仅用于体验"
                : data
                  ? "只读数据连接 · 不改变店铺数据"
                  : "安全只读连接"}
            </span>
            <span>
              {data
                ? `最近读取 ${new Date(data.at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", timeZone })}`
                : "CHANNEL DESK"}
              <span className="footer-divider">|</span>
              <button onClick={() => setInfo(true)}>
                指标口径与说明
                <ArrowUpRight size={12} />
              </button>
            </span>
          </footer>
          </>}
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}

      {info && (
        <div className="modal-backdrop" onClick={() => setInfo(false)}>
          <section
            className="info-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-heading">
              <div>
                <div className="eyebrow">DATA DICTIONARY</div>
                <h2 id="info-title">读懂你的销售指标</h2>
              </div>
              <button
                className="icon-button"
                autoFocus
                onClick={() => setInfo(false)}
                aria-label="关闭说明"
              >
                <X size={20} />
              </button>
            </div>
            <dl>
              <dt>销售总额</dt>
              <dd>
                Shopify 的
                total_sales，包括商品净销售、运费、税费及其他报表调整。不是平台到账金额或利润。
              </dd>
              <dt>净销售额</dt>
              <dd>Shopify 的 net_sales，商品销售减去折扣及销售冲回。</dd>
              <dt>平均订单金额</dt>
              <dd>
                （商品销售总额 + 折扣金额）÷
                订单数。折扣在源报表中通常为负值；采用所选周期汇总后计算。
              </dd>
              <dt>Session</dt>
              <dd>
                所选店铺范围的 Shopify Online Store 访问次数，按 referring
                channel 拆分来源；店铺平台筛选不改变 Session
                口径，也不覆盖第三方平台站外流量。
              </dd>
              <dt>CR</dt>
              <dd>
                完成结账的 Session ÷
                Session。可比较所选周期和紧邻的等长上一周期，不等同于各外部平台转化率。
              </dd>
              <dt>产品销量</dt>
              <dd>
                商品按 Shopify net_items_sold 和 net_sales
                汇总；净售件数已扣除退回或冲回数量。商品明细涵盖已同步到 Shopify
                的订单。
              </dd>
              <dt>销售冲回</dt>
              <dd>
                Shopify 的
                sales_reversals，涵盖退货等销售减少，不代表支付流水中的现金退款。
              </dd>
              <dt>平台归属</dt>
              <dd>
                Online Store、Shop 归入 Shopify；连接器订单按 Order Channel
                属性和明确的平台标签归类。冲突或缺失保留为待识别，其他独立渠道保留为其他渠道。
              </dd>
              <dt>时间与对比</dt>
              <dd>
                日期遵循店铺时区。默认日期为今天；今天和昨天按店铺时区计算。环比为紧邻的等长上一周期，上期为零时显示「—」。
              </dd>
              <dt>数据完整性</dt>
              <dd>
                仅包含已进入 Shopify
                的数据，源平台同步可能有延迟。平台未发现记录不等于未接入。每次最多查询
                31 天及上一周期，平台属性读取上限 5,000
                笔；未识别部分单独保留。超出 Shopify
                订单访问权限的历史记录可能无法识别。
              </dd>
              <dt>服务与权限</dt>
              <dd>
                网页与服务运行在本机，通过两店各自的应用只读授权直接读取
                Shopify。不需要数据库，不包含平台广告、佣金及结算数据。
              </dd>
            </dl>
            <button className="button primary" onClick={() => setInfo(false)}>
              了解了
              <Check size={15} />
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
