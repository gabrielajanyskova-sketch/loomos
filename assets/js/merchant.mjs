/**
 * Shipping and return facts for schema.org Offers (Google merchant listings), shared by
 * the build (scripts/seo.mjs) and the live offer on product pages (src/server/product-schema.js).
 * Values follow pricing.mjs and the terms (obchodni-podminky.html): dispatch usually within
 * 5 working days, 14 days to withdraw, the buyer pays for sending goods back, personalised
 * goods cannot be returned without reason (§ 1837 OZ).
 */
import { FREE_SHIPPING_FROM, SHIPPING } from "./pricing.mjs";

/** Cheapest paid delivery (pickup point); free from FREE_SHIPPING_FROM. */
const cheapestDelivery = Math.min(
  ...Object.values(SHIPPING)
    .map((s) => s.price)
    .filter((price) => price > 0),
);

const days = (minValue, maxValue) => ({
  "@type": "QuantitativeValue",
  minValue,
  maxValue,
  unitCode: "DAY",
});

/** OfferShippingDetails for an offer of the given price (CZK). */
export function shippingDetails(price) {
  return {
    "@type": "OfferShippingDetails",
    shippingRate: {
      "@type": "MonetaryAmount",
      value: price >= FREE_SHIPPING_FROM ? 0 : cheapestDelivery,
      currency: "CZK",
    },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "CZ" },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: days(0, 5),
      transitTime: days(1, 3),
    },
  };
}

/** MerchantReturnPolicy; personalised goods are not returnable without reason. */
export function returnPolicy(personalised = false) {
  return personalised
    ? {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "CZ",
        returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
      }
    : {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "CZ",
        returnPolicyCountry: "CZ",
        returnPolicyCategory:
          "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 14,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
      };
}
