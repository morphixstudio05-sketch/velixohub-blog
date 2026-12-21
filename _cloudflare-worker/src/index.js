// Velixohub edge worker (Cloudflare). Sits in front of the GitHub Pages site and adds:
//  1. Markdown responses when a client asks for them (Accept: text/markdown)
//  2. RFC 8288 Link headers pointing agents at llms.txt, the Markdown version and the MCP server card
//  3. A public, read-only MCP server at /mcp (Streamable HTTP, stateless) with the site's guide search and calculators
//  4. The MCP Server Card at /.well-known/mcp/server-card.json
const SITE = "https://velixohub.in";
const SERVER_INFO = { name: "velixohub", title: "Velixohub", version: "1.0.0" };
const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
};

// ---------- tools ----------
const round2 = (n) => Math.round(n * 100) / 100;
function num(v, name) { const n = Number(v); if (v === null || v === undefined || v === "" || !isFinite(n)) throw new ToolError(name + " must be a number"); return n; }
class ToolError extends Error {}

async function originText(path) {
  const r = await fetch(SITE + path, { cf: { cacheTtl: 600, cacheEverything: true } });
  if (!r.ok) throw new Error("could not load " + path + " (" + r.status + ")");
  return r.text();
}
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'");
async function loadGuides() {
  const xml = await originText("/rss.xml");
  const items = [];
  const re = /<item><title>([\s\S]*?)<\/title><link>([\s\S]*?)<\/link>[\s\S]*?<description>([\s\S]*?)<\/description>/g;
  let m; while ((m = re.exec(xml))) items.push({ title: decode(m[1]), url: m[2], description: decode(m[3]) });
  return items;
}
async function loadFreeTools() {
  const html = await originText("/tools.html");
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!m) return [];
  const list = JSON.parse(m[1]).itemListElement || [];
  return list.map((it) => ({ name: it.name || (it.item && it.item.name), url: it.url || (it.item && it.item.url) }));
}

