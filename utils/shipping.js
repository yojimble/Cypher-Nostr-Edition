// Shipping rules from config/setup.json ("shipping"). Kept free of Vue so the
// same sums can be run on a server to check a total before charging a card.

const ISO_CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );

const zonesOf = (config) => config?.shipping?.zones || [];

export const shippingEnabled = (config) =>
  Boolean(config?.shipping?.enabled) && zonesOf(config).length > 0;

// a zone naming the country wins over the "*" (everywhere else) zone
export const findZone = (config, code) => {
  if (!code) return null;
  const zones = zonesOf(config);
  return (
    zones.find((zone) => zone.countries?.includes(code)) ||
    zones.find((zone) => zone.countries?.includes("*")) ||
    null
  );
};

// Cost for one order, or null when there is no price for it (no country chosen,
// or a country we don't ship to). A zone has either a flat "price" or
// "brackets" by order value, and optionally "freeOver".
export const shippingCost = (config, code, subtotal) => {
  const zone = findZone(config, code);
  if (!zone) return null;
  if (zone.freeOver != null && subtotal >= zone.freeOver) return 0;
  if (!zone.brackets?.length) return Number(zone.price || 0);

  const sorted = [...zone.brackets].sort(
    (a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity),
  );
  const bracket = sorted.find((b) => subtotal <= (b.upTo ?? Infinity));
  // an order above the top bracket pays the top bracket's price
  return Number((bracket || sorted[sorted.length - 1]).price || 0);
};

export const countryName = (code, locale = "en") => {
  if (!/^[A-Z]{2}$/.test(code || "")) return code || "";
  return new Intl.DisplayNames([locale], { type: "region" }).of(code);
};

export const countryOptions = (config, locale = "en") =>
  ISO_CODES.filter((code) => findZone(config, code))
    .map((code) => ({ code, name: countryName(code, locale) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
