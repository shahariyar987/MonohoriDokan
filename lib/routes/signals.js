// Behaviour signals for recommendations: views, searches and the like/dislike answers from the feedback popup.
// Only signed-in customers are tracked. Each product keeps one feedback answer; a new answer replaces the old one.
const { sendJson, readJson, cleanText } = require("../http");
const { currentUser, requireUser } = require("../session");
const { findProduct, productView, shopFor } = require("../views");
const { recommendedFor, trendingIds, bestSellerIds, discountSuggestions } = require("../recommend");

const SIGNAL_TYPES = ["view", "search", "cart", "like", "dislike"];

async function handleSignals({ store, request, response, pathname, method, persist }) {
  if (method === "POST" && pathname === "/api/signals") {
    const user = currentUser(store, request);
    if (!user || user.role !== "customer") {
      // Anonymous or non-customer activity is simply not recorded. Respond quietly.
      sendJson(response, 202, { recorded: false });
      return true;
    }
    const body = await readJson(request);
    const type = body.type;
    if (!SIGNAL_TYPES.includes(type)) {
      sendJson(response, 400, { error: "Unknown activity type." });
      return true;
    }
    store.signals = store.signals || [];
    const now = new Date().toISOString();
    if (type === "search") {
      const query = cleanText(body.query, 80);
      if (query.length >= 2) store.signals.push({ userId: user.id, type, query, at: now });
    } else {
      const product = findProduct(store, body.productId);
      if (!product) {
        sendJson(response, 404, { error: "Product not found." });
        return true;
      }
      if (type === "like" || type === "dislike") {
        // One answer per product: replace an earlier answer instead of stacking them.
        store.signals = store.signals.filter((item) => !(item.userId === user.id && item.productId === product.id && (item.type === "like" || item.type === "dislike")));
      }
      store.signals.push({ userId: user.id, type, productId: product.id, at: now });
    }
    persist();
    sendJson(response, 201, { recorded: true });
    return true;
  }

  // The feedback popup: has this customer already answered for this product?
  const feedbackMatch = pathname.match(/^\/api\/signals\/feedback\/([^/]+)$/);
  if (feedbackMatch && method === "GET") {
    const user = currentUser(store, request);
    const answer = user ? (store.signals || []).find((item) => item.userId === user.id && item.productId === decodeURIComponent(feedbackMatch[1]) && (item.type === "like" || item.type === "dislike")) : null;
    sendJson(response, 200, { answered: Boolean(answer), answer: answer ? answer.type : null });
    return true;
  }

  // Personalised picks for the signed-in customer; trending and best sellers for everyone.
  if (method === "GET" && pathname === "/api/recommendations") {
    const user = currentUser(store, request);
    const personal = user && user.role === "customer" ? recommendedFor(store, user.id, 6) : [];
    sendJson(response, 200, {
      forYou: personal.map((id) => productView(store, findProduct(store, id))),
      trending: trendingIds(store, 6).map((id) => productView(store, findProduct(store, id))),
      bestSellers: bestSellerIds(store, 6).map((id) => productView(store, findProduct(store, id))),
      personalised: personal.length > 0
    });
    return true;
  }

  // Seller only: products that deserve a discount to grow sales.
  if (method === "GET" && pathname === "/api/seller/suggestions") {
    const user = requireUser(store, request, response, ["seller"]);
    if (!user) return true;
    const shop = shopFor(store, `shop-${user.id}`);
    sendJson(response, 200, { suggestions: discountSuggestions(store, shop.id, 4) });
    return true;
  }

  return false;
}

module.exports = { handleSignals, SIGNAL_TYPES };
