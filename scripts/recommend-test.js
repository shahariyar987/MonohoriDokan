// Unit checks for lib/recommend.js using a small hand-made store. Usage: node scripts/recommend-test.js
const assert = require("node:assert/strict");
const { recommendedFor, trendingIds, bestSellerIds, discountSuggestions } = require("../lib/recommend");

const now = Date.parse("2026-12-20T12:00:00Z");
const days = (n) => new Date(now - n * 24 * 60 * 60 * 1000).toISOString();

function makeStore() {
  return {
    products: [
      { id: "tea", shopId: "s1", category: "Pantry", name: "Green tea", description: "fragrant leaf" },
      { id: "honey", shopId: "s1", category: "Pantry", name: "Honey", description: "wildflower" },
      { id: "bag", shopId: "s2", category: "Textiles", name: "Jute bag", description: "tote" },
      { id: "cup", shopId: "s2", category: "Tableware", name: "Tea cup", description: "ceramic" }
    ],
    shops: [{ id: "s1" }, { id: "s2" }],
    reviews: [],
    discounts: [],
    orders: [],
    signals: []
  };
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test("a customer who likes Pantry is shown Pantry first", () => {
  const store = makeStore();
  store.signals.push({ userId: "u1", type: "like", productId: "tea", at: days(1) });
  const ranked = recommendedFor(store, "u1", 4, now);
  assert.equal(ranked[0] === "tea" || ranked[0] === "honey", true);
  assert.equal(ranked.indexOf("bag") > ranked.indexOf("honey"), true);
});

test("a dislike pushes that category down for that user only", () => {
  const store = makeStore();
  store.signals.push({ userId: "u1", type: "dislike", productId: "tea", at: days(1) });
  store.signals.push({ userId: "u2", type: "like", productId: "bag", at: days(1) });
  assert.equal(recommendedFor(store, "u1", 4, now).indexOf("tea") > recommendedFor(store, "u1", 4, now).indexOf("bag"), true);
  assert.equal(recommendedFor(store, "u2", 4, now)[0], "bag");
});

test("a search for a word lifts matching products", () => {
  const store = makeStore();
  store.signals.push({ userId: "u1", type: "search", query: "jute", at: days(0) });
  assert.equal(recommendedFor(store, "u1", 4, now)[0], "bag");
});

test("older activity counts for less than recent activity", () => {
  const store = makeStore();
  store.signals.push({ userId: "u1", type: "like", productId: "tea", at: days(120) });
  store.signals.push({ userId: "u1", type: "like", productId: "bag", at: days(0) });
  assert.equal(recommendedFor(store, "u1", 4, now)[0], "bag");
});

test("trending counts recent views and carts only", () => {
  const store = makeStore();
  store.signals.push({ userId: "a", type: "view", productId: "cup", at: days(1) });
  store.signals.push({ userId: "b", type: "cart", productId: "cup", at: days(1) });
  store.signals.push({ userId: "c", type: "view", productId: "tea", at: days(30) }); // too old
  assert.equal(trendingIds(store, 4, now)[0], "cup");
  assert.equal(trendingIds(store, 4, now).includes("tea"), false);
});

test("best sellers rank by units sold", () => {
  const store = makeStore();
  store.orders.push({ items: [{ productId: "honey", quantity: 5 }, { productId: "bag", quantity: 2 }] });
  store.orders.push({ items: [{ productId: "honey", quantity: 1 }] });
  assert.deepEqual(bestSellerIds(store, 2), ["honey", "bag"]);
});

test("discount ideas: viewed but unsold products, skipping ones already discounted", () => {
  const store = makeStore();
  for (let i = 0; i < 5; i += 1) store.signals.push({ userId: `v${i}`, type: "view", productId: "cup", at: days(2) });
  store.signals.push({ userId: "v9", type: "view", productId: "honey", at: days(2) });
  store.orders.push({ items: [{ productId: "honey", quantity: 9 }] });
  store.discounts.push({ shopId: "s2", scope: "product", productId: "cup", percent: 10 });
  const suggestions = discountSuggestions(store, "s2", 4, now);
  assert.equal(suggestions.some((item) => item.productId === "cup"), false, "already-discounted product must not be suggested");
  const shop1 = discountSuggestions(store, "s1", 4, now);
  assert.equal(shop1.map((item) => item.productId).includes("honey"), false, "well-selling product is not suggested");
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}: ${error.message}`);
  }
}
console.log(`\n${tests.length - failed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
