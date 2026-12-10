// Prices the cart from the listings and asks the Lightning address for an invoice.
// Answers 501 when that isn't possible, and the cart uses its old payment box.
import setup from "../../../config/setup.json";
import {
  buildOrderMessage,
  dispatchOrderNotification,
} from "../../../utils/orderDispatch.js";
import { OrderError, priceOrder } from "../../utils/cardOrder.js";
import { bitcoinPrice, orderSecret, requestInvoice, seal } from "../../utils/lightning.js";
import { fetchListings } from "../../utils/listings.js";

const unsupported = () =>
  createError({ statusCode: 501, statusMessage: "Payment can't be checked here." });

export default defineEventHandler(async (event) => {
  const secret = orderSecret(process.env);
  if (!secret || !setup.lightningaddress) throw unsupported();

  const body = (await readBody(event)) || {};
  let order;
  try {
    order = priceOrder(body, await fetchListings(), setup);
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    throw createError({ statusCode: 409, statusMessage: error.message });
  }

  let invoice;
  let sats;
  try {
    const total = order.subtotal + order.shipping;
    sats = Math.max(1, Math.round((total / (await bitcoinPrice(order.currency))) * 1e8));
    invoice = await requestInvoice(setup.lightningaddress, sats);
  } catch (error) {
    console.error(error.message);
  }
  if (!invoice) throw unsupported();

  // told before payment too, in case the customer closes the page too soon
  const message = buildOrderMessage({
    orderId: order.orderId,
    checkoutMode: order.mode,
    customer: order.customer,
    items: order.items,
    totals: {
      subtotalFiat: order.subtotal,
      shippingFiat: order.shipping,
      totalFiat: order.subtotal + order.shipping,
      fiatCurrency: order.currency,
      totalBtc: sats / 1e8,
    },
    timestamp: Date.now(),
    siteUrl: getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin,
  });
  try {
    await dispatchOrderNotification(
      `WAITING FOR PAYMENT. Only post once a PAID message arrives or your wallet shows the money.\n\n${message}`,
      { ...setup, orderwebhook: process.env.ORDER_WEBHOOK_URL || setup.orderwebhook },
    );
  } catch (error) {
    console.error(error.message);
  }

  return {
    invoice: invoice.pr,
    sats,
    token: seal({ order, verify: invoice.verify, expires: Date.now() + 3600_000 }, secret),
  };
});
