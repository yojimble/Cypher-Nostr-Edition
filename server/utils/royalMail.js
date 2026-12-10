// Adds a paid order to Royal Mail Click & Drop, so the address isn't typed again.
import { countryName, countryOptions } from "../../utils/shipping.js";

const URL_ORDERS = "https://api.parcel.royalmail.com/api/v1/orders";
const EVERYWHERE = { shipping: { zones: [{ countries: ["*"] }] } };

// the checkout hands us a country name or code; Royal Mail wants the code
const countryCode = (value) => {
  const given = String(value || "").trim();
  if (/^(uk|great britain|england|scotland|wales|northern ireland)$/i.test(given)) {
    return "GB";
  }
  return countryOptions(EVERYWHERE).find(
    ({ code }) =>
      code === given.toUpperCase() ||
      countryName(code).toLowerCase() === given.toLowerCase(),
  )?.code;
};

export const royalMailOrder = (order, now = new Date()) => {
  const { customer } = order;
  const code = countryCode(customer.country);
  if (!code) throw new Error(`unknown country "${customer.country}"`);
  const items = order.items
    .map((i) => `${i.amount} x ${i.title}${i.variation ? ` (${i.variation})` : ""}`)
    .join(", ");
  return {
    orderReference: String(order.orderId).slice(0, 40),
    orderDate: now.toISOString(),
    recipient: {
      address: {
        fullName: customer.name.slice(0, 210),
        addressLine1: customer.address.slice(0, 100),
        addressLine2: customer.apartment.slice(0, 100),
        city: customer.city.slice(0, 100),
        county: customer.region.slice(0, 100),
        postcode: customer.postalcode.slice(0, 20),
        countryCode: code,
      },
      emailAddress: customer.email.includes("@") ? customer.email : undefined,
    },
    specialInstructions: items.slice(0, 500),
    subtotal: Number(order.subtotal.toFixed(2)),
    shippingCostCharged: Number(order.shipping.toFixed(2)),
    total: Number((order.subtotal + order.shipping).toFixed(2)),
    currencyCode: order.currency,
  };
};

export const sendToRoyalMail = async (order, key) => {
  const sent = royalMailOrder(order);
  // some Click & Drop accounts don't copy the posting address to billing
  sent.billing = { address: sent.recipient.address };
  const response = await fetch(URL_ORDERS, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ items: [sent] }),
    signal: AbortSignal.timeout(8000),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json.successCount) {
    const error = json.failedOrders?.[0]?.errors?.[0];
    const reason = error?.errorMessage || json.message || response.status;
    // which boxes it objected to, and which address parts had something in them
    const fields = (error?.fields || []).map((f) => f.fieldName).join(", ");
    const filled = Object.entries(sent.recipient.address)
      .filter(([, value]) => value)
      .map(([name]) => name)
      .join(", ");
    throw new Error(
      `Royal Mail: ${reason}${fields ? ` [field: ${fields}]` : ""} [sent with: ${filled}]`,
    );
  }
};
