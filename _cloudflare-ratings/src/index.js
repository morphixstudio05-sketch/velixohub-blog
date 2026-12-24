// Velixohub ratings: stars and short reviews for the free tools. See ../README.md.
const MAX_REVIEW = 500;
const MAX_BODY = 4000;
const PER_VISITOR_PER_DAY = 10;
const ALL_PER_DAY = 300;

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", ...headers },
  });
const fail = (status, error) => json({ error }, status);
const today = () => new Date().toISOString().slice(0, 10);

async function summary(env, tool) {
  const [totals, reviews] = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS n, AVG(stars) AS a FROM ratings WHERE tool = ?").bind(tool),
    env.DB.prepare("SELECT stars, review, created_on FROM ratings WHERE tool = ? AND review_status = 'approved' ORDER BY id DESC LIMIT 5").bind(tool),
  ]);
  const { n, a } = totals.results[0];
  return {
    count: n,
    average: n ? Math.round(a * 10) / 10 : null,
    reviews: reviews.results.map((r) => ({ stars: r.stars, text: r.review, month: r.created_on.slice(0, 7) })),
  };
}

// An IPv6 household usually holds a whole /64, so count that as one visitor.
function networkOf(ip) {
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

async function visitorHash(env, day, ip) {
  const fresh = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const [, row] = await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO daily_salt (day, salt) VALUES (?, ?)").bind(day, fresh),
    env.DB.prepare("SELECT salt FROM daily_salt WHERE day = ?").bind(day),
  ]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(row.results[0].salt + "|" + networkOf(ip)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cleanReview(value) {
  if (value === undefined || value === null) return { text: "" };
  if (typeof value !== "string") return { error: "The review must be text." };
  const text = value.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim();
  if (text.length > MAX_REVIEW) return { error: `Please keep the review under ${MAX_REVIEW} characters.` };
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.[a-z]{2,}\/\S/i.test(text)) return { error: "Please leave out links and email addresses." };
  if (/\S+@\S+\.\S+/.test(text)) return { error: "Please leave out links and email addresses." };
  return { text };
}

async function addRating(request, env, site, tool) {
  if (request.headers.get("Origin") !== site) return fail(403, "Ratings can only be sent from velixohub.in.");
  if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) return fail(415, "Send JSON.");
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY) return fail(413, "That is too long.");
  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail(413, "That is too long.");
  let body;
  try { body = JSON.parse(raw); } catch { return fail(400, "Send JSON."); }
  if (!body || typeof body !== "object") return fail(400, "Send JSON.");
  if (body.leave_blank) return fail(400, "Your rating was not saved. Please reload the page and try again.");
  const stars = body.stars;
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return fail(400, "Please choose 1 to 5 stars.");
  const review = cleanReview(body.review);
  if (review.error) return fail(400, review.error);
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip) return fail(400, "Your rating was not saved.");

  const day = today();
  const who = await visitorHash(env, day, ip);
  const [mine, all] = (await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS n FROM daily_limits WHERE day = ? AND who = ?").bind(day, who),
    env.DB.prepare("SELECT COUNT(*) AS n FROM daily_limits WHERE day = ?").bind(day),
  ])).map((r) => r.results[0].n);
  if (mine >= PER_VISITOR_PER_DAY || all >= ALL_PER_DAY) return fail(429, "We can't take more ratings today. Please try again tomorrow.");

  // Only pages that show the rating box can be rated.
  const page = await fetch(`${site}/${tool}.html`);
  if (!page.ok || !(await page.text()).includes('<div id="ratings">')) return fail(404, "This page can't be rated.");

  // One transaction: the primary key on daily_limits refuses a second vote, and then nothing is saved.
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO daily_limits (day, who, tool) VALUES (?, ?, ?)").bind(day, who, tool),
      env.DB.prepare("INSERT INTO ratings (tool, stars, review, review_status, created_on) VALUES (?, ?, ?, ?, ?)")
        .bind(tool, stars, review.text || null, review.text ? "pending" : "none", day),
    ]);
  } catch (e) {
    if (/UNIQUE constraint/i.test(String(e && e.message))) return fail(409, "A rating for this tool was already sent from your network today.");
    throw e;
  }
  return json({ saved: true, review_pending: Boolean(review.text), ...(await summary(env, tool)) }, 201);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const site = env.SITE || "https://velixohub.in";
    const m = url.pathname.match(/^\/api\/ratings\/([a-z0-9-]{1,80})$/);
    if (!m) return fail(404, "Not found.");
    try {
      if (request.method === "GET") return json(await summary(env, m[1]), 200, { "Cache-Control": "public, max-age=60" });
      if (request.method === "POST") return await addRating(request, env, site, m[1]);
      return json({ error: "Method not allowed." }, 405, { Allow: "GET, POST" });
    } catch (e) {
      console.error(e);
      return fail(503, "Ratings are not available right now. Please try again later.");
    }
  },
  async scheduled(event, env) {
    const day = today();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM daily_limits WHERE day < ?").bind(day),
      env.DB.prepare("DELETE FROM daily_salt WHERE day < ?").bind(day),
    ]);
  },
};
