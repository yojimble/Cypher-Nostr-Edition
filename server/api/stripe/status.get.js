// Whether a returning customer really paid. Says nothing else about the order.
import setup from "../../../config/setup.json";
import { stripeApi } from "../../utils/stripeApi.js";

export default defineEventHandler(async (event) => {
  const id = String(getQuery(event).session || "");
  if (!setup.stripe?.enabled || !/^cs_\w+$/.test(id)) {
    throw createError({ statusCode: 404, statusMessage: "Not found" });
  }
  const session = await stripeApi(`checkout/sessions/${id}`);
  return {
    paid:
      session.metadata?.shop === setup.nostradmin &&
      session.payment_status === "paid",
  };
});
