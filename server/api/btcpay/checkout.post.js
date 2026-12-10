// Makes a BTCPay invoice for the cart, priced from the listings.
import setup from "../../../config/setup.json";
import { btcpayApi, btcpayReady } from "../../utils/btcpay.js";
import { OrderError, priceOrder } from "../../utils/cardOrder.js";
import { fetchListings } from "../../utils/listings.js";

export default defineEventHandler(async (event) => {
  if (!setup.btcpay?.enabled) {
    throw createError({ statusCode: 404, statusMessage: "Not found" });
  }
  if (!btcpayReady()) {
    throw createError({
      statusCode: 503,
      statusMessage: "Bitcoin payments are not set up yet.",
    });
  }

  const body = (await readBody(event)) || {};
  const path = /^\/[\w\-/]*$/.test(body.returnPath || "")
    ? body.returnPath.replace(/^\/+/, "/")
    : "/";
  const origin = getRequestURL(event, {
    xForwardedHost: true,
    xForwardedProto: true,
  }).origin;

  let order;
  try {
    order = priceOrder(body, await fetchListings(), setup);
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    throw createError({ statusCode: 409, statusMessage: error.message });
  }

  try {
    const invoice = await btcpayApi("invoices", {
      body: {
        amount: (order.subtotal + order.shipping).toFixed(2),
        currency: order.currency,
        metadata: {
          // shown in BTCPay, so shops sharing a store can be told apart
          orderId: `${setup.name} ${order.orderId}`,
          itemDesc: `${setup.name} order ${order.orderId}`,
          shop: setup.nostradmin,
          // lets BTCPay's own email rules write to the customer
          buyerEmail: order.customer.email || undefined,
          order,
        },
        checkout: {
          redirectURL: `${origin}${path}?btcpay=return`,
          redirectAutomatically: true,
        },
      },
    });
    return { url: invoice.checkoutLink };
  } catch (error) {
    console.error(error.message);
    throw createError({
      statusCode: 502,
      statusMessage: "Bitcoin payment couldn't be started.",
    });
  }
});
