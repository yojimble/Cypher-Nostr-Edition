// Order emails through Resend: the full order to the seller, and a confirmation
// to the customer. Only ever sent for orders that have been paid for.

const post = async (key, message) => {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    const { message: reason } = await response.json().catch(() => ({}));
    throw new Error(`Resend: ${reason || response.status}`);
  }
};

export const confirmationText = (order, shop) => {
  const money = (value) => `${Number(value).toFixed(2)} ${order.currency}`;
  const { customer } = order;
  return [
    `Thank you for your order from ${shop}. We have received your payment.`,
    "",
    `Order: ${order.orderId}`,
    "",
    ...order.items.map(
      (i) => `${i.amount} x ${i.title}${i.variation ? ` (${i.variation})` : ""}`,
    ),
    "",
    `Subtotal: ${money(order.subtotal)}`,
    `Shipping: ${money(order.shipping)}`,
    `Total: ${money(order.subtotal + order.shipping)}`,
    "",
    ...(order.mode === "shipping"
      ? [
          "Posting to:",
          ...["name", "address", "apartment", "city", "region", "postalcode", "country"]
            .map((field) => customer[field])
            .filter(Boolean),
        ]
      : ["For local collection."]),
  ].join("\n");
};

const ADDRESS = /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/;

// never throws: the order has already reached the seller by Nostr.
// True when every email asked for was accepted.
export const sendOrderEmails = async ({ order, text, config, env }) => {
  const key = env.RESEND_API_KEY;
  if (!key) return false;
  // Resend's test sender only reaches the address the account was opened with
  const from = env.EMAIL_FROM || "onboarding@resend.dev";
  const jobs = [];
  if (config.email?.merchant && env.ORDER_EMAIL_TO) {
    jobs.push({
      from,
      to: env.ORDER_EMAIL_TO,
      subject: `New order ${order.orderId} - ${config.name}`,
      text,
    });
  }
  if (config.email?.customer && ADDRESS.test(order.customer.email)) {
    jobs.push({
      from,
      to: order.customer.email,
      ...(env.ORDER_EMAIL_TO ? { reply_to: env.ORDER_EMAIL_TO } : {}),
      subject: `Your order from ${config.name}`,
      text: confirmationText(order, config.name),
    });
  }
  const results = await Promise.allSettled(jobs.map((job) => post(key, job)));
  for (const result of results) {
    if (result.status === "rejected") console.error(result.reason.message);
  }
  return jobs.length > 0 && results.every((r) => r.status === "fulfilled");
};
