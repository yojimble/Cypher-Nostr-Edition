<template>
  <div class="mx-auto max-w-2xl px-4 py-24 dark:text-white">
    <h1 class="text-3xl font-bold">Update stock</h1>
    <p class="mt-2 text-sm">
      Only do this once you have been paid. The change is published to your
      listing, signed by your own key.
    </p>

    <ClientOnly>
      <p v-if="loading" class="mt-8">Loading your listings…</p>
      <p v-else-if="!rows.length" class="mt-8">
        This page needs the "update stock" link from an order message.
      </p>
      <template v-else>
        <ul class="mt-8 divide-y divide-gray-300 border-y border-gray-300">
          <li v-for="row in rows" :key="row.d" class="py-4">
            <p class="font-medium">{{ row.title }} × {{ row.quantity }}</p>
            <p class="text-sm">{{ describe(row) }}</p>
          </li>
        </ul>

        <p
          v-if="doneBefore"
          class="mt-4 rounded-md border-2 border-yellow-500 p-3 text-sm"
        >
          You already updated stock for this order on this device. Doing it
          again lowers the count again.
        </p>

        <div v-if="!finished && rows.some((r) => r.next !== null)" class="mt-8">
          <button
            v-if="hasExtension"
            type="button"
            :disabled="busy"
            class="w-full rounded-md bg-gray-900 px-4 py-3 font-medium text-white disabled:opacity-60 dark:bg-white dark:text-gray-900"
            @click="update(extensionSigner)"
          >
            Update with browser extension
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
            @click="update(() => bunkerSigner(bunkerLink, pool))"
          >
            Update with bunker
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

      <p v-if="message" class="mt-6 font-medium" role="status">{{ message }}</p>
    </ClientOnly>
  </div>
</template>

<script setup>
import { decode } from "nostr-tools/nip19";
import { SimplePool } from "nostr-tools/pool";
import setup from "~/config/setup";
import {
  bunkerSigner,
  extensionSigner,
  forgetSavedBunker,
  hasBunker,
  withTimeout,
} from "~/utils/ownerSigner";
import { resolveRelays } from "~/utils/nostrRelays";
import { parseStockItems } from "~/utils/stock";
import { stockUpdater } from "~/utils/stockUpdate";

const route = useRoute();
const owner = decode(setup.nostradmin).data;
const wanted = parseStockItems(route.query.item);
const doneKey = `stock-done:${route.query.order || ""}`;

const loading = ref(true);
const busy = ref(false);
const finished = ref(false);
const doneBefore = ref(false);
const hasExtension = ref(false);
const savedBunker = ref(false);
const bunkerLink = ref("");
const message = ref("");
const rows = ref([]);

let pool;
let stock;
let relays = [];

const load = async () => {
  loading.value = true;
  rows.value = await stock.load();
  loading.value = false;
};

const describe = (row) => {
  if (!row.listing) return "Listing not found on your relays.";
  if (row.next === null) {
    return "This listing has no stock count. Change it in your listing tool.";
  }
  if (finished.value || stock.isUpdated(row.d)) return `Stock is now ${row.next}.`;
  return `Stock ${row.stock} → ${row.next}`;
};

const forgetBunker = () => {
  forgetSavedBunker();
  savedBunker.value = false;
};

const update = async (makeSigner) => {
  busy.value = true;
  message.value = "Waiting for your signer…";
  try {
    const signer = await withTimeout(makeSigner());
    savedBunker.value = hasBunker();
    if ((await withTimeout(signer.getPublicKey())) !== owner) {
      throw new Error("That signer isn't this shop's key.");
    }
    finished.value = await stock.publish(signer);
    localStorage.setItem(doneKey, "yes");
    await load();
    message.value = finished.value
      ? "Done. Your listing is updated."
      : "Some items couldn't be updated. Check the list above.";
  } catch (error) {
    message.value = error?.message || String(error);
  }
  busy.value = false;
};

onMounted(async () => {
  hasExtension.value = Boolean(window.nostr);
  savedBunker.value = hasBunker();
  doneBefore.value = Boolean(localStorage.getItem(doneKey));
  pool = new SimplePool();
  relays = await resolveRelays();
  stock = stockUpdater({ pool, relays, owner, wanted });
  await load();
  // extensions can be injected a moment after the page loads
  hasExtension.value = Boolean(window.nostr);
});
</script>
