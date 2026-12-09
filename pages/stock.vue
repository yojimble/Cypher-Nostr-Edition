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
            @click="update(bunkerSigner)"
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
import { BunkerSigner, parseBunkerInput } from "nostr-tools/nip46";
import { SimplePool } from "nostr-tools/pool";
import { generateSecretKey } from "nostr-tools/pure";
import setup from "~/config/setup";
import { resolveRelays } from "~/utils/nostrRelays";
import { parseStockItems, stockOf, withStock } from "~/utils/stock";

const route = useRoute();
const owner = decode(setup.nostradmin).data;
const wanted = parseStockItems(route.query.item);
const doneKey = `stock-done:${route.query.order || ""}`;
const BUNKER_KEY = "stock-bunker";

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
// listings already lowered on this visit, so a retry doesn't lower them twice
const updated = new Map();
let relays = [];

// the newest version of one listing across every relay
const latest = async (d) => {
  const events = await pool.querySync(
    relays,
    { kinds: [30402], authors: [owner], "#d": [d] },
    { maxWait: 6000 },
  );
  return events.sort((a, b) => b.created_at - a.created_at)[0];
};

const load = async () => {
  loading.value = true;
  rows.value = await Promise.all(
    wanted.map(async ({ d, quantity }) => {
      if (updated.has(d)) return updated.get(d);
      const listing = await latest(d);
      const stock = listing ? stockOf(listing) : null;
      return {
        d,
        quantity,
        listing,
        stock,
        next: stock === null ? null : Math.max(0, stock - quantity),
        title: listing?.tags.find((t) => t[0] === "title")?.[1] || d,
      };
    }),
  );
  loading.value = false;
};

const describe = (row) => {
  if (!row.listing) return "Listing not found on your relays.";
  if (row.next === null) {
    return "This listing has no stock count. Change it in your listing tool.";
  }
  if (finished.value || updated.has(row.d)) return `Stock is now ${row.next}.`;
  return `Stock ${row.stock} → ${row.next}`;
};

const extensionSigner = async () => ({
  getPublicKey: () => window.nostr.getPublicKey(),
  signEvent: (event) => window.nostr.signEvent(event),
});

// NIP-46. The app key is kept so the signer recognises this device next time.
const bunkerSigner = async () => {
  const saved = JSON.parse(localStorage.getItem(BUNKER_KEY) || "null");
  const pointer = saved?.pointer || (await parseBunkerInput(bunkerLink.value));
  if (!pointer) throw new Error("That isn't a bunker link.");
  const appKey = saved ? new Uint8Array(saved.appKey) : generateSecretKey();
  const signer = BunkerSigner.fromBunker(appKey, pointer, {
    pool,
    // some signers want the owner to approve this device in a web page
    onauth: (url) => window.open(url, "_blank", "noopener"),
  });
  if (!saved) {
    await signer.connect();
    localStorage.setItem(
      BUNKER_KEY,
      JSON.stringify({
        appKey: [...appKey],
        pointer: { ...pointer, secret: null },
      }),
    );
    savedBunker.value = true;
  }
  return signer;
};

const forgetBunker = () => {
  localStorage.removeItem(BUNKER_KEY);
  savedBunker.value = false;
};

const withTimeout = (promise) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error("Your signer didn't answer. Is it online?")),
        60000,
      ),
    ),
  ]);

const update = async (makeSigner) => {
  busy.value = true;
  message.value = "Waiting for your signer…";
  try {
    const signer = await withTimeout(makeSigner());
    if ((await withTimeout(signer.getPublicKey())) !== owner) {
      throw new Error("That signer isn't this shop's key.");
    }
    // read again so an edit made since the page opened isn't undone
    await load();
    const waiting = rows.value.filter((r) => !updated.has(r.d));
    for (const row of waiting.filter((r) => r.next !== null)) {
      const signed = await withTimeout(
        signer.signEvent(withStock(row.listing, row.next)),
      );
      const results = await Promise.allSettled(pool.publish(relays, signed));
      if (!results.some((r) => r.status === "fulfilled")) {
        throw new Error(`No relay accepted the update for ${row.title}.`);
      }
      updated.set(row.d, row);
      localStorage.setItem(doneKey, "yes");
    }
    finished.value = waiting.every((r) => r.next !== null);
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
  savedBunker.value = Boolean(localStorage.getItem(BUNKER_KEY));
  doneBefore.value = Boolean(localStorage.getItem(doneKey));
  pool = new SimplePool();
  relays = await resolveRelays();
  await load();
  // extensions can be injected a moment after the page loads
  hasExtension.value = Boolean(window.nostr);
});
</script>
