<template>
  <div class="mx-auto max-w-2xl px-4 py-24 dark:text-white">
    <h1 class="text-3xl font-bold">Order paid</h1>
    <p class="mt-2 text-sm">Only do this once you have been paid.</p>

    <ClientOnly>
      <p v-if="!order" class="mt-8">
        This page needs the link from an order message.
      </p>
      <template v-else>
        <div class="mt-8 border-y border-gray-300 py-4">
          <p class="font-medium">{{ order.customer.name || order.customer.localidentity }}</p>
          <p class="text-sm">{{ addressLine }}</p>
          <p class="text-sm">{{ order.customer.email }}</p>
          <p class="text-sm break-all">{{ order.customer.phone }} {{ order.customer.npub }}</p>
          <ul class="mt-3 text-sm">
            <li v-for="(item, i) in order.items" :key="i">
              {{ item.amount }} × {{ item.title }} {{ item.variation }}
            </li>
          </ul>
        </div>

        <h2 class="mt-6 font-medium">This will:</h2>
        <ul class="mt-2 list-disc pl-5 text-sm">
          <li v-for="row in rows" :key="row.d">{{ describe(row) }}</li>
          <li v-if="postIt">Add the order to Royal Mail Click &amp; Drop</li>
          <li v-if="emailIt">Email a confirmation to {{ order.customer.email }}</li>
        </ul>

        <p
          v-if="doneBefore && !finished"
          class="mt-4 rounded-md border-2 border-yellow-500 p-3 text-sm"
        >
          You already did this order on this device. Doing it again lowers stock
          again and may post or email it twice.
        </p>

        <div v-if="!finished" class="mt-8">
          <button
            v-if="hasExtension"
            type="button"
            :disabled="busy"
            class="w-full rounded-md bg-gray-900 px-4 py-3 font-medium text-white disabled:opacity-60 dark:bg-white dark:text-gray-900"
            @click="run(extensionSigner)"
          >
            Do it with browser extension
          </button>
          <p class="mt-6 text-sm">
            {{ savedBunker ? "Your bunker is remembered on this device." : "Or paste your signer's bunker link:" }}
          </p>
          <input
            v-if="!savedBunker"
            v-model.trim="bunkerLink"
            type="password"
            autocomplete="off"
            placeholder="bunker://…"
            class="mt-2 block w-full rounded-md border-gray-300 text-black"
          />
          <button
            type="button"
            :disabled="busy || (!savedBunker && !bunkerLink)"
            class="mt-3 w-full rounded-md border-2 border-gray-900 px-4 py-3 font-medium disabled:opacity-60 dark:border-white"
            @click="run(() => bunkerSigner(bunkerLink, pool))"
          >
            Do it with bunker
          </button>
          <button
            v-if="savedBunker"
            type="button"
            class="mt-2 text-sm underline"
            @click="forgetBunker"
          >
            Forget this bunker
          </button>
        </div>
      </template>

      <p v-for="line in messages" :key="line" class="mt-3 font-medium" role="status">
        {{ line }}
      </p>
    </ClientOnly>
  </div>
</template>

<script setup>
import { decode } from "nostr-tools/nip19";
import { SimplePool } from "nostr-tools/pool";
import setup from "~/config/setup";
import { resolveRelays } from "~/utils/nostrRelays";
import {
  bunkerSigner,
  extensionSigner,
  forgetSavedBunker,
  hasBunker,
  withTimeout,
} from "~/utils/ownerSigner";
import { readPaidData } from "~/utils/paidLink";
import { parseStockItems } from "~/utils/stock";
import { stockUpdater } from "~/utils/stockUpdate";

const owner = decode(setup.nostradmin).data;
const order = ref(null);
const rows = ref([]);
const busy = ref(false);
const finished = ref(false);
const doneBefore = ref(false);
const hasExtension = ref(false);
const savedBunker = ref(false);
const bunkerLink = ref("");
const messages = ref([]);
let data = "";
let pool;
let stock;

const postIt = computed(
  () => setup.royalmail?.enabled && order.value?.mode === "shipping",
);
const emailIt = computed(
  () => setup.email?.customer && order.value?.customer.email.includes("@"),
);
const addressLine = computed(() =>
  ["address", "apartment", "city", "region", "postalcode", "country"]
    .map((field) => order.value.customer[field])
    .filter(Boolean)
    .join(", "),
);

const describe = (row) => {
  if (!row.listing) return `${row.d}: listing not found, change stock by hand`;
  if (row.next === null) return `${row.title}: no stock count to change`;
  return `Lower stock of ${row.title}: ${row.stock} → ${row.next}`;
};

const forgetBunker = () => {
  forgetSavedBunker();
  savedBunker.value = false;
};

const run = async (makeSigner) => {
  busy.value = true;
  messages.value = ["Waiting for your signer…"];
  const done = [];
  try {
    const signer = await withTimeout(makeSigner());
    savedBunker.value = hasBunker();
    if ((await withTimeout(signer.getPublicKey())) !== owner) {
      throw new Error("That signer isn't this shop's key.");
    }
    if (rows.value.length) {
      const all = await stock.publish(signer);
      done.push(all ? "Stock updated." : "Some stock needs changing by hand.");
    }
    if (postIt.value || emailIt.value) {
      const event = await withTimeout(
        signer.signEvent({
          kind: 27235,
          created_at: Math.floor(Date.now() / 1000),
          tags: [],
          content: data,
        }),
      );
      const result = await $fetch("/api/orderpaid", {
        method: "POST",
        body: { event },
      });
      done.push(...result.messages);
    }
    localStorage.setItem(`paid-done:${order.value.orderId}`, "yes");
    finished.value = true;
    messages.value = done;
  } catch (error) {
    messages.value = [
      ...done,
      error?.data?.statusMessage || error?.message || String(error),
    ];
  }
  busy.value = false;
};

onMounted(async () => {
  data = window.location.hash.slice(1);
  try {
    order.value = readPaidData(data);
  } catch {
    return;
  }
  savedBunker.value = hasBunker();
  doneBefore.value = Boolean(localStorage.getItem(`paid-done:${order.value.orderId}`));
  hasExtension.value = Boolean(window.nostr);
  pool = new SimplePool();
  const wanted = parseStockItems(
    order.value.items.filter((i) => i.d).map((i) => `${i.amount}:${i.d}`),
  );
  stock = stockUpdater({ pool, relays: await resolveRelays(), owner, wanted });
  rows.value = await stock.load();
  // extensions can be injected a moment after the page loads
  hasExtension.value = Boolean(window.nostr);
});
</script>
