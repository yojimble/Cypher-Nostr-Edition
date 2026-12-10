// The "send to Royal Mail" link in a Lightning or Bitcoin order message. The
// order travels in the part after "#", which browsers don't send to the host.

const cut = (value, max) => String(value ?? "").slice(0, max);

const toBase64Url = (text) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromBase64Url = (data) =>
  new TextDecoder().decode(
    Uint8Array.from(atob(data.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
      c.charCodeAt(0),
    ),
  );

const FIELDS = ["name", "email", "address", "apartment", "city", "postalcode", "region", "country"];

export const royalMailUrl = (siteUrl, order) => {
  if (!siteUrl) return "";
  const data = [
    order.orderId,
    FIELDS.map((f) => cut(order.customer[f], 100)),
    order.items.map((i) => [
      Number(i.amount || i.quantity || 1),
      cut(i.title || i.name || "Item", 40),
      cut(i.variation, 20),
    ]),
    Number(order.subtotal || 0),
    Number(order.shipping || 0),
    order.currency,
  ];
  return `${siteUrl}/royalmail#${toBase64Url(JSON.stringify(data))}`;
};

export const readRoyalMailData = (data) => {
  const [orderId, customer, items, subtotal, shipping, currency] = JSON.parse(
    fromBase64Url(data),
  );
  return {
    orderId,
    customer: Object.fromEntries(FIELDS.map((f, i) => [f, customer[i] || ""])),
    items: items.map(([amount, title, variation]) => ({ amount, title, variation })),
    subtotal,
    shipping,
    currency,
  };
};
