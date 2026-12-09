<template>
  <select
    v-if="enabled"
    :id="id"
    v-model="model"
    name="country"
    autocomplete="country"
    :class="inputClass"
  >
    <option value="" disabled></option>
    <option v-for="option in options" :key="option.code" :value="option.code">
      {{ option.name }}
    </option>
  </select>
  <input
    v-else
    :id="id"
    v-model="model"
    type="text"
    name="country"
    autocomplete="country"
    :class="inputClass"
  />
  <p
    v-if="enabled && cost !== null"
    class="mt-2 text-sm font-medium text-gray-900 dark:text-white"
  >
    ⛴️ {{ cost.toFixed(2) }} {{ config.fiat.symbol }}
  </p>
</template>

<script setup>
import config from "~/config/setup";
import {
  countryOptions,
  shippingCost,
  shippingEnabled,
} from "~/utils/shipping";

const model = defineModel({ type: String, default: "" });
const props = defineProps({
  subtotal: { type: Number, default: 0 },
  id: { type: String, default: "country" },
  // lets a shop give the box the same styling as its other inputs
  inputClass: {
    type: String,
    default:
      "block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm dark:text-black",
  },
});

const { locale } = useI18n();
const enabled = shippingEnabled(config);
const options = computed(() =>
  enabled ? countryOptions(config, locale.value) : [],
);
const cost = computed(() =>
  shippingCost(config, model.value, props.subtotal),
);
</script>
