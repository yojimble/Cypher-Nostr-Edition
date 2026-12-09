import { createHash } from "node:crypto";
import { decode } from "nostr-tools/nip19";
import { SimplePool } from "nostr-tools/pool";
import setup from "../../../config/setup.json";
import { OrderError, priceOrder, sessionParams } from "../../utils/cardOrder.js";
import { stripeApi } from "../../utils/stripeApi.js";

const fetchListings = async () => {
  const pool = new SimplePool();
  try {
    return await pool.querySync(
      setup.relays,
      { kinds: [30402], authors: [decode(setup.nostradmin).data] },
      { maxWait: 6000 },
    );
  } finally {
    pool.close(setup.relays);
  }
};

export default defineEventHandler(async (event) => {
  if (!setup.stripe?.enabled) {
    throw createError({ statusCode: 404, statusMessage: "Not found" });
  }
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw createError({
      statusCode: 503,
      statusMessage: "Card payments are not set up yet.",
    });
  }

  const body = (await readBody(event)) || {};
  const path = /^\/[\w\-/]*$/.test(body.returnPath || "")
    ? body.returnPath.replace(/^\/+/, "/")
    : "/";
  const returnUrl = `${getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin}${path}`;

  let params;
  try {
    const order = priceOrder(body, await fetchListings(), setup);
    params = sessionParams(order, setup, returnUrl);
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    throw createError({ statusCode: 409, statusMessage: error.message });
  }

  // the same attempt sent twice gets the same payment page, not a second one.
  // The request is hashed in because Stripe rejects a key reused with changes.
  const idempotencyKey = createHash("sha256")
    .update(`${body.attempt || Math.random()}|${params}`)
    .digest("hex");

  let session;
  try {
    session = await stripeApi("checkout/sessions", {
      body: params,
      idempotencyKey,
    });
  } catch (error) {
    console.error(error.message);
    throw createError({
      statusCode: 502,
      statusMessage: "Card payment couldn't be started.",
    });
  }
  return { url: session.url };
});
