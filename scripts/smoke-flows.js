// Customer and admin flows for scripts/smoke-test.js.
const { check, call } = require("./smoke-helpers");

async function customerFlow({ seller, product, sylhetTea }) {
  const email = `buyer${Date.now()}@example.com`;
  const register = await call("POST", "/api/register", { body: { name: "Test Buyer", email, password: "BuyerPass123!" } });
  check("customer can register", register.status === 201 && register.data.user.role === "customer");
  const buyer = register.cookie;
  const sellerAdd = await call("POST", "/api/bag", { cookie: seller.cookie, body: { productId: product.id, quantity: 1 } });
  check("sellers cannot add to bag (403)", sellerAdd.status === 403);
  const added = await call("POST", "/api/bag", { cookie: buyer, body: { productId: sylhetTea.id, quantity: 1 } });
  check("customer adds to bag", added.status === 200 && added.data.items.length === 1, added.data.error);
  const bag = await call("GET", "/api/bag", { cookie: buyer });
  check("bag persists on the account", bag.data.items.length === 1 && bag.data.total > 0);
  const badCheckout = await call("POST", "/api/checkout", { cookie: buyer, body: { shipping: { recipient: "T", phone: "123", address: "x", district: "x", division: "Dhaka", postalCode: "1" } } });
  check("checkout rejects bad phone/postcode", badCheckout.status === 400);
  const checkout = await call("POST", "/api/checkout", { cookie: buyer, body: { shipping: { recipient: "Test Buyer", phone: "01712345678", address: "House 1, Road 2", district: "Dhaka", division: "Dhaka", postalCode: "1205" } } });
  check("checkout creates an order", checkout.status === 201 && checkout.data.orders.length === 1, checkout.data.error);
  const emptied = await call("GET", "/api/bag", { cookie: buyer });
  check("bag is cleared after checkout", emptied.data.items.length === 0);

  const review = await call("POST", `/api/products/${sylhetTea.id}/reviews`, { cookie: buyer, body: { rating: 5, text: "Lovely fragrant tea." } });
  check("buyer who bought can review", review.status === 201, review.data.error);
  const again = await call("POST", `/api/products/${sylhetTea.id}/reviews`, { cookie: buyer, body: { rating: 4, text: "Second try." } });
  check("cannot review the same product twice", again.status === 409);
  // Pick a product this buyer did not purchase (the first catalogue item may be the one they bought).
  const catalogue = await call("GET", "/api/products");
  const unbought = catalogue.data.products.find((item) => item.id !== sylhetTea.id);
  const notBought = await call("POST", `/api/products/${unbought.id}/reviews`, { cookie: buyer, body: { rating: 5, text: "Never bought this." } });
  check("cannot review a product not bought", notBought.status === 403);

  const message = await call("POST", "/api/messages", { cookie: buyer, body: { shopId: "shop-seller-sylhet-garden", text: "Is this tea organic?" } });
  check("customer messages a shop", message.status === 201, message.data.error);
  const sellerInbox = await call("GET", "/api/messages", { cookie: seller.cookie });
  check("seller sees the customer thread", sellerInbox.data.messages.length === 1);
}

async function adminAndSession({ seller }) {
  const admin = await call("POST", "/api/login", { body: { email: "admin@lumina.local", password: "DemoAdmin123!" } });
  check("admin can sign in", admin.status === 200 && admin.data.user.role === "admin");
  const newSeller = await call("POST", "/api/admin/sellers", { cookie: admin.cookie, body: { name: "New Seller", email: `seller${Date.now()}@example.com`, shopName: "New Shop", password: "SellerPass123!" } });
  check("admin creates a seller with a shop", newSeller.status === 201, newSeller.data.error);
  const session = await call("GET", "/api/session", { cookie: seller.cookie });
  check("session reports the seller's shop", session.data.shop?.name === "Sylhet Garden Co.");
}

