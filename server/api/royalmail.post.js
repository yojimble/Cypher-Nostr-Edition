// Adds an order to Click & Drop when the shop owner signs for it.
import { decode } from "nostr-tools/nip19";
import { verifyEvent } from "nostr-tools/pure";
import setup from "../../config/setup.json";
import { readRoyalMailData } from "../../utils/royalMailLink.js";
import { sendToRoyalMail } from "../utils/royalMail.js";

export default defineEventHandler(async (event) => {
  const key = process.env.ROYALMAIL_API_KEY || process.env.royalmail;
  if (!setup.royalmail?.link || !key) {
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
  try {
    await sendToRoyalMail(readRoyalMailData(signed.content), key);
  } catch (error) {
    console.error(error.message);
    throw createError({ statusCode: 502, statusMessage: error.message });
  }
  return { sent: true };
});
