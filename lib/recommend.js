// Recommendation engine. Everything is computed from signals the store already keeps:
// views, searches, bag adds, purchases, and the like/dislike answers from the feedback popup.
// Nothing here calls an external service.

const DAY = 24 * 60 * 60 * 1000;

// How strongly each action says "this person is interested".
const WEIGHTS = { view: 1, search: 1.5, cart: 3, purchase: 5, like: 4, dislike: -4 };

// Older activity counts for less: a signal loses half its weight every 30 days.
function recencyFactor(at, now) {
  const ageDays = Math.max(0, (now - Date.parse(at)) / DAY);
  return Math.pow(0.5, ageDays / 30);
}

function tokens(text) {
  return String(text || "").toLowerCase().split(/[^a-z0-9\u0980-\u09ff]+/).filter((word) => word.length > 2);
}

// The user's interest profile: weights per category, per shop, and per search word.
function interestProfile(store, userId, now = Date.now()) {
  const profile = { categories: {}, shops: {}, words: {} };
  const productById = new Map(store.products.map((product) => [product.id, product]));
  for (const signal of store.signals || []) {
    if (signal.userId !== userId) continue;
    const factor = recencyFactor(signal.at, now) * (WEIGHTS[signal.type] || 0);
    if (!factor) continue;
    if (signal.type === "search") {
      for (const word of tokens(signal.query)) profile.words[word] = (profile.words[word] || 0) + factor;
      continue;
    }
    const product = productById.get(signal.productId);
    if (!product) continue;
    profile.categories[product.category] = (profile.categories[product.category] || 0) + factor;
    profile.shops[product.shopId] = (profile.shops[product.shopId] || 0) + factor;
  }
  return profile;
}

// Scores one product for one user. Higher means "show this first".
function scoreFor(profile, product, store, now = Date.now()) {
  let score = (profile.categories[product.category] || 0) * 2 + (profile.shops[product.shopId] || 0);
  const words = tokens(`${product.name} ${product.description} ${product.category}`);
  for (const word of words) score += (profile.words[word] || 0) * 0.5;
  // Quality nudge: well-reviewed products rank a little higher than unrated ones.
  const reviews = store.reviews.filter((review) => review.productId === product.id);
  if (reviews.length) score += (reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length - 3) * 0.5;
  return score;
}

// Products for one signed-in customer, best match first. Products with no signal still appear, ranked by quality.
function recommendedFor(store, userId, limit = 6, now = Date.now()) {
  const profile = interestProfile(store, userId, now);
  return store.products
    .map((product) => ({ product, score: scoreFor(profile, product, store, now) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.product.id);
}

// Units sold per product across all orders (orders are kept by the store).
function unitsSold(store) {
  const sold = new Map();
  for (const order of store.orders) {
    for (const item of order.items) sold.set(item.productId, (sold.get(item.productId) || 0) + item.quantity);
  }
  return sold;
}

// Trending = the most signals (views, carts, purchases) in the last 7 days.
function trendingIds(store, limit = 6, now = Date.now()) {
  const recent = new Map();
  for (const signal of store.signals || []) {
    if (now - Date.parse(signal.at) > 7 * DAY) continue;
    const weight = WEIGHTS[signal.type] || 0;
    if (weight > 0 && signal.productId) recent.set(signal.productId, (recent.get(signal.productId) || 0) + weight);
  }
  return [...recent.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
}

// Best sellers = most units sold across all orders.
function bestSellerIds(store, limit = 6) {
  return [...unitsSold(store).entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
}

// Suggestions for a seller on which products to discount. A product is a candidate when
// its shop gets attention (views/carts) but the product itself sells little, and it has no discount yet.
function discountSuggestions(store, shopId, limit = 4, now = Date.now()) {
  const sold = unitsSold(store);
  const attention = new Map();
  for (const signal of store.signals || []) {
    if (!signal.productId || now - Date.parse(signal.at) > 30 * DAY) continue;
    if (signal.type === "view" || signal.type === "cart") attention.set(signal.productId, (attention.get(signal.productId) || 0) + 1);
  }
  const discounted = new Set(store.discounts.filter((item) => item.shopId === shopId).flatMap((item) => (item.productId ? [item.productId] : [])));
  return store.products
    .filter((product) => product.shopId === shopId && !discounted.has(product.id))
    .map((product) => ({ product, views: attention.get(product.id) || 0, sold: sold.get(product.id) || 0 }))
    .filter((row) => row.views >= 1 && row.sold <= Math.max(1, row.views / 4))
    .sort((a, b) => (b.views - b.sold) - (a.views - a.sold))
    .slice(0, limit)
    .map((row) => ({
      productId: row.product.id,
      name: row.product.name,
      views: row.views,
      sold: row.sold,
      suggestedPercent: row.sold === 0 ? 15 : 10,
      reason: row.sold === 0
        ? `${row.views} people looked at it and nobody bought it yet.`
        : `${row.views} views but only ${row.sold} sold. A small discount may move it.`
    }));
}

module.exports = { WEIGHTS, recommendedFor, trendingIds, bestSellerIds, discountSuggestions, interestProfile };
