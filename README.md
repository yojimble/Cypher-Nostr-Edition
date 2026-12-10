# Cypher Nostr Edition

![Licence](https://img.shields.io/github/license/cypher-space/V0.9-Beta) ![Issues](https://img.shields.io/github/issues/cypher-space/V0.9-Beta) 

<a href="https://dev.cypher.space" target="_blank">
Live Build Preview
</a>

### Step1: Install NodeJS
 
Make sure to have [NodeJs](https://nodejs.org/) v18 or higher then type the following command into your terminal:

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

## Card payments (Stripe)

Off by default. Card payments need a host that runs server code (Netlify, Vercel, Cloudflare or a Node server, on Node 22 or later), not purely static hosting.

1. Set `stripe.enabled` to `true` in `config/setup.json`.
2. Set `STRIPE_SECRET_KEY` as an environment variable (locally, in `.env`). Start with a test key, `sk_test_...`.
3. In Stripe, add a webhook endpoint `https://your-site/api/stripe/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`, and set its signing secret as `STRIPE_WEBHOOK_SECRET`. Without this you are paid but get no order message.

Prices are read from your listings on the server, and must be in the shop's `fiat.denomination`.

## Bitcoin payments (BTCPay Server)

Off by default. With it on, the cart's Bitcoin button goes to your BTCPay Server checkout, and the order is sent only once BTCPay says the invoice is settled. Without it, the built-in cart sends the order before payment arrives.

1. Set `btcpay.enabled` to `true` in `config/setup.json`.
2. Set `BTCPAY_URL`, `BTCPAY_STORE_ID` and `BTCPAY_API_KEY`. The key needs only these permissions on that store: create invoices, view invoices, modify invoices.
3. In the store's webhook settings, add `https://your-site/api/btcpay/webhook` for the "invoice settled" event, and set its secret as `BTCPAY_WEBHOOK_SECRET`.

Prices are read from your listings on the server, and must be in the shop's `fiat.denomination`. Check the store's exchange rate source, and how many confirmations an on-chain payment needs.

## Royal Mail Click & Drop

Off by default. Paid card and BTCPay orders for posting can be added to Click & Drop: set `royalmail.enabled` to `true` in `config/setup.json` and `ROYALMAIL_API_KEY` as an environment variable. You still pay for and print the label in Click & Drop. Orders paid through the built-in Lightning cart are not sent: use BTCPay for those. With a restricted Stripe key, allow writing Checkout Sessions and PaymentIntents.

## Stock is not updated automatically

The site never changes your stock by itself. This applies to Lightning, Bitcoin and card sales alike. **After each sale, the merchant must update the stock**, or the item still shows as available and can be bought again.

Each order message ends with an "Update stock" link. Once you have been paid, open it, check the new count, and sign with your own Nostr key, using a browser extension (NIP-07) or a bunker link (NIP-46). The updated listing is published to your relays. Your private key is never given to the site or its host. Listings without a stock count have to be changed in your listing tool.

A bunker link is remembered in that browser, so only use your own device. In your signer, allow this app to sign listings (kind 30402) only.
