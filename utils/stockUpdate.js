// Lowering stock after a sale: reads the owner's listings and publishes each one
// again with a new count, signed by the owner. Browser only.
import { stockOf, withStock } from "./stock";
import { withTimeout } from "./ownerSigner";

export const stockUpdater = ({ pool, relays, owner, wanted }) => {
  // listings already lowered on this visit, so a retry doesn't lower them twice
  const updated = new Map();

  // the newest version of one listing across every relay
  const latest = async (d) => {
    const events = await pool.querySync(
      relays,
      { kinds: [30402], authors: [owner], "#d": [d] },
      { maxWait: 6000 },
    );
    return events.sort((a, b) => b.created_at - a.created_at)[0];
  };

  const load = () =>
    Promise.all(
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

  // true when every item had a count to lower
  const publish = async (signer) => {
    // read again so an edit made since the page opened isn't undone
    const waiting = (await load()).filter((r) => !updated.has(r.d));
    for (const row of waiting.filter((r) => r.next !== null)) {
      const signed = await withTimeout(
        signer.signEvent(withStock(row.listing, row.next)),
      );
      const results = await Promise.allSettled(pool.publish(relays, signed));
      if (!results.some((r) => r.status === "fulfilled")) {
        throw new Error(`No relay accepted the update for ${row.title}.`);
      }
      updated.set(row.d, row);
    }
    return waiting.every((r) => r.next !== null);
  };

  return { load, publish, isUpdated: (d) => updated.has(d) };
};
