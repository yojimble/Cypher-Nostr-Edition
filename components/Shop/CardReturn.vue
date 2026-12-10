<template>
  <p
    v-if="status"
    class="mx-auto mt-24 max-w-3xl rounded-md border-2 border-black p-4 text-center font-medium dark:border-white dark:text-white"
  >
    {{ t(status) }}
  </p>
</template>

<script setup>
import { useProjectStore } from "~/store/shopcart";

// what to show, and restore, when Stripe or BTCPay sends the customer back
const { t } = useI18n({ useScope: "local" });
const route = useRoute();
const status = ref("");

onMounted(async () => {
  const { card, session, btcpay } = route.query;
  // BTCPay tells the server itself, so nothing here claims it's confirmed
  if (btcpay === "return") {
    status.value = "bitcoin";
    return;
  }
  if (!["success", "cancelled"].includes(card)) return;
  const store = useProjectStore();
  const saved = sessionStorage.getItem("card-cart");
  sessionStorage.removeItem("card-cart");

  if (card === "cancelled") {
    status.value = "cancelled";
    if (saved && !store.cartItems.length) {
      JSON.parse(saved).forEach((item) => store.addToCart(item));
    }
    return;
  }
  // the address alone proves nothing: ask the server, which asks Stripe
  try {
    const { paid } = await $fetch("/api/stripe/status", { query: { session } });
    status.value = paid ? "success" : "unconfirmed";
  } catch {
    status.value = "unconfirmed";
  }
});
</script>

<i18n lang="json">
{
  "da": { "bitcoin": "Tak! Din ordre sendes, når betalingen er bekræftet.", "unconfirmed": "Vi kunne ikke bekræfte din betaling. Kontakt os, hvis du er blevet opkrævet.", "success": "Tak! Din betaling er modtaget.", "cancelled": "Kortbetalingen blev annulleret. Du er ikke blevet opkrævet." },
  "de": { "bitcoin": "Danke! Deine Bestellung wird verschickt, sobald die Zahlung bestätigt ist.", "unconfirmed": "Wir konnten deine Zahlung nicht bestätigen. Wenn dir etwas abgebucht wurde, kontaktiere uns.", "success": "Danke! Deine Zahlung ist eingegangen.", "cancelled": "Kartenzahlung abgebrochen. Es wurde nichts abgebucht." },
  "en": { "bitcoin": "Thank you! Your order goes through once your payment is confirmed.", "unconfirmed": "We couldn't confirm your payment. If you were charged, please contact us.", "success": "Thank you! Your payment was received.", "cancelled": "Card payment cancelled. You haven't been charged." },
  "es": { "bitcoin": "¡Gracias! Tu pedido se tramitará cuando se confirme el pago.", "unconfirmed": "No hemos podido confirmar tu pago. Si se te ha cobrado, contáctanos.", "success": "¡Gracias! Hemos recibido tu pago.", "cancelled": "Pago con tarjeta cancelado. No se te ha cobrado." },
  "fr": { "bitcoin": "Merci ! Votre commande sera traitée dès que le paiement sera confirmé.", "unconfirmed": "Nous n'avons pas pu confirmer votre paiement. Si vous avez été débité, contactez-nous.", "success": "Merci ! Votre paiement a été reçu.", "cancelled": "Paiement par carte annulé. Vous n'avez pas été débité." },
  "nl": { "bitcoin": "Bedankt! Je bestelling wordt verwerkt zodra de betaling is bevestigd.", "unconfirmed": "We konden je betaling niet bevestigen. Neem contact op als er is afgeschreven.", "success": "Bedankt! Je betaling is ontvangen.", "cancelled": "Kaartbetaling geannuleerd. Er is niets afgeschreven." },
  "pt": { "bitcoin": "Obrigado! A sua encomenda avança assim que o pagamento for confirmado.", "unconfirmed": "Não foi possível confirmar o seu pagamento. Se foi cobrado, contacte-nos.", "success": "Obrigado! O seu pagamento foi recebido.", "cancelled": "Pagamento com cartão cancelado. Nada foi cobrado." }
}
</i18n>