// Card payments store only the last four digits, and a card payment without them is refused.
async function cardPaymentChecks() {
  const email = `card${Date.now()}@example.com`;
  const register = await call("POST", "/api/register", { body: { name: "Card Buyer", email, password: "CardPass123!" } });
  const buyer = register.cookie;
  await call("POST", "/api/bag", { cookie: buyer, body: { productId: "turmeric-1", quantity: 1 } });
  const shipping = { recipient: "Card Buyer", phone: "01712345678", address: "House 2, Road 3", district: "Dhaka", division: "Dhaka", postalCode: "1205" };
  const missing = await call("POST", "/api/checkout", { cookie: buyer, body: { shipping, paymentMethod: "card" } });
  check("card checkout without last four digits is refused", missing.status === 400);
  const paid = await call("POST", "/api/checkout", { cookie: buyer, body: { shipping, paymentMethod: "card", cardLast4: "4242" } });
  check("card checkout records last four digits only", paid.status === 201 && paid.data.orders[0].payment === "Paid by card · ending 4242", paid.data.error || paid.data.orders?.[0]?.payment);

  // The track page needs a single order; only its buyer may read it.
  const orderId = paid.data.orders[0].id;
  const own = await call("GET", `/api/orders/${encodeURIComponent(orderId)}`, { cookie: buyer });
  check("buyer can open their own order for tracking", own.status === 200 && own.data.order.id === orderId);
  const other = await call("POST", "/api/register", { body: { name: "Other Buyer", email: `other${Date.now()}@example.com`, password: "x1" } });
  const stranger = await call("GET", `/api/orders/${encodeURIComponent(orderId)}`, { cookie: other.cookie });
  check("another customer cannot read that order", stranger.status === 404);
  const anon = await call("GET", `/api/orders/${encodeURIComponent(orderId)}`);
  check("tracking an order needs login", anon.status === 401);
}

// Recommendations: signals are recorded for customers only, the feedback popup keeps one answer per product,
// and the recommendation endpoints respond for everyone.
async function recommendationChecks() {
  const anon = await call("POST", "/api/signals", { body: { type: "view", productId: "turmeric-1" } });
  check("anonymous browsing is not recorded", anon.status === 202 && anon.data.recorded === false);

  const reg = await call("POST", "/api/register", { body: { name: "Rec Buyer", email: `rec${Date.now()}@example.com`, password: "recpass1" } });
  const buyer = reg.cookie;
  const view = await call("POST", "/api/signals", { cookie: buyer, body: { type: "view", productId: "turmeric-1" } });
  check("a customer view is recorded", view.status === 201 && view.data.recorded === true);
  const search = await call("POST", "/api/signals", { cookie: buyer, body: { type: "search", query: "turmeric" } });
  check("a customer search is recorded", search.status === 201);

  const like = await call("POST", "/api/signals", { cookie: buyer, body: { type: "like", productId: "turmeric-1" } });
  const dislike = await call("POST", "/api/signals", { cookie: buyer, body: { type: "dislike", productId: "turmeric-1" } });
  check("feedback accepts like and dislike", like.status === 201 && dislike.status === 201);
  const answered = await call("GET", "/api/signals/feedback/turmeric-1", { cookie: buyer });
  check("popup remembers the answer (one per product)", answered.data.answered === true && answered.data.answer === "dislike");

  const recs = await call("GET", "/api/recommendations", { cookie: buyer });
  check("personal picks, trending and best sellers load", recs.status === 200 && Array.isArray(recs.data.forYou) && Array.isArray(recs.data.trending) && Array.isArray(recs.data.bestSellers));
  check("signed-in customers get personalised picks", recs.data.personalised === true);
  const guest = await call("GET", "/api/recommendations");
  check("guests get trending and best sellers without personal picks", guest.status === 200 && guest.data.personalised === false);

  const seller = await call("POST", "/api/login", { body: { email: "sylhet@lumina.local", password: "DemoPass123!" } });
  const suggest = await call("GET", "/api/seller/suggestions", { cookie: seller.cookie });
  check("seller gets discount suggestions", suggest.status === 200 && Array.isArray(suggest.data.suggestions));
  const denied = await call("GET", "/api/seller/suggestions", { cookie: buyer });
  check("customers cannot read seller suggestions", denied.status === 403);
}

module.exports = { customerFlow, adminAndSession, cardPaymentChecks, recommendationChecks };
