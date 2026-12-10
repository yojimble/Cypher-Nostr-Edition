# Cypher Nostr Edition

![Licence](https://img.shields.io/github/license/cypher-space/V0.9-Beta) ![Issues](https://img.shields.io/github/issues/cypher-space/V0.9-Beta) 

<a href="https://dev.cypher.space" target="_blank">
Live Build Preview
</a>

## Deploy to Netlify

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/yojimble/Cypher-Nostr-Edition)

The button copies this template into your own GitHub account and puts it online. The new site still shows the example shop: **before taking orders**, edit `config/setup.json` in your copy, above all `nostradmin` (your npub, which is where listings come from and orders go), the shop name and the relays. BTCPay payments, card payments and Royal Mail are off until [switched on](#setting-up-payments-and-royal-mail). The built-in Lightning cart is on, so **change `lightningaddress` too**, or customers will pay the example shop.

### Step1: Install NodeJS
 
Make sure to have [NodeJs](https://nodejs.org/) v22 or higher then type the following command into your terminal:

### Step2: Cloning / Installation

Option1: Use this repository as a template by clicking the green button at the top to create it in a new repository.
Use the github destop app or CLI to bring the repository to your local machine, it is also possible to make small edits trough github.

```shell
# install dependencies
$ npm install

# serve with hot reload at localhost:3000
$ npm run dev
```

Option2: Through the commandline 

```shell
npx create-cypher
```

### Step3: Customizing the template

All configuration options are stored in the config folder of the application.
You can edit these parameters using VS code or use the github website to make minor edits.

## Install the dependencies

```bash
npm install
```

### Start the app in development mode (hot-code reloading, error reporting, etc.)

```bash
npm run dev
```

### Lint the files

```bash
npm run lint
```

### Build the app for production

```bash
npm run build
```

## What it reads from Nostr

- Shop listings: kind 30402 by the `nostradmin` key in `config/setup.json`. Listings with `visibility: hidden` are not shown. `status: sold` or stock 0 counts as sold out, and the `hideOutOfStock` setting hides those items.
- Relays: the owner's NIP-65 list (kind 10002), falling back to `relays` in `config/setup.json`.
- Direct-message relays: the owner's NIP-17 list (kind 10050), falling back to `nostrInboxRelays`.

## Shipping prices

Set `shipping.enabled` to `true` in `config/setup.json` and edit `zones`. Prices are per order, in the shop currency. When it is off, shipping is not charged.

- `countries`: two-letter country codes. `"*"` means everywhere not listed in another zone. Without a `"*"` zone, only listed countries can be chosen.
- `price`: a flat price per order.
- `brackets`: use instead of `price` to charge by order value. Each has an `upTo` order value and a `price`; leave `upTo` off the last one.
- `freeOver`: optional. Orders of this value or more ship free.

Local pickup is always free.

## Setting up payments and Royal Mail

All of this is off by default. It needs a host that runs server code on Node 22 or later (Netlify, Vercel, Cloudflare or a Node server), not purely static hosting. The steps below use Netlify.

### The order to do it in

1. Create the keys (below).
2. Add them in Netlify under **Project configuration → Environment variables**. Names must match exactly, including capitals. Never put keys in the code or commit them.
3. Switch on what you want in `config/setup.json`, then commit and push:

   ```json
   "stripe": { "enabled": true },
   "royalmail": { "enabled": true },
   "btcpay": { "enabled": true }
   ```

4. Wait for the deploy to show **Published**, then make one small real purchase with each payment type.

Changing a variable only takes effect after a new deploy. If you have just changed the Node version, choose **Deploy without cache**, or the build can fail on `better-sqlite3`.

| Name | What it is |
| --- | --- |
| `STRIPE_SECRET_KEY` | Stripe key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret, `whsec_...` |
| `BTCPAY_URL` | Your BTCPay address, with nothing after it, e.g. `https://pay.example.com` |
| `BTCPAY_STORE_ID` | The part after `/stores/` in your BTCPay store's address |
| `BTCPAY_API_KEY` | BTCPay API key |
| `BTCPAY_WEBHOOK_SECRET` | The secret shown on your BTCPay webhook |
| `ROYALMAIL_API_KEY` | Click & Drop authorisation key |
| `ORDER_WEBHOOK_URL` | Optional: Discord webhook for paid orders, instead of the one in `setup.json` |

### Card payments (Stripe)

1. In Stripe, out of the sandbox, open [API keys](https://dashboard.stripe.com/apikeys) and create a secret key. Choose **Custom permissions** and set **Checkout Sessions** and **PaymentIntents** to **Write**. Without PaymentIntents, paid orders are not delivered. Save it as `STRIPE_SECRET_KEY`.
2. In [Webhooks](https://dashboard.stripe.com/webhooks), add a destination: **Your account**, payload style **Snapshot**, events `checkout.session.completed` and `checkout.session.async_payment_succeeded`, URL `https://your-site/api/stripe/webhook`. Save its signing secret as `STRIPE_WEBHOOK_SECRET`.

Test keys (`sk_test_...`) are for local testing only: on a live site anyone could order with a test card.

### Bitcoin payments (BTCPay Server)

With this on, the cart's Bitcoin button opens your BTCPay checkout, and the order is sent only once the invoice is settled. With it off, the built-in cart sends the order before payment arrives, so check your wallet before posting anything.

1. In BTCPay, connect a wallet to your store: Bitcoin for on-chain, Lightning for Lightning. Only give it a public key (xpub), never recovery words. Adding a Nostr Wallet Connect Lightning connection needs the server administrator.
2. Under **Account → Manage Account → API Keys**, generate a key for that store with only **View invoices**, **Create invoice** and **Modify invoices**. Save it as `BTCPAY_API_KEY`.
3. Under the store's **Settings → Webhooks**, create one with the URL `https://your-site/api/btcpay/webhook` and the single event **An invoice has been settled**. Save its secret as `BTCPAY_WEBHOOK_SECRET`.
4. Set `BTCPAY_URL` and `BTCPAY_STORE_ID`.

Use BTCPay 2.4.7 or later. Several shops can share one store: and each shop only acts on its own invoices. Check the store's exchange rate source, and how many confirmations an on-chain payment needs.

### Lightning payments without BTCPay

Nothing to switch on. With `btcpay.enabled` off, if the provider of your `lightningaddress` can confirm payments (Alby can), the cart's pay button shows an invoice and waits. Once paid, the order message says **PAID BY LIGHTNING** and the order is added to Royal Mail. Otherwise, and for "Pay on-chain instead", the old payment box is used.

It needs server code and one server secret to sign orders with: any of `ORDER_SECRET`, `STRIPE_SECRET_KEY` or `ROYALMAIL_API_KEY`. You also get a **WAITING FOR PAYMENT** message at checkout, because the shop only learns of the payment while the customer's page is open. Listing prices must be in `fiat.denomination`, converted at Coinbase's rate.

### Royal Mail Click & Drop

Paid orders for posting (card, BTCPay, and Lightning where the payment can be checked) are added to Click & Drop. You still pay for and print the label there. On-chain and other orders that can't be checked are not added by themselves (see "Without BTCPay" below).

1. In Click & Drop, go to **Settings → Integrations**, add **Click & Drop API**, and copy the authorisation key.
2. Save it as `ROYALMAIL_API_KEY`.

The order message says whether the order was added. If it says **NOT added**, enter it by hand.

### Order emails

Every order already reaches you as a Nostr message. Email is optional, and there are two ways to add it. Use one for each kind of email, or people get it twice.

#### Option 1: BTCPay's own emails (BTCPay orders only)

1. In your BTCPay store, set up email sending (SMTP) under its email settings, unless the server already provides it. The sender address is whatever you set there.
2. Add an email rule with the trigger **Invoice Settled**. To email yourself, enter your address as the recipient. To email the customer, tick the option to send to the buyer.
3. These lines can go in the message to yourself:

   ```
   {Invoice.Metadata.itemDesc}
   Customer email: {Invoice.Metadata.buyerEmail}
   Amount: {Invoice.Price} {Invoice.Currency}
   Invoice: {Invoice.Id}
   ```

   Use `Paid: {Invoice.OrderId}` as the subject.

Shops sharing one BTCPay store also share its rules and sender. Stripe can send its own receipts for card payments, from its email settings.

#### Card receipts from Stripe

In Stripe, out of the sandbox, open [customer email settings](https://dashboard.stripe.com/settings/emails) and turn on **Successful payments**. The shop already passes Stripe the customer's email. Set your shop name and logo under **Branding**.

#### Forwarding BTCPay's email by hand

If you would rather send BTCPay confirmations yourself, make the rule send to you and word it so it can be forwarded:

```
Subject: Your order {Invoice.OrderId}

Thank you for your order. We have received your payment.

Order: {Invoice.OrderId}
Amount: {Invoice.Price} {Invoice.Currency}

Send to: {Invoice.Metadata.buyerEmail}
```

Copy the address from the last line and delete that line before forwarding. The email does not list the items.

#### Option 2: the shop sends them, with Resend (card and BTCPay orders)


Paid orders (card, BTCPay and checked Lightning) can be emailed to you, and a confirmation emailed to the customer. Orders whose payment can't be checked are not emailed by themselves (see "Without BTCPay" below).

1. Sign up at [resend.com](https://resend.com) with the address that should receive orders, and create an API key. Save it as `RESEND_API_KEY`, and your address as `ORDER_EMAIL_TO`.
2. Set `email.merchant` to `true` in `config/setup.json`. This works without a domain, as long as `ORDER_EMAIL_TO` is the address you signed up with.
3. For customer confirmations, first add your domain in Resend and create the DNS records it lists, wherever your domain's DNS is managed. Then set `EMAIL_FROM`, for example `Shop name <orders@yourdomain.com>`, and set `email.customer` to `true`.

Don't also add a BTCPay email rule for buyers, or they get two emails. Customers' replies go to `ORDER_EMAIL_TO`, so they will see that address. Names, addresses and order contents pass through Resend: mention this in your privacy notice. A failed email never holds back an order; look in Resend's logs for the reason.

### Without BTCPay: one link once you're paid

Optional and off by default, for orders paid in the old payment box (on-chain, or a Lightning address that can't be checked). Set `paidLink.enabled` to `true`. Order messages then end with a "Once paid, open" link instead of the stock link. **Check you have been paid first**, open it, check the order, and sign with the shop's Nostr key, using a browser extension (NIP-07) or a bunker link (NIP-46). Signing proves it is you, as the site has no login.

It lowers the stock count, and also adds the order to Royal Mail if `royalmail.enabled` is on, and emails the customer if `email.customer` is on. A bunker must allow signing kinds 30402 and 27235. A very long order's message has only the stock link. Not yet tried against the real Royal Mail or email services.

### If something goes wrong

- **"Card payments are not set up yet"** or **"Bitcoin payments are not set up yet"**: a variable is missing or misspelled, or there has been no deploy since it was added.
- **Paid, but no order message**: look at the webhook's recent deliveries in Stripe or BTCPay for the error.

## Stock is not updated automatically

The site never changes your stock by itself. This applies to Lightning, Bitcoin and card sales alike. **After each sale, the merchant must update the stock**, or the item still shows as available and can be bought again.

Each order message ends with an "Update stock" link. Once you have been paid, open it, check the new count, and sign with your own Nostr key, using a browser extension (NIP-07) or a bunker link (NIP-46). The updated listing is published to your relays. Your private key is never given to the site or its host. Listings without a stock count have to be changed in your listing tool.

A bunker link is remembered in that browser, so only use your own device. In your signer, allow this app to sign listings (kind 30402) only.
