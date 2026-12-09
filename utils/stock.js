// The "update stock" link sent with an order, and the listing it leads to
// republishing. Nothing here holds or needs a key.

const tag = (event, name) => event.tags.find((t) => t[0] === name);

// items are named by their "d" tag, which stays the same when a listing is edited
export const stockUrl = (siteUrl, orderId, items) => {
  const params = new URLSearchParams({ order: orderId || "" });
  for (const item of items || []) {
    const quantity = Number(item.amount || 1);
    if (item.d) params.append("item", `${quantity}:${item.d}`);
  }
  return siteUrl && params.has("item") ? `${siteUrl}/stock?${params}` : "";
};

// reads ?item=2:some-d-tag, adding up lines for the same listing
export const parseStockItems = (value) => {
  const quantities = new Map();
  for (const entry of [value].flat()) {
    const match = /^(\d{1,3}):(.+)$/.exec(String(entry || ""));
    if (!match || !Number(match[1])) continue;
    quantities.set(
      match[2],
      (quantities.get(match[2]) || 0) + Number(match[1]),
    );
  }
  return [...quantities].map(([d, quantity]) => ({ d, quantity }));
};

// null when the listing has no stock count to lower
export const stockOf = (listing) => {
  const value = tag(listing, "stock")?.[1];
  return value === undefined || value === "" || Number.isNaN(Number(value))
    ? null
    : Number(value);
};

// The unsigned replacement for a listing: identical except for the stock count
export const withStock = (listing, stock, now = Date.now()) => ({
  kind: listing.kind,
  content: listing.content,
  // must be newer than the listing it replaces
  created_at: Math.max(Math.floor(now / 1000), listing.created_at + 1),
  tags: listing.tags.map((t) =>
    t[0] === "stock" ? ["stock", String(stock), ...t.slice(2)] : t,
  ),
});
