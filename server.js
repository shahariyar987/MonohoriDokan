const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");
const PORT = Number(process.env.PORT || 3000);
const sessions = new Map();
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

const starterProducts = [
  { id: "p-01", name: "Sylhet Garden Tea", category: "Pantry", price: 680, rating: 4.9, stock: 8.5, unit: "kg", description: "Bright, full-bodied loose-leaf tea from Sylhet.", color: "#d9e3d1", symbol: "☕" },
  { id: "p-02", name: "Rangpur Turmeric", category: "Pantry", price: 420, rating: 4.8, stock: 12.5, unit: "kg", description: "Golden, aromatic turmeric, ground in small batches.", color: "#ead2a0", symbol: "✳" },
  { id: "p-03", name: "Sundarbans Honey", category: "Pantry", price: 950, rating: 4.9, stock: 6.25, unit: "kg", description: "Wildflower honey with a warm, floral finish.", color: "#e9dbc0", symbol: "✿" },
  { id: "p-04", name: "Rajshahi Mango Pickle", category: "Pantry", price: 350, rating: 4.7, stock: 18, unit: "piece", description: "A tangy, spiced jar inspired by summer in Rajshahi.", color: "#e8d0b8", symbol: "◉" },
  { id: "p-05", name: "Handwoven Jute Tote", category: "Textiles", price: 850, rating: 4.8, stock: 14, unit: "piece", description: "A sturdy everyday carry, woven by local makers.", color: "#d9e0ca", symbol: "◒" },
  { id: "p-06", name: "Terracotta Tea Cup", category: "Tableware", price: 480, rating: 4.8, stock: 22, unit: "piece", description: "A hand-finished clay cup for your tea break.", color: "#e5c4ad", symbol: "◌" }
];
const shippingServices = {
  pathao: "Pathao Courier",
  redx: "RedX",
  steadfast: "Steadfast Courier"
};
const bangladeshDivisions = ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"];

function hashPassword(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey.toString("hex"));
    });
  });
}

async function passwordRecord(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, hash: await hashPassword(password, salt) };
}

async function initializeStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const adminEmail = (process.env.ADMIN_EMAIL || "admin@lumina.local").toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || "DemoAdmin123!";
    const adminCredentials = await passwordRecord(adminPassword);
    const initialData = {
      users: [{ id: "u-admin", name: "Store Admin", email: adminEmail, role: "admin", ...adminCredentials }],
      products: starterProducts,
      orders: [],
      messages: []
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initialData, null, 2), { flag: "wx" });
  }
  const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  data.products = data.products.map((product) => ({ ...product, unit: product.unit || "piece" }));
  return data;
}

let store;

