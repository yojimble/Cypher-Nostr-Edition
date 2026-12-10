<template>
  <div class="mx-auto max-w-2xl px-4 py-24 dark:text-white">
    <h1 class="text-3xl font-bold">Send to Royal Mail</h1>
    <p class="mt-2 text-sm">
      Only do this once you have been paid. The order is added to your Click &amp;
      Drop account.
    </p>

    <ClientOnly>
      <p v-if="!order" class="mt-8">
        This page needs the "send to Royal Mail" link from an order message.
      </p>
      <template v-else>
        <div class="mt-8 border-y border-gray-300 py-4">
          <p class="font-medium">{{ order.customer.name }}</p>
          <p class="text-sm">{{ addressLine }}</p>
          <ul class="mt-3 text-sm">
            <li v-for="(item, i) in order.items" :key="i">
              {{ item.amount }} × {{ item.title }} {{ item.variation }}
            </li>
          </ul>
          <p class="mt-3 text-sm">
            Shipping paid: {{ order.shipping.toFixed(2) }} {{ order.currency }}
          </p>
        </div>

        <p
          v-if="doneBefore && !finished"
          class="mt-4 rounded-md border-2 border-yellow-500 p-3 text-sm"
        >
          You already sent this order from this device. Sending it again may add
          it twice.
        </p>

        <div v-if="!finished" class="mt-8">
          <button
            v-if="hasExtension"
            type="button"
            :disabled="busy"
            class="w-full rounded-md bg-gray-900 px-4 py-3 font-medium text-white disabled:opacity-60 dark:bg-white dark:text-gray-900"
            @click="send(extensionSigner)"
          >
            Send with browser extension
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
            @click="send(() => bunkerSigner(bunkerLink, pool))"
          >
            Send with bunker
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
import { readRoyalMailData } from "~/utils/royalMailLink";

const owner = decode(setup.nostradmin).data;
const order = ref(null);
const busy = ref(false);
const finished = ref(false);
const doneBefore = ref(false);
const hasExtension = ref(false);
const savedBunker = ref(false);
const bunkerLink = ref("");
const message = ref("");
let data = "";
let pool;

const addressLine = computed(() =>
  ["address", "apartment", "city", "region", "postalcode", "country"]
    .map((field) => order.value.customer[field])
    .filter(Boolean)
    .join(", "),
);

const forgetBunker = () => {
  forgetSavedBunker();
  savedBunker.value = false;
};

const send = async (makeSigner) => {
  busy.value = true;
  message.value = "Waiting for your signer…";
  try {
    const signer = await withTimeout(makeSigner());
    savedBunker.value = hasBunker();
    if ((await withTimeout(signer.getPublicKey())) !== owner) {
      throw new Error("That signer isn't this shop's key.");
    }
    const event = await withTimeout(
      signer.signEvent({
        kind: 27235,
        created_at: Math.floor(Date.now() / 1000),
        tags: [],
        content: data,
      }),
    );
    await $fetch("/api/royalmail", { method: "POST", body: { event } });
    localStorage.setItem(`royalmail-done:${order.value.orderId}`, "yes");
    finished.value = true;
    message.value = "Done. It's in Click & Drop.";
  } catch (error) {
    message.value = error?.data?.statusMessage || error?.message || String(error);
  }
  busy.value = false;
};

onMounted(() => {
  data = window.location.hash.slice(1);
  try {
    order.value = readRoyalMailData(data);
  } catch {
    return;
  }
  pool = new SimplePool();
  savedBunker.value = hasBunker();
  doneBefore.value = Boolean(localStorage.getItem(`royalmail-done:${order.value.orderId}`));
  hasExtension.value = Boolean(window.nostr);
  // extensions can be injected a moment after the page loads
  setTimeout(() => (hasExtension.value = Boolean(window.nostr)), 1000);
});
</script>
