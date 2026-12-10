// Stripe calls this once money has actually been taken. Only then is the order
// sent to the seller.
import setup from "../../../config/setup.json";
import {
  buildOrderMessage,
  dispatchOrderNotification,
} from "../../../utils/orderDispatch.js";
import { unpackOrder, validSignature } from "../../utils/cardOrder.js";
import { sendToRoyalMail } from "../../utils/royalMail.js";
import { stripeApi } from "../../utils/stripeApi.js";

const PAID_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
];

export default defineEventHandler(async (event) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const body = await readRawBody(event);
  if (
    !secret ||
    !validSignature(body, getHeader(event, "stripe-signature"), secret)
  ) {
    throw createError({ statusCode: 400, statusMessage: "Bad signature" });
  }

  const { type, data } = JSON.parse(body);
  const session = data?.object;
  // one Stripe account may serve several shops: only handle our own orders
  if (
    !PAID_EVENTS.includes(type) ||
    session.payment_status !== "paid" ||
    session.metadata?.shop !== setup.nostradmin
  ) {
    return { ignored: true };
  }

  // Stripe can send the same event more than once. With no database, the
  // payment itself records that the order has gone out.
  const payment = `payment_intents/${session.payment_intent}`;
  const sent = (await stripeApi(payment)).metadata || {};
  if (sent.order_sent) {
    return { ignored: true };
  }

  const order = unpackOrder(session.metadata);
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
    },
    timestamp: Date.now(),
    siteUrl: getRequestURL(event, {
      xForwardedHost: true,
      xForwardedProto: true,
    }).origin,
  }).replace(/\nTotal BTC: .*/, "");

  // a failure here is reported in the message, never allowed to hold it back
  let royalMail = "";
  const key = process.env.ROYALMAIL_API_KEY || process.env.royalmail;
  if (setup.royalmail?.enabled && key && order.mode === "shipping") {
    try {
      if (!sent.royal_mail) {
        await sendToRoyalMail(order, key);
        await stripeApi(payment, {
          body: new URLSearchParams({ "metadata[royal_mail]": "yes" }),
        });
      }
      royalMail = "\n\nAdded to Royal Mail Click & Drop.";
    } catch (error) {
      console.error(error.message);
      royalMail = `\n\nNOT added to Royal Mail, enter it by hand (${error.message})`;
    }
  }

  // throwing here makes Stripe retry, so a paid order isn't lost
  await dispatchOrderNotification(
    `PAID BY CARD (Stripe ${session.id})\n\n${message}${royalMail}`,
    {
      ...setup,
      orderwebhook: process.env.ORDER_WEBHOOK_URL || setup.orderwebhook,
    },
  );
  try {
    await stripeApi(payment, {
      body: new URLSearchParams({ "metadata[order_sent]": "yes" }),
    });
  } catch (error) {
    // the order is out; failing now would only send it again
    console.error(error.message);
  }
  return { sent: true };
});
