<template>
  <div v-if="config.btcpay?.enabled">
    <button
      type="button"
      :disabled="busy"
      class="w-full rounded-md border border-transparent bg-indigo-600 px-4 py-3 text-base font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
      @click="pay"
    >
      ⚡ {{ t("pay") }}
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

const pay = async () => {
  busy.value = true;
  error.value = "";
  try {
    const { url } = await $fetch("/api/btcpay/checkout", {
      method: "POST",
      body: {
        items: store.cartItems,
        mode: props.mode,
        customer: props.customer,
        orderId: props.orderId,
        returnPath: window.location.pathname,
      },
    });
    window.location.assign(url);
  } catch (e) {
    error.value = e?.data?.statusMessage || t("failed");
    busy.value = false;
  }
};
</script>

<i18n lang="json">
{
  "da": { "pay": "Betal med Bitcoin", "failed": "Bitcoin-betaling kunne ikke startes." },
  "de": { "pay": "Mit Bitcoin bezahlen", "failed": "Bitcoin-Zahlung konnte nicht gestartet werden." },
  "en": { "pay": "Pay with Bitcoin", "failed": "Bitcoin payment couldn't be started." },
  "es": { "pay": "Pagar con Bitcoin", "failed": "No se pudo iniciar el pago con Bitcoin." },
  "fr": { "pay": "Payer en Bitcoin", "failed": "Le paiement en Bitcoin n'a pas pu démarrer." },
  "nl": { "pay": "Betalen met Bitcoin", "failed": "Bitcoinbetaling kon niet worden gestart." },
  "pt": { "pay": "Pagar com Bitcoin", "failed": "Não foi possível iniciar o pagamento com Bitcoin." }
}
</i18n>