const TOOLS = [
  {
    name: "search_velixohub_guides",
    title: "Search Velixohub guides",
    description: "Search Velixohub's free how-to guides on using AI for small business and freelance work (emails, proposals, invoices, pricing, planning, customer support). Returns matching guide titles, URLs and summaries.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "Words to look for, e.g. 'invoice' or 'customer emails'. Leave empty to list all guides." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (a) => {
      const words = String((a && a.query) || "").toLowerCase().split(/\s+/).filter(Boolean);
      const hits = (await loadGuides()).filter((g) => { const hay = (g.title + " " + g.description).toLowerCase(); return words.every((w) => hay.includes(w)); });
      return { count: hits.length, guides: hits };
    },
  },
  {
    name: "list_velixohub_free_tools",
    title: "List Velixohub free tools",
    description: "List Velixohub's free browser tools (invoice generator, calculators, prompt builders and more) with their URLs.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async () => ({ tools: await loadFreeTools() }),
  },
  {
    name: "calculate_freelance_hourly_rate",
    title: "Freelance hourly rate",
    description: "Work out the hourly rate a freelancer needs, using the same formula as Velixohub's Freelance Hourly Rate Calculator: revenue needed = income / (1 - tax rate) + expenses; billable hours = (52 - weeks off) x hours per week x billable share.",
    inputSchema: {
      type: "object",
      properties: {
        take_home_income: { type: "number", description: "Take-home income wanted per year" },
        yearly_expenses: { type: "number", description: "Business expenses per year" },
        tax_rate_percent: { type: "number", description: "Tax rate in percent, e.g. 20" },
        hours_per_week: { type: "number", description: "Working hours per week" },
        billable_percent: { type: "number", description: "Share of working hours that can be billed, in percent, e.g. 60" },
        weeks_off: { type: "number", description: "Weeks off per year (holidays, sick days)" },
      },
      required: ["take_home_income", "yearly_expenses", "tax_rate_percent", "hours_per_week", "billable_percent", "weeks_off"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (i) => {
      const inc = num(i.take_home_income, "take_home_income"), exp = num(i.yearly_expenses, "yearly_expenses"), tax = num(i.tax_rate_percent, "tax_rate_percent") / 100;
      const h = num(i.hours_per_week, "hours_per_week"), b = num(i.billable_percent, "billable_percent") / 100, off = num(i.weeks_off, "weeks_off");
      if (tax >= 1) throw new ToolError("tax_rate_percent must be below 100");
      const billable = (52 - off) * h * b;
      if (billable <= 0) throw new ToolError("billable hours must be above zero");
      const revenue = inc / (1 - tax) + exp, rate = revenue / billable;
      return { hourly_rate: round2(rate), day_rate_8h: round2(rate * 8), billable_hours_per_year: round2(billable), revenue_needed_per_year: round2(revenue), calculator: SITE + "/freelance-hourly-rate-calculator.html" };
    },
  },
  {
    name: "calculate_profit_margin",
    title: "Profit margin and markup",
    description: "Given a cost and a selling price, return profit, profit margin (% of price) and markup (% of cost), as in Velixohub's Profit Margin Calculator.",
    inputSchema: { type: "object", properties: { cost: { type: "number", description: "Your cost" }, price: { type: "number", description: "Selling price" } }, required: ["cost", "price"] },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (i) => {
      const c = num(i.cost, "cost"), p = num(i.price, "price");
      return { profit: round2(p - c), margin_percent: p > 0 ? round2(((p - c) / p) * 100) : null, markup_percent: c > 0 ? round2(((p - c) / c) * 100) : null, calculator: SITE + "/profit-margin-calculator.html" };
    },
  },
  {
    name: "price_for_target_margin",
    title: "Price for a target margin",
    description: "Given a cost and a target profit margin in percent, return the selling price needed and the profit per item (price = cost / (1 - margin)).",
    inputSchema: { type: "object", properties: { cost: { type: "number", description: "Your cost" }, target_margin_percent: { type: "number", description: "Target margin in percent, from 0 to below 100" } }, required: ["cost", "target_margin_percent"] },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (i) => {
      const c = num(i.cost, "cost"), m = num(i.target_margin_percent, "target_margin_percent") / 100;
      if (m < 0 || m >= 1) throw new ToolError("target_margin_percent must be from 0 to below 100");
      const p = c / (1 - m);
      return { price: round2(p), profit: round2(p - c), calculator: SITE + "/profit-margin-calculator.html" };
    },
  },
];
const publicTool = ({ run, ...t }) => t;

// ---------- MCP (JSON-RPC over Streamable HTTP, stateless) ----------
const rpcResult = (id, result) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id === undefined ? null : id, error: { code, message } });

async function handleRpc(msg) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return rpcError(msg && msg.id, -32600, "Invalid Request");
  const isNotification = msg.id === undefined;
  const p = msg.params || {};
  let out;
  switch (msg.method) {
    case "initialize": {
      const v = PROTOCOL_VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : PROTOCOL_VERSIONS[0];
      out = rpcResult(msg.id, {
        protocolVersion: v,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: "Read-only tools for Velixohub (https://velixohub.in): search the AI how-to guides for small businesses and freelancers, list the free tools, and run the hourly-rate and profit-margin calculators.",
      });
      break;
    }
    case "ping": out = rpcResult(msg.id, {}); break;
    case "tools/list": out = rpcResult(msg.id, { tools: TOOLS.map(publicTool) }); break;
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === p.name);
      if (!tool) { out = rpcError(msg.id, -32602, "Unknown tool: " + p.name); break; }
      try {
        const data = await tool.run(p.arguments || {});
        out = rpcResult(msg.id, { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data, isError: false });
      } catch (e) {
        out = rpcResult(msg.id, { content: [{ type: "text", text: "Error: " + e.message }], isError: true });
      }
      break;
    }
    default:
      if (msg.method.startsWith("notifications/")) return null;
      out = rpcError(msg.id, -32601, "Method not found: " + msg.method);
  }
  return isNotification ? null : out;
}

