<template>
  <div v-if="config.stripe?.enabled" class="mt-4">
    <button
      type="button"
      :disabled="busy"
      class="w-full rounded-md border border-transparent bg-gray-900 px-4 py-3 text-base font-medium text-white shadow-sm hover:bg-gray-700 disabled:opacity-60 dark:bg-white dark:text-gray-900"
      @click="pay"
    >
      💳 {{ t("pay") }}
    </button>
    <p v-if="error" class="mt-3 text-sm text-red-600 dark:text-red-400">
      {{ error }}
    </p>
  </div>
</template>

<script setup>
import config from "~/config/setup";
import { useProjectStore } from "~/store/shopcart";

const props = defineProps({
  mode: { type: String, default: "shipping" },
  customer: { type: Object, required: true },
  orderId: { type: String, default: "" },
});

const { t } = useI18n({ useScope: "local" });
const store = useProjectStore();
const busy = ref(false);
const error = ref("");
let attempt = "";

const pay = async () => {
  busy.value = true;
  error.value = "";
  attempt ||= crypto.randomUUID();
  try {
    const { url } = await $fetch("/api/stripe/checkout", {
      method: "POST",
      body: {
        attempt,
        items: store.cartItems,
        mode: props.mode,
        customer: props.customer,
        orderId: props.orderId,
        returnPath: window.location.pathname,
      },
    });
    // the cart only lives in memory, so keep it in case they come back
    sessionStorage.setItem("card-cart", JSON.stringify(store.cartItems));
    window.location.assign(url);
  } catch (e) {
    error.value = e?.data?.statusMessage || t("failed");
    busy.value = false;
  }
};
</script>

<i18n lang="json">
{
  "da": { "pay": "Betal med kort", "failed": "Kortbetaling kunne ikke startes." },
  "de": { "pay": "Mit Karte bezahlen", "failed": "Kartenzahlung konnte nicht gestartet werden." },
  "en": { "pay": "Pay by card", "failed": "Card payment couldn't be started." },
  "es": { "pay": "Pagar con tarjeta", "failed": "No se pudo iniciar el pago con tarjeta." },
  "fr": { "pay": "Payer par carte", "failed": "Le paiement par carte n'a pas pu démarrer." },
  "nl": { "pay": "Betalen met kaart", "failed": "Kaartbetaling kon niet worden gestart." },
  "pt": { "pay": "Pagar com cartão", "failed": "Não foi possível iniciar o pagamento com cartão." }
}
</i18n>
