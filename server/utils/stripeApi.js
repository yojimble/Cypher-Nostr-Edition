// The few Stripe calls the shop makes, with the secret key from the environment.
export const stripeApi = async (path, { body, idempotencyKey } = {}) => {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body,
  });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(`Stripe: ${json.error?.message || response.status}`);
  }
  return json;
};
