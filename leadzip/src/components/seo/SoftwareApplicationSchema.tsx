import JsonLd from "./JsonLd";
import { SITE_NAME, SITE_URL } from "./site";
import { PLAN_POLICY } from "@/lib/planPolicy";
import { formatPlanPrice, getPlanPriceCents } from "@/lib/planPricing";

const proMonthly = getPlanPriceCents("pro", "monthly");
const proAnnual = getPlanPriceCents("pro", "annual");
const agencyMonthly = getPlanPriceCents("agency", "monthly");
const agencyAnnual = getPlanPriceCents("agency", "annual");

function recurringPrice(cents: number, unitText: "MONTH" | "YEAR") {
  const price = String(cents / 100);
  const priceCurrency = "USD";
  return {
    price,
    priceCurrency,
    priceSpecification: { "@type": "UnitPriceSpecification", price, priceCurrency, unitText },
  };
}

/**
 * SoftwareApplication schema with the current offers on the landing and pricing pages.
 */
const schema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${SITE_URL}/#software`,
  name: SITE_NAME,
  alternateName: ["LeadZip", "Lead Zipp"],
  applicationCategory: "BusinessApplication",
  applicationSubCategory: "Lead generation software",
  operatingSystem: "Web",
  url: SITE_URL,
  brand: { "@id": `${SITE_URL}/#organization` },
  description:
    "Type a ZIP code and get a scored list of real local businesses from live listing data, with phones, websites, and business contact emails, ready to export to CSV, PDF, or your CRM.",
  featureList: [
    "Local business search by ZIP code, city, category, and radius",
    "Opportunity scoring from 0 to 100",
    "Business phone, website, rating, and review data",
    "Business contact email finder",
    "CSV, PDF, HubSpot, Pipedrive, and GoHighLevel export",
  ],
  offers: [
    {
      "@type": "Offer",
      name: "Free",
      price: "0",
      priceCurrency: "USD",
      description:
        `Free forever. ${PLAN_POLICY.free.liveSearchesPerMonth} live searches per month against real data, no credit card required.`,
    },
    {
      "@type": "Offer",
      name: "Pro (monthly)",
      description:
        "100 new live territory searches and 100 business-email credits per month, bulk ZIP search, full CSV export, and CRM push.",
      ...recurringPrice(proMonthly, "MONTH"),
    },
    {
      "@type": "Offer",
      name: "Pro (annual)",
      description: `Pro billed at ${formatPlanPrice(proAnnual)} per year.`,
      ...recurringPrice(proAnnual, "YEAR"),
    },
    {
      "@type": "Offer",
      name: "Agency (monthly)",
      description:
        "Everything in Pro plus 300 pooled live searches, 500 pooled email credits, 10,000 saved leads, five seats, and API access.",
      ...recurringPrice(agencyMonthly, "MONTH"),
    },
    {
      "@type": "Offer",
      name: "Agency (annual)",
      description: `Agency billed at ${formatPlanPrice(agencyAnnual)} per year.`,
      ...recurringPrice(agencyAnnual, "YEAR"),
    },
  ],
};

export default function SoftwareApplicationSchema() {
  return <JsonLd data={schema} />;
}
