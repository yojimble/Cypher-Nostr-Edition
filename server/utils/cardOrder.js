// The rules for a card order, kept free of network and framework code.
import { createHmac, timingSafeEqual } from "node:crypto";
import {
  countryName,
  shippingCost,
  shippingEnabled,
} from "../../utils/shipping.js";

export class OrderError extends Error {}

const ZERO_DECIMAL = ["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"];
const toMinor = (amount, currency) =>
  Math.round(amount * (ZERO_DECIMAL.includes(currency) ? 1 : 100));

const tag = (event, name) => event.tags.find((t) => t[0] === name);
const text = (value, max = 200) =>
  String(value ?? "")
    .trim()
    .slice(0, max);

// listings are replaceable: only the newest version of each "d" tag counts
export const currentListings = (events) => {
  const newest = new Map();
  for (const event of events) {
    const key = tag(event, "d")?.[1] ?? event.id;
    if (!newest.has(key) || event.created_at > newest.get(key).created_at) {
      newest.set(key, event);
    }
  }
  return [...newest.values()];
};

// Turn what the browser asked for into an order priced from the listings.
// Nothing about money is taken from the request.
export const priceOrder = (request, listings, config) => {
  const currency = config.fiat.denomination.toUpperCase();
  const byId = new Map(currentListings(listings).map((e) => [e.id, e]));
  const wanted = Array.isArray(request.items) ? request.items : [];
  if (!wanted.length || wanted.length > 30) {
    throw new OrderError("Your cart is empty or too large.");
  }

  const quantities = new Map();
  const items = wanted.map((item) => {
    const listing = byId.get(item.id);
    const amount = Number(item.amount);
    if (
      !listing ||
      tag(listing, "visibility")?.[1] === "hidden" ||
      tag(listing, "status")?.[1] === "sold"
    ) {
      throw new OrderError(
        "An item has changed or sold. Please remove it and add it again.",
      );
    }
    const title = text(tag(listing, "title")?.[1] || "Item", 80);
    const [, price, priceCurrency] = tag(listing, "price") || [];
    if (!(Number(price) > 0) || priceCurrency?.toUpperCase() !== currency) {
      throw new OrderError(`"${title}" can't be bought by card.`);
    }
    const total = (quantities.get(item.id) || 0) + amount;
    quantities.set(item.id, total);
    const stock = tag(listing, "stock")?.[1];
    if (
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > 100 ||
      (stock && total > Number(stock))
    ) {
      throw new OrderError(`Not enough stock of "${title}".`);
    }
    return {
      d: tag(listing, "d")?.[1],
      title,
      variation: text(item.variation, 60),
      amount,
      price: Number(price),
    };
  });

  const mode = request.mode === "local" ? "local" : "shipping";
  if (mode === "local" && config.checkout === "ship") {
    throw new OrderError("Local pickup isn't available.");
  }

  const sent = request.customer || {};
  const customer = Object.fromEntries(
    ["name", "email", "address", "apartment", "city", "postalcode", "region", "country", "localidentity"].map(
      (field) => [field, text(sent[field])],
    ),
  );
  const required =
    mode === "local"
      ? ["localidentity"]
      : ["name", "email", "address", "city", "postalcode", "country"];
  if (required.some((field) => !customer[field])) {
    throw new OrderError("Some delivery details are missing.");
  }

  const subtotal = items.reduce((sum, i) => sum + i.amount * i.price, 0);
  let shipping = 0;
  if (mode === "shipping" && shippingEnabled(config)) {
    shipping = shippingCost(config, customer.country, subtotal);
    if (shipping === null) throw new OrderError("We don't ship there.");
    customer.country = countryName(customer.country);
  }

  return {
    orderId: text(request.orderId, 20),
    mode,
    customer,
    items,
    subtotal,
    shipping,
    currency,
  };
};

// Stripe limits each metadata value to 500 characters
const CHUNK = 450;
const packOrder = (order) => {
  const json = JSON.stringify(order);
  const parts = {};
  for (let i = 0; i * CHUNK < json.length; i++) {
    parts[`order${i}`] = json.slice(i * CHUNK, (i + 1) * CHUNK);
  }
  if (Object.keys(parts).length > 45) {
    throw new OrderError("Your cart is too large to pay by card.");
  }
  return parts;
};

export const unpackOrder = (metadata) => {
  let json = "";
  for (let i = 0; metadata[`order${i}`]; i++) json += metadata[`order${i}`];
  return JSON.parse(json);
};

// the form body for POST /v1/checkout/sessions
export const sessionParams = (order, config, returnUrl) => {
  const currency = order.currency.toLowerCase();
  const params = new URLSearchParams({
    mode: "payment",
    ui_mode: "hosted_page",
    billing_address_collection: "auto",
    "phone_number_collection[enabled]": "false",
    "automatic_tax[enabled]": "false",
    allow_promotion_codes: "false",
    submit_type: "auto",
    integration_identifier: "hosted_web_0002",
    origin_context: "web",
    // Stripe fills in the session id
    success_url: `${returnUrl}?card=success&session={CHECKOUT_SESSION_ID}`,
    cancel_url: `${returnUrl}?card=cancelled`,
    client_reference_id: order.orderId,
    "payment_intent_data[description]": `${config.name} order ${order.orderId}`,
    "metadata[shop]": config.nostradmin,
  });
  if (order.customer.email.includes("@")) {
    params.set("customer_email", order.customer.email);
  }
  order.items.forEach((item, i) => {
    const key = `line_items[${i}]`;
    params.set(`${key}[quantity]`, item.amount);
    params.set(`${key}[price_data][currency]`, currency);
    params.set(`${key}[price_data][unit_amount]`, toMinor(item.price, order.currency));
    params.set(
      `${key}[price_data][product_data][name]`,
      item.variation ? `${item.title} (${item.variation})` : item.title,
    );
  });
  if (order.shipping > 0) {
    const key = "shipping_options[0][shipping_rate_data]";
    params.set(`${key}[type]`, "fixed_amount");
    params.set(`${key}[display_name]`, "Shipping");
    params.set(`${key}[fixed_amount][currency]`, currency);
    params.set(`${key}[fixed_amount][amount]`, toMinor(order.shipping, order.currency));
  }
  for (const [name, value] of Object.entries(packOrder(order))) {
    params.set(`metadata[${name}]`, value);
  }
  return params;
};

// https://docs.stripe.com/webhooks#verify-manually
export const validSignature = (body, header, secret, now = Date.now()) => {
  const parts = String(header || "")
    .split(",")
    .map((part) => part.split("="));
  const time = parts.find(([k]) => k === "t")?.[1];
  if (!time || Math.abs(now / 1000 - Number(time)) > 300) return false;
  const expected = Buffer.from(
    createHmac("sha256", secret).update(`${time}.${body}`).digest("hex"),
  );
  return parts.some(([k, v]) => {
    const given = Buffer.from(v || "");
    return (
      k === "v1" &&
      given.length === expected.length &&
      timingSafeEqual(given, expected)
    );
  });
};
