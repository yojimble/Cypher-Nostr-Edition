// Asked every few seconds while the invoice is on screen. Once it's paid the
// order goes to Royal Mail and the seller.
import { orderSecret, isSettled, unseal } from "../../utils/lightning.js";
import { sendPaidOrder } from "../../utils/paidOrder.js";

// stops a second message for one payment while this server instance lives
const sent = new Set();

export default defineEventHandler(async (event) => {
  const secret = orderSecret(process.env);
  const data = secret && unseal((await readBody(event))?.token, secret);
  if (!data) {
    throw createError({ statusCode: 400, statusMessage: "Expired or invalid." });
  }
  if (!(await isSettled(data.verify))) return { paid: false };

  if (!sent.has(data.verify)) {
    const flags = {};
    await sendPaidOrder(event, {
      order: data.order,
      heading: "PAID BY LIGHTNING",
      flags,
      mark: (flag) => {
        flags[flag] = true;
        if (flag === "orderSent") sent.add(data.verify);
      },
    });
  }
  return { paid: true };
});
