<template>
  <div>
    <button
      v-if="!invoice"
      type="button"
      :disabled="busy"
      :class="$attrs.class"
      @click="start"
    >
      {{ label }}
    </button>

    <div v-else class="text-center dark:text-white">
      <p v-if="paid" class="text-xl font-bold" role="status">⚡ {{ t("paid") }}</p>
      <template v-else>
        <a :href="`lightning:${invoice}`">
          <img :src="qr" alt="Lightning invoice" class="mx-auto w-64 rounded-md" />
        </a>
        <p class="mt-2 font-medium">{{ sats }} sats</p>
        <button type="button" class="mt-2 underline" @click="copy">
          {{ copied ? t("copied") : t("copy") }}
        </button>
        <p class="mt-3 text-sm" role="status">{{ expired ? t("expired") : t("waiting") }}</p>
        <button type="button" class="mt-3 text-sm underline" @click="useOldBox">
          {{ t("onchain") }}
        </button>
      </template>
    </div>

    <p v-if="error" class="mt-3 text-sm text-red-600 dark:text-red-400">{{ error }}</p>
  </div>
</template>

<script setup>
import QRCode from "qrcode";
import { useProjectStore } from "~/store/shopcart";

defineOptions({ inheritAttrs: false });
const props = defineProps({
  mode: { type: String, default: "shipping" },
  customer: { type: Object, required: true },
  orderId: { type: String, default: "" },
  label: { type: String, required: true },
});
// the cart then carries on as it always did
const emit = defineEmits(["fallback"]);

const { t } = useI18n({ useScope: "local" });
const store = useProjectStore();
const busy = ref(false);
const error = ref("");
const invoice = ref("");
const sats = ref(0);
const qr = ref("");
const paid = ref(false);
const expired = ref(false);
const copied = ref(false);
let token = "";
let timer;

const stop = () => clearTimeout(timer);
onBeforeUnmount(stop);

// one request at a time, so a paid order is only sent once
const check = async () => {
  try {
    const status = await $fetch("/api/lightning/status", { method: "POST", body: { token } });
    if (status.paid) {
      paid.value = true;
      return;
    }
  } catch (e) {
    if (e?.statusCode === 400) {
      expired.value = true;
      return;
    }
  }
  timer = setTimeout(check, 3000);
};

const start = async () => {
  busy.value = true;
  error.value = "";
  try {
    const result = await $fetch("/api/lightning/invoice", {
      method: "POST",
      body: {
        items: store.cartItems,
        mode: props.mode,
        customer: props.customer,
        orderId: props.orderId,
      },
    });
    qr.value = await QRCode.toDataURL(result.invoice.toUpperCase(), { width: 512, margin: 2 });
    token = result.token;
    sats.value = result.sats;
    invoice.value = result.invoice;
    check();
  } catch (e) {
    // something wrong with the cart itself is worth showing; anything else
    // (no server, or an address that can't be checked) uses the old box
    if (e?.statusCode === 409) error.value = e.data?.statusMessage || "";
    else emit("fallback");
  }
  busy.value = false;
};

const useOldBox = () => {
  stop();
  invoice.value = "";
  emit("fallback");
};

const copy = async () => {
  await navigator.clipboard.writeText(invoice.value);
  copied.value = true;
};
</script>

<i18n lang="json">
{
  "da": { "paid": "Betaling modtaget. Tak!", "waiting": "Venter på betaling. Hold siden åben.", "expired": "Denne faktura er udløbet. Genindlæs siden.", "copy": "Kopiér faktura", "copied": "Kopieret", "onchain": "Betal on-chain i stedet" },
  "de": { "paid": "Zahlung erhalten. Danke!", "waiting": "Warte auf die Zahlung. Lass diese Seite offen.", "expired": "Diese Rechnung ist abgelaufen. Lade die Seite neu.", "copy": "Rechnung kopieren", "copied": "Kopiert", "onchain": "Stattdessen on-chain bezahlen" },
  "en": { "paid": "Payment received. Thank you!", "waiting": "Waiting for payment. Keep this page open.", "expired": "This invoice has expired. Reload the page.", "copy": "Copy invoice", "copied": "Copied", "onchain": "Pay on-chain instead" },
  "es": { "paid": "Pago recibido. ¡Gracias!", "waiting": "Esperando el pago. Mantén esta página abierta.", "expired": "Esta factura ha caducado. Recarga la página.", "copy": "Copiar factura", "copied": "Copiado", "onchain": "Pagar on-chain" },
  "fr": { "paid": "Paiement reçu. Merci !", "waiting": "En attente du paiement. Gardez cette page ouverte.", "expired": "Cette facture a expiré. Rechargez la page.", "copy": "Copier la facture", "copied": "Copié", "onchain": "Payer on-chain" },
  "nl": { "paid": "Betaling ontvangen. Bedankt!", "waiting": "Wachten op betaling. Houd deze pagina open.", "expired": "Deze factuur is verlopen. Laad de pagina opnieuw.", "copy": "Factuur kopiëren", "copied": "Gekopieerd", "onchain": "Toch on-chain betalen" },
  "pt": { "paid": "Pagamento recebido. Obrigado!", "waiting": "A aguardar o pagamento. Mantenha esta página aberta.", "expired": "Esta fatura expirou. Recarregue a página.", "copy": "Copiar fatura", "copied": "Copiado", "onchain": "Pagar on-chain" }
}
</i18n>
