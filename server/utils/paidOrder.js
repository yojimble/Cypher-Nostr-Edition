// What happens once money has actually arrived, however it was paid: the order
// goes to Royal Mail and then to the seller.
import setup from "../../config/setup.json";
import {
  buildOrderMessage,
  dispatchOrderNotification,
} from "../../utils/orderDispatch.js";
import { sendOrderEmails } from "./email.js";
import { sendToRoyalMail } from "./royalMail.js";

// "flags" is what the payment already records as done and "mark" records more:
// payment services repeat their calls and there is no database here
export const sendPaidOrder = async (event, { order, heading, flags, mark }) => {
  const message = buildOrderMessage({
    paidLink: false,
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
      if (!flags.royalMail) {
        await sendToRoyalMail(order, key);
        await mark("royalMail");
      }
      royalMail = "\n\nAdded to Royal Mail Click & Drop.";
    } catch (error) {
      console.error(error.message);
      royalMail = `\n\nNOT added to Royal Mail, enter it by hand (${error.message})`;
    }
  }

  // throwing here makes the payment service retry, so a paid order isn't lost
  await dispatchOrderNotification(`${heading}\n\n${message}${royalMail}`, {
    ...setup,
    orderwebhook: process.env.ORDER_WEBHOOK_URL || setup.orderwebhook,
  });
  try {
    await mark("orderSent");
  } catch (error) {
    // the order is out; failing now would only send it again
    console.error(error.message);
  }
  // after the order is marked as sent, so a repeated notice doesn't email twice
  await sendOrderEmails({
    order,
    text: `${heading}\n\n${message}${royalMail}`,
    config: setup,
    env: process.env,
  });
};
