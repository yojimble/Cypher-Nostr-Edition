// The shop owner has seen the money arrive and signed to say so: add the order
// to Click & Drop and email the customer.
import { decode } from "nostr-tools/nip19";
import { verifyEvent } from "nostr-tools/pure";
import setup from "../../config/setup.json";
import { readPaidData } from "../../utils/paidLink.js";
import { sendOrderEmails } from "../utils/email.js";
import { sendToRoyalMail } from "../utils/royalMail.js";

export default defineEventHandler(async (event) => {
  if (!setup.paidLink?.enabled) {
    throw createError({ statusCode: 404, statusMessage: "Not found" });
  }
  const signed = (await readBody(event))?.event;
  if (
    !signed ||
    signed.kind !== 27235 ||
    signed.pubkey !== decode(setup.nostradmin).data ||
    Math.abs(Date.now() / 1000 - signed.created_at) > 300 ||
    !verifyEvent(signed)
  ) {
    throw createError({ statusCode: 401, statusMessage: "Not signed by this shop." });
  }

  const order = readPaidData(signed.content);
  const messages = [];
  const key = process.env.ROYALMAIL_API_KEY || process.env.royalmail;
  if (setup.royalmail?.enabled && order.mode === "shipping") {
    try {
      if (!key) throw new Error("no Royal Mail key is set");
      await sendToRoyalMail(order, key);
      messages.push("Added to Royal Mail Click & Drop.");
    } catch (error) {
      console.error(error.message);
      messages.push(`NOT added to Royal Mail, enter it by hand (${error.message})`);
    }
  }
  if (setup.email?.customer && order.customer.email.includes("@")) {
    const sent = await sendOrderEmails({
      order,
      // the seller already has this order, so only the customer is emailed
      config: { ...setup, email: { customer: true } },
      env: process.env,
    });
    messages.push(sent ? "Customer emailed." : "Customer NOT emailed.");
  }
  return { messages };
});
