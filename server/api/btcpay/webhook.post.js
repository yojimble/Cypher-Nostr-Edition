// BTCPay calls this when an invoice is settled: paid, and for on-chain payments
// confirmed as often as the store's settings ask.
import setup from "../../../config/setup.json";
import {
  btcpayApi,
  btcpayReady,
  validBtcpaySignature,
} from "../../utils/btcpay.js";
import { sendPaidOrder } from "../../utils/paidOrder.js";

export default defineEventHandler(async (event) => {
  const secret = process.env.BTCPAY_WEBHOOK_SECRET;
  const body = await readRawBody(event);
  if (
    !secret ||
    !btcpayReady() ||
    !validBtcpaySignature(body, getHeader(event, "btcpay-sig"), secret)
  ) {
    throw createError({ statusCode: 400, statusMessage: "Bad signature" });
  }

  const { type, invoiceId } = JSON.parse(body);
  if (type !== "InvoiceSettled" || !/^\w+$/.test(invoiceId || "")) {
    return { ignored: true };
  }

  const path = `invoices/${invoiceId}`;
  const invoice = await btcpayApi(path);
  const metadata = invoice.metadata || {};
  // one BTCPay store may serve several shops: only handle our own orders
  if (invoice.status !== "Settled" || metadata.shop !== setup.nostradmin) {
    return { ignored: true };
  }
  if (metadata.orderSent) return { ignored: true };

  await sendPaidOrder(event, {
    order: metadata.order,
    heading: `PAID BY BITCOIN: ${setup.name} (BTCPay ${invoiceId})`,
    flags: metadata,
    mark: (flag) => {
      metadata[flag] = true;
      return btcpayApi(path, { method: "PUT", body: { metadata } });
    },
  });
  return { sent: true };
});
