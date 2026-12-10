// Lightning invoices from the shop's own Lightning address, where the provider
// can say whether one has been paid (LUD-21, as Alby does). No node needed.
import { createHmac, timingSafeEqual } from "node:crypto";

// signs what the browser carries between the two calls, so it can't be altered
export const orderSecret = (env) =>
  env.ORDER_SECRET ||
  env.STRIPE_SECRET_KEY ||
  env.stripe_key ||
  env.ROYALMAIL_API_KEY ||
  env.royalmail;

const mac = (text, secret) =>
  createHmac("sha256", `lightning-order:${secret}`).update(text).digest("hex");

export const seal = (data, secret) => {
  const text = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${text}.${mac(text, secret)}`;
};

export const unseal = (token, secret, now = Date.now()) => {
  const [text, given] = String(token || "").split(".");
  const expected = Buffer.from(mac(text, secret));
  const got = Buffer.from(given || "");
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) {
    return null;
  }
  const data = JSON.parse(Buffer.from(text, "base64url"));
  return data.expires > now ? data : null;
};

const getJson = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
  return response.json();
};

// what one bitcoin costs in the shop's currency
export const bitcoinPrice = async (currency) => {
  const { data } = await getJson("https://api.coinbase.com/v2/exchange-rates?currency=BTC");
  const price = Number(data?.rates?.[currency]);
  if (!(price > 0)) throw new Error(`no bitcoin price in ${currency}`);
  return price;
};

// null when this address can't tell us about payments
export const requestInvoice = async (address, sats) => {
  const [name, domain] = String(address || "").split("@");
  if (!name || !domain) return null;
  const pay = await getJson(`https://${domain}/.well-known/lnurlp/${encodeURIComponent(name)}`);
  const callback = new URL(pay.callback);
  callback.searchParams.set("amount", String(sats * 1000));
  const invoice = await getJson(callback.toString());
  return invoice.pr && invoice.verify?.startsWith("https://")
    ? { pr: invoice.pr, verify: invoice.verify }
    : null;
};

export const isSettled = async (verify) => (await getJson(verify)).settled === true;