function persist() {
  const temporary = `${DATA_FILE}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(store, null, 2));
  fs.renameSync(temporary, DATA_FILE);
}

function sendJson(response, status, payload, headers = {}) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
  response.end(JSON.stringify(payload));
}

function getSession(request) {
  const cookie = request.headers.cookie || "";
  const token = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("lumina_session="))?.slice("lumina_session=".length);
  const userId = token && sessions.get(token);
  return userId ? store.users.find((user) => user.id === userId) : null;
}

function publicUser(user) {
  return user ? { id: user.id, name: user.name, email: user.email, role: user.role } : null;
}

function requireUser(request, response, role) {
  const user = getSession(request);
  if (!user) {
    sendJson(response, 401, { error: "Please sign in to continue." });
    return null;
  }
  if (role && user.role !== role) {
    sendJson(response, 403, { error: "This action is reserved for store admins." });
    return null;
  }
  return user;
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 100_000) throw Object.assign(new Error("Request is too large."), { status: 413 });
  }
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    throw Object.assign(new Error("Request body must be valid JSON."), { status: 400 });
  }
}

function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function validQuantity(value, unit) {
  if (!Number.isFinite(value) || value <= 0 || value > 99) return false;
  return unit === "kg"
    ? Math.abs(value * 4 - Math.round(value * 4)) < 1e-8
    : Number.isInteger(value);
}

function validStock(value, unit) {
  if (!Number.isFinite(value) || value < 0) return false;
  return unit === "kg"
    ? Math.abs(value * 4 - Math.round(value * 4)) < 1e-8
    : Number.isInteger(value);
}

function roundQuantity(value) {
  return Number(value.toFixed(2));
}

function safeOrder(order) {
  return {
    id: order.id,
    items: order.items,
    total: order.total,
    shipping: order.shipping,
    status: order.status,
    payment: order.payment,
    createdAt: order.createdAt,
    buyerName: order.buyerName
  };
}

async function handleApi(request, response, url) {
  const method = request.method;
  const pathname = url.pathname;
  if (method === "GET" && pathname === "/api/bootstrap") {
    sendJson(response, 200, { products: store.products, user: publicUser(getSession(request)) });
    return;
  }
  if (method === "POST" && pathname === "/api/register") {
    const body = await readJson(request);
    const name = cleanText(body.name, 70);
    const email = cleanText(body.email, 160).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10) {
      sendJson(response, 400, { error: "Enter your name, a valid email, and a password of at least 10 characters." });
      return;
    }
    if (store.users.some((user) => user.email === email)) {
      sendJson(response, 409, { error: "An account with that email already exists." });
      return;
    }
    const credentials = await passwordRecord(password);
    const user = { id: crypto.randomUUID(), name, email, role: "customer", ...credentials };
    store.users.push(user);
    persist();
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, user.id);
    sendJson(response, 201, { user: publicUser(user) }, { "Set-Cookie": `lumina_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800` });
    return;
  }
  if (method === "POST" && pathname === "/api/login") {
    const body = await readJson(request);
    const email = cleanText(body.email, 160).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const user = store.users.find((entry) => entry.email === email);
    const candidate = user ? await hashPassword(password, user.salt) : "";
    const valid = user && candidate.length === user.hash.length && crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(user.hash));
    if (!valid) {
      sendJson(response, 401, { error: "Email or password is incorrect." });
      return;
    }
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, user.id);
    sendJson(response, 200, { user: publicUser(user) }, { "Set-Cookie": `lumina_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800` });
    return;
  }
  if (method === "POST" && pathname === "/api/logout") {
    const cookie = request.headers.cookie || "";
    const token = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("lumina_session="))?.slice("lumina_session=".length);
    if (token) sessions.delete(token);
    sendJson(response, 200, { ok: true }, { "Set-Cookie": "lumina_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0" });
    return;
  }
  if (method === "POST" && pathname === "/api/products") {
    if (!requireUser(request, response, "admin")) return;
    const body = await readJson(request);
    const name = cleanText(body.name, 100);
    const category = cleanText(body.category, 40);
    const price = Number(body.price);
    const stock = Number(body.stock);
    const unit = body.unit;
    const description = cleanText(body.description, 240);
    if (name.length < 2 || !category || !description || !Number.isFinite(price) || price <= 0 || !["kg", "piece"].includes(unit) || !validStock(stock, unit)) {
      sendJson(response, 400, { error: "Enter a product name, category, description, positive BDT price, valid unit, and stock in that unit." });
      return;
    }
    const product = { id: crypto.randomUUID(), name, category, price, rating: 5, stock, unit, description, color: "#d9e3d1", symbol: "✳" };
    store.products.unshift(product);
    persist();
    sendJson(response, 201, { product });
    return;
  }
  const productMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
  if (productMatch && method === "PATCH") {
    if (!requireUser(request, response, "admin")) return;
    const product = store.products.find((item) => item.id === decodeURIComponent(productMatch[1]));
    if (!product) {
      sendJson(response, 404, { error: "Product not found." });
      return;
    }
    const body = await readJson(request);
    let updatedStock;
    if (Object.hasOwn(body, "stock")) {
      updatedStock = Number(body.stock);
      if (!validStock(updatedStock, product.unit)) {
        sendJson(response, 400, { error: `Stock must use ${product.unit === "kg" ? "0.25 kg" : "whole-piece"} increments.` });
        return;
      }
    }
    let updatedDetails;
    if (Object.hasOwn(body, "name") || Object.hasOwn(body, "category") || Object.hasOwn(body, "price") || Object.hasOwn(body, "description")) {
      const name = cleanText(body.name, 100);
      const category = cleanText(body.category, 40);
      const price = Number(body.price);
      const description = cleanText(body.description, 240);
      if (name.length < 2 || !category || !description || !Number.isFinite(price) || price <= 0) {
        sendJson(response, 400, { error: "Enter a product name, category, description, and positive price." });
        return;
      }
      updatedDetails = { name, category, price, description };
    }
    if (updatedStock !== undefined) product.stock = updatedStock;
    if (updatedDetails) Object.assign(product, updatedDetails);
    persist();
    sendJson(response, 200, { product });
    return;
  }
  if (productMatch && method === "DELETE") {
    if (!requireUser(request, response, "admin")) return;
    const index = store.products.findIndex((item) => item.id === decodeURIComponent(productMatch[1]));
    if (index < 0) {
      sendJson(response, 404, { error: "Product not found." });
      return;
    }
    store.products.splice(index, 1);
    persist();
    sendJson(response, 200, { ok: true });
    return;
  }
  if (method === "POST" && pathname === "/api/orders") {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    const shipping = {
      recipient: cleanText(body.shipping?.recipient, 80),
      phone: cleanText(body.shipping?.phone, 24),
      address: cleanText(body.shipping?.address, 160),
      district: cleanText(body.shipping?.district, 80),
      division: cleanText(body.shipping?.division, 30),
      postalCode: cleanText(body.shipping?.postalCode, 4),
      courierService: cleanText(body.shipping?.courierService, 30)
    };
    const normalizedPhone = shipping.phone.replace(/[\s()-]/g, "");
    if (Object.values(shipping).some((value) => !value) ||
      !/^(?:\+?8801|01)[3-9]\d{8}$/.test(normalizedPhone) ||
      !/^\d{4}$/.test(shipping.postalCode) ||
      !bangladeshDivisions.includes(shipping.division) ||
      !Object.hasOwn(shippingServices, shipping.courierService)) {
      sendJson(response, 400, { error: "Complete every shipping field before placing your order." });
      return;
    }
    shipping.courierName = shippingServices[shipping.courierService];
    shipping.feeNote = "Demo selection only; provider rates and delivery are not connected.";
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
      sendJson(response, 400, { error: "Your cart is empty or contains too many different products." });
      return;
    }
    const orderItems = [];
    const requestedQuantities = new Map();
    for (const requested of body.items) {
      const product = store.products.find((item) => item.id === requested.id);
      const quantity = Number(requested.quantity);
      const aggregateQuantity = (requestedQuantities.get(requested.id) || 0) + quantity;
      requestedQuantities.set(requested.id, aggregateQuantity);
      if (!product || !validQuantity(quantity, product.unit) || !validStock(aggregateQuantity, product.unit) || product.stock < aggregateQuantity) {
        sendJson(response, 409, { error: `${product ? `${product.name} has only ${product.stock} ${product.unit} in stock.` : "A product in your cart is no longer available."}` });
        return;
      }
      orderItems.push({ id: product.id, name: product.name, quantity, unit: product.unit, unitPrice: product.price });
    }
    orderItems.forEach((item) => {
      const product = store.products.find((entry) => entry.id === item.id);
      product.stock = roundQuantity(product.stock - item.quantity);
    });
    const order = {
      id: `LM-${Date.now().toString(36).toUpperCase()}`,
      userId: user.id,
      buyerName: user.name,
      items: orderItems,
      total: Number(orderItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2)),
      shipping,
      status: "Processing",
      payment: "Demo checkout — no payment was collected",
      createdAt: new Date().toISOString()
    };
    store.orders.unshift(order);
    persist();
    sendJson(response, 201, { order: safeOrder(order) });
    return;
  }
  const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
  if (orderMatch && method === "PATCH") {
    if (!requireUser(request, response, "admin")) return;
    const order = store.orders.find((item) => item.id === decodeURIComponent(orderMatch[1]));
    if (!order) {
      sendJson(response, 404, { error: "Order not found." });
      return;
    }
    const body = await readJson(request);
    const allowedStatuses = ["Processing", "Packed", "Shipped", "Delivered"];
    if (!allowedStatuses.includes(body.status)) {
      sendJson(response, 400, { error: "Choose a valid order status." });
      return;
    }
    order.status = body.status;
    persist();
    sendJson(response, 200, { order: safeOrder(order) });
    return;
  }
  if (method === "GET" && pathname === "/api/orders") {
    const user = requireUser(request, response);
    if (!user) return;
    const orders = store.orders.filter((order) => user.role === "admin" || order.userId === user.id).map(safeOrder);
    sendJson(response, 200, { orders });
    return;
  }
  if (method === "GET" && pathname === "/api/messages") {
    const user = requireUser(request, response);
    if (!user) return;
    const conversationUserId = url.searchParams.get("userId");
    const messages = store.messages.filter((message) => user.role === "admin" ? (!conversationUserId || message.userId === conversationUserId) : message.userId === user.id);
    sendJson(response, 200, { messages });
    return;
  }
  if (method === "POST" && pathname === "/api/messages") {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    const text = cleanText(body.text, 1000);
    if (!text) {
      sendJson(response, 400, { error: "Write a message before sending." });
      return;
    }
    const conversationUserId = user.role === "admin" ? cleanText(body.userId, 80) : user.id;
    if (!conversationUserId || !store.users.some((entry) => entry.id === conversationUserId && entry.role === "customer")) {
      sendJson(response, 400, { error: "Choose a customer conversation before replying." });
      return;
    }
    const message = {
      id: crypto.randomUUID(),
      userId: conversationUserId,
      sender: user.role === "admin" ? "seller" : "buyer",
      senderName: user.name,
      text,
      createdAt: new Date().toISOString()
    };
    store.messages.push(message);
    persist();
    sendJson(response, 201, { message });
    return;
  }
  sendJson(response, 404, { error: "API route not found." });
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }
    const requestedPath = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
    const filePath = path.resolve(PUBLIC, requestedPath);
    if (!filePath.startsWith(`${PUBLIC}${path.sep}`)) {
      response.writeHead(403);
      response.end("Forbidden");
      return;
    }
    fs.readFile(filePath, (error, contents) => {
      if (error) {
        response.writeHead(404);
        response.end("Not found");
        return;
      }
      response.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream" });
      response.end(contents);
    });
  } catch (error) {
    sendJson(response, error.status || 500, { error: error.status ? error.message : "The server could not complete that request." });
    if (!error.status) console.error(error);
  }
});

initializeStore().then((initializedStore) => {
  store = initializedStore;
  server.listen(PORT, "127.0.0.1", () => console.log(`Lumina Market is ready at http://127.0.0.1:${PORT}`));
}).catch((error) => {
  console.error("Could not initialize the local store.", error);
  process.exitCode = 1;
});
