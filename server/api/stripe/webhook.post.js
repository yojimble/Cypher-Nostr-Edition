// Stripe calls this once money has actually been taken. Only then is the order
// sent to the seller.
import setup from "../../../config/setup.json";
import { unpackOrder, validSignature } from "../../utils/cardOrder.js";
import { sendPaidOrder } from "../../utils/paidOrder.js";
import { stripeApi } from "../../utils/stripeApi.js";

const PAID_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
];
// the names the flags are stored under on the Stripe payment
const FLAGS = { orderSent: "order_sent", royalMail: "royal_mail" };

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
  const done = (await stripeApi(payment)).metadata || {};
  if (done.order_sent) return { ignored: true };

  await sendPaidOrder(event, {
    order: unpackOrder(session.metadata),
    heading: `PAID BY CARD (Stripe ${session.id})`,
    flags: { royalMail: done.royal_mail },
    mark: (flag) =>
      stripeApi(payment, {
        body: new URLSearchParams({ [`metadata[${FLAGS[flag]}]`]: "yes" }),
      }),
  });
  return { sent: true };
});
