// Order history (customers see their own, sellers see their shop's, admins see all) and reviews.
const crypto = require("node:crypto");
const { sendJson, readJson, cleanText } = require("../http");
const { requireUser } = require("../session");
const { findProduct } = require("../views");

const ORDER_STATUSES = ["Processing", "Packed", "Shipped", "Delivered"];

async function handleOrders({ store, request, response, pathname, method, persist }) {
  if (pathname === "/api/orders" && method === "GET") {
    const user = requireUser(store, request, response);
    if (!user) return true;
    let orders = store.orders;
    if (user.role === "customer") orders = orders.filter((order) => order.userId === user.id);
    if (user.role === "seller") orders = orders.filter((order) => order.shopId === `shop-${user.id}`);
    sendJson(response, 200, { orders });
    return true;
  }

  const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
  // A single order, for the track-order page. Only its buyer, its shop's seller, or an admin may read it.
  if (orderMatch && method === "GET") {
    const user = requireUser(store, request, response);
    if (!user) return true;
    const order = store.orders.find((item) => item.id === decodeURIComponent(orderMatch[1]));
    const allowed = order && (user.role === "admin" ||
      (user.role === "customer" && order.userId === user.id) ||
      (user.role === "seller" && order.shopId === `shop-${user.id}`));
    if (!allowed) {
      sendJson(response, 404, { error: "Order not found." });
      return true;
    }
    sendJson(response, 200, { order });
    return true;
  }
  if (orderMatch && method === "PATCH") {
    const user = requireUser(store, request, response, ["seller", "admin"]);
    if (!user) return true;
    const order = store.orders.find((item) => item.id === decodeURIComponent(orderMatch[1]));
    if (!order || (user.role === "seller" && order.shopId !== `shop-${user.id}`)) {
      sendJson(response, 404, { error: "Order not found." });
      return true;
    }
    const body = await readJson(request);
    if (!ORDER_STATUSES.includes(body.status)) {
      sendJson(response, 400, { error: "Choose a valid order status." });
      return true;
    }
    order.status = body.status;
    persist();
    sendJson(response, 200, { order });
    return true;
  }

  return handleReview({ store, request, response, pathname, method, persist });
}

// Only a customer who bought the product can review it, and only once.
async function handleReview({ store, request, response, pathname, method, persist }) {
  const match = pathname.match(/^\/api\/products\/([^/]+)\/reviews$/);
  if (!(match && method === "POST")) return false;
  const user = requireUser(store, request, response, ["customer"]);
  if (!user) return true;
  const productId = decodeURIComponent(match[1]);
  if (!findProduct(store, productId)) {
    sendJson(response, 404, { error: "Product not found." });
    return true;
  }
  const purchased = store.orders.some((order) => order.userId === user.id && order.items.some((item) => item.productId === productId));
  if (!purchased) {
    sendJson(response, 403, { error: "Only customers who bought this product can review it." });
    return true;
  }
  if (store.reviews.some((review) => review.productId === productId && review.userId === user.id)) {
    sendJson(response, 409, { error: "You have already reviewed this product." });
    return true;
  }
  const body = await readJson(request);
  const rating = Number(body.rating);
  const text = cleanText(body.text, 1000);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || text.length < 3) {
    sendJson(response, 400, { error: "Give a 1 to 5 star rating and a short review." });
    return true;
  }
  const review = { id: crypto.randomUUID(), productId, userId: user.id, authorName: user.name, rating, text, verified: true, createdAt: new Date().toISOString() };
  store.reviews.push(review);
  persist();
  sendJson(response, 201, { review });
  return true;
}

module.exports = { handleOrders, ORDER_STATUSES };
