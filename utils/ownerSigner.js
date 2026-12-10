// Signing as the shop owner, with a browser extension or a bunker. Browser only.
import { BunkerSigner, parseBunkerInput } from "nostr-tools/nip46";
import { generateSecretKey } from "nostr-tools/pure";

const BUNKER_KEY = "stock-bunker";

export const hasBunker = () => Boolean(localStorage.getItem(BUNKER_KEY));
export const forgetSavedBunker = () => localStorage.removeItem(BUNKER_KEY);

export const extensionSigner = async () => ({
  getPublicKey: () => window.nostr.getPublicKey(),
  signEvent: (event) => window.nostr.signEvent(event),
});

// NIP-46. The app key is kept so the signer recognises this device next time.
export const bunkerSigner = async (bunkerLink, pool) => {
  const saved = JSON.parse(localStorage.getItem(BUNKER_KEY) || "null");
  const pointer = saved?.pointer || (await parseBunkerInput(bunkerLink));
  if (!pointer) throw new Error("That isn't a bunker link.");
  const appKey = saved ? new Uint8Array(saved.appKey) : generateSecretKey();
  const signer = BunkerSigner.fromBunker(appKey, pointer, {
    pool,
    // some signers want the owner to approve this device in a web page
    onauth: (url) => window.open(url, "_blank", "noopener"),
  });
  if (!saved) {
    await signer.connect();
    localStorage.setItem(
      BUNKER_KEY,
      JSON.stringify({
        appKey: [...appKey],
        pointer: { ...pointer, secret: null },
      }),
    );
  }
  return signer;
};

export const withTimeout = (promise) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error("Your signer didn't answer. Is it online?")),
        60000,
      ),
    ),
  ]);