async function handleMcp(request) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (request.method !== "POST") {
    return new Response(JSON.stringify(rpcError(null, -32000, "Use POST with JSON-RPC. This server does not open SSE streams.")), { status: 405, headers: { ...CORS, Allow: "POST, OPTIONS", "Content-Type": "application/json" } });
  }
  let body;
  try { body = await request.json(); } catch { return json(rpcError(null, -32700, "Parse error"), 400); }
  if (Array.isArray(body)) {
    const res = (await Promise.all(body.map(handleRpc))).filter(Boolean);
    return res.length ? json(res) : new Response(null, { status: 202, headers: CORS });
  }
  const res = await handleRpc(body);
  return res ? json(res) : new Response(null, { status: 202, headers: CORS });
}
const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj, null, 2), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", ...extra } });

function serverCard() {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json",
    version: "1.0",
    name: SERVER_INFO.name,
    title: SERVER_INFO.title,
    description: "Read-only MCP server for Velixohub: search practical AI guides for small businesses and freelancers, list free tools, and run the hourly-rate and profit-margin calculators.",
    serverInfo: SERVER_INFO,
    protocolVersion: PROTOCOL_VERSIONS[0],
    websiteUrl: SITE + "/",
    documentationUrl: SITE + "/llms.txt",
    iconUrl: SITE + "/logo.png",
    endpoint: SITE + "/mcp",
    transport: { type: "streamable-http", url: SITE + "/mcp", endpoint: "/mcp" },
    remotes: [{ type: "streamable-http", url: SITE + "/mcp" }],
    capabilities: { tools: { listChanged: false } },
    authentication: { required: false, schemes: [] },
    tools: TOOLS.map(publicTool),
    contact: { email: "support.velixohub@gmail.com", url: SITE + "/contact.html" },
  };
}

// ---------- Markdown negotiation + Link headers ----------
function mdPathFor(pathname) {
  let p = pathname;
  if (p === "" || p.endsWith("/")) p += "index.html";
  else if (!p.split("/").pop().includes(".")) p += ".html";
  if (!p.endsWith(".html")) return null;
  return "/md" + p.slice(0, -5) + ".md";
}
function wantsMarkdown(request) {
  const accept = (request.headers.get("Accept") || "").toLowerCase();
  if (!accept.includes("text/markdown")) return false;
  // honour q-values: markdown must be at least as preferred as html
  const q = (type) => { const m = accept.split(",").map((s) => s.trim()).find((s) => s.startsWith(type)); if (!m) return -1; const qm = m.match(/;\s*q=([0-9.]+)/); return qm ? parseFloat(qm[1]) : 1; };
  return q("text/markdown") >= q("text/html");
}
function linkHeader(mdPath) {
  return [
    `<${mdPath}>; rel="alternate"; type="text/markdown"`,
    `</llms.txt>; rel="describedby"; type="text/markdown"`,
    `</.well-known/mcp/server-card.json>; rel="mcp-server-card"; type="application/json"`,
    `</sitemap.xml>; rel="sitemap"; type="application/xml"`,
  ].join(", ");
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/mcp" || url.pathname === "/mcp/") return handleMcp(request);
    if (url.pathname === "/.well-known/mcp/server-card.json" || url.pathname === "/.well-known/mcp.json") {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
      return json(serverCard(), 200, { "Cache-Control": "public, max-age=3600" });
    }
    const mdPath = (request.method === "GET" || request.method === "HEAD") ? mdPathFor(url.pathname) : null;
    if (mdPath && wantsMarkdown(request)) {
      const md = await fetch(new URL(mdPath, url.origin).toString(), { cf: { cacheTtl: 600, cacheEverything: true } });
      if (md.ok) {
        return new Response(request.method === "HEAD" ? null : md.body, {
          status: 200,
          headers: {
            "Content-Type": "text/markdown; charset=utf-8",
            "Vary": "Accept",
            "Cache-Control": "public, max-age=600",
            "Content-Location": mdPath,
            "Link": `<${url.pathname}>; rel="alternate"; type="text/html", </llms.txt>; rel="describedby"; type="text/markdown"`,
            "Access-Control-Allow-Origin": "*",
          },
        });
      }
    }
    const res = await fetch(request);
    const type = res.headers.get("Content-Type") || "";
    if (mdPath && type.includes("text/html")) {
      const out = new Response(res.body, res);
      out.headers.set("Link", linkHeader(mdPath));
      out.headers.append("Vary", "Accept");
      return out;
    }
    return res;
  },
};
