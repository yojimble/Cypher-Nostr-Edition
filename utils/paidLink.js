// The "once paid" link in an order message from the built-in cart. The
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

const FIELDS = ["name", "email", "address", "apartment", "city", "postalcode", "region", "country", "localidentity", "npub", "phone"];

export const paidUrl = (siteUrl, order) => {
  if (!siteUrl) return "";
  const data = [
    order.orderId,
    FIELDS.map((f) => cut(order.customer[f], 100)),
    order.items.map((i) => [
      Number(i.amount || i.quantity || 1),
      cut(i.title || i.name || "Item", 40),
      cut(i.variation, 20),
      i.d || "",
    ]),
    Number(order.subtotal || 0),
    Number(order.shipping || 0),
    order.currency,
    order.mode,
  ];
  return `${siteUrl}/paid#${toBase64Url(JSON.stringify(data))}`;
};

export const readPaidData = (data) => {
  const [orderId, customer, items, subtotal, shipping, currency, mode] = JSON.parse(
    fromBase64Url(data),
  );
  return {
    orderId,
    customer: Object.fromEntries(FIELDS.map((f, i) => [f, customer[i] || ""])),
    items: items.map(([amount, title, variation, d]) => ({ amount, title, variation, d })),
    subtotal,
    shipping,
    currency,
    mode,
  };
};
