<template>
  <dl
    class="space-y-4 border-t border-gray-200 pt-6 text-sm text-gray-900 dark:text-white"
  >
    <div v-for="row in rows" :key="row.label" class="flex justify-between">
      <dt :class="row.strong ? 'text-lg font-bold' : 'font-medium'">
        {{ row.label }}
      </dt>
      <dd :class="row.strong ? 'text-lg font-bold' : ''">
        <template v-if="row.text">{{ row.text }}</template>
        <template v-else-if="filtersList == 'Bitcoin'">
          {{ (row.fiat * btcPerFiat).toFixed(8) }}
          <BitcoinIcon class="-mt-1 inline h-6 w-6" aria-label="bitcoin" />
        </template>
        <template v-else-if="filtersList == 'Sats'">
          {{ (row.fiat * btcPerFiat * 100000000).toFixed(0) }}
          <SatoshiV2Icon class="-mt-1 inline h-6 w-6" aria-label="sats" />
        </template>
        <template v-else>{{ row.fiat.toFixed(2) }} {{ symbol }}</template>
      </dd>
    </div>
  </dl>
</template>

<script setup>
import {
  BitcoinIcon,
  SatoshiV2Icon,
} from "@bitcoin-design/bitcoin-icons-vue/filled";
import { storeToRefs } from "pinia";
import { useFiltersStore } from "~/store/currency";

const props = defineProps({
  orderId: { type: String, default: "" },
  items: { type: Number, default: 0 },
  shipping: { type: Number, default: 0 },
  // false for collection, which has no shipping line at all
  posted: { type: Boolean, default: true },
  btcPerFiat: { type: Number, required: true },
  symbol: { type: String, default: "" },
});

const { t } = useI18n({ useScope: "local" });
const { filtersList } = storeToRefs(useFiltersStore());

const rows = computed(() => [
  ...(props.orderId ? [{ label: t("order"), text: `#${props.orderId}` }] : []),
  { label: t("items"), fiat: props.items },
  ...(props.posted ? [{ label: t("shipping"), fiat: props.shipping }] : []),
  { label: t("total"), fiat: props.items + props.shipping, strong: true },
]);
</script>

<i18n lang="json">
{
  "da": { "order": "Ordre-ID", "items": "Varer", "shipping": "Fragt", "total": "I alt" },
  "de": { "order": "Bestellnummer", "items": "Artikel", "shipping": "Versand", "total": "Gesamt" },
  "en": { "order": "Order ID", "items": "Items", "shipping": "Shipping", "total": "Total" },
  "es": { "order": "N.º de pedido", "items": "Artículos", "shipping": "Envío", "total": "Total" },
  "fr": { "order": "N° de commande", "items": "Articles", "shipping": "Livraison", "total": "Total" },
  "nl": { "order": "Bestelnummer", "items": "Artikelen", "shipping": "Verzending", "total": "Totaal" },
  "pt": { "order": "N.º da encomenda", "items": "Artigos", "shipping": "Envio", "total": "Total" }
}
</i18n>
