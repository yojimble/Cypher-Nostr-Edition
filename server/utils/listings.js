// The shop's listings, read from its relays so prices never come from a browser.
import { decode } from "nostr-tools/nip19";
import { SimplePool } from "nostr-tools/pool";
import setup from "../../config/setup.json";

export const fetchListings = async () => {
  const pool = new SimplePool();
  try {
    return await pool.querySync(
      setup.relays,
      { kinds: [30402], authors: [decode(setup.nostradmin).data] },
      { maxWait: 6000 },
    );
  } finally {
    pool.close(setup.relays);
  }
};
