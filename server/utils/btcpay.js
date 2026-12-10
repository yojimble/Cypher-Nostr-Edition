// The few BTCPay Server calls the shop makes, with settings from the environment.
import { createHmac, timingSafeEqual } from "node:crypto";

export const btcpayReady = () =>
  Boolean(
    process.env.BTCPAY_URL &&
      process.env.BTCPAY_STORE_ID &&
      process.env.BTCPAY_API_KEY,
  );

export const btcpayApi = async (path, { method, body } = {}) => {
  const base = process.env.BTCPAY_URL.replace(/\/+$/, "");
  const response = await fetch(
    `${base}/api/v1/stores/${process.env.BTCPAY_STORE_ID}/${path}`,
    {
      method: method || (body ? "POST" : "GET"),
      headers: {
        Authorization: `token ${process.env.BTCPAY_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
      // a store whose Lightning wallet is remote can be slow to make an invoice
      signal: AbortSignal.timeout(25000),
    },
  );
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`BTCPay: ${json.message || response.status}`);
  }
  return json;
};

export const validBtcpaySignature = (body, header, secret) => {
  const expected = Buffer.from(
    `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`,
  );
  const given = Buffer.from(String(header || ""));
  return given.length === expected.length && timingSafeEqual(given, expected);
};
