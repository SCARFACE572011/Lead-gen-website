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
    "Find local businesses by ZIP code or city, review available websites and contact details, and save prospects for follow-up.",
  featureList: [
    "Local business search by ZIP code, city, category, and radius",
    "Website checks for listed sites",
    "Available business phone numbers and website links",
    "Domain-based email lookup with confidence levels",
    "CSV, PDF, HubSpot, Pipedrive, and GoHighLevel export",
  ],
  offers: [
    {
      "@type": "Offer",
      name: "Free",
      price: "0",
      priceCurrency: "USD",
      description:
        `${PLAN_POLICY.free.liveSearchesPerMonth} new territory searches per month and ${PLAN_POLICY.free.savedLeads} saved leads. No credit card required.`,
    },
    {
      "@type": "Offer",
      name: "Pro (monthly)",
      description:
        `${PLAN_POLICY.pro.liveSearchesPerMonth} new territory searches and ${PLAN_POLICY.pro.includedEmailCredits} business email credits per month, bulk ZIP search, full CSV export and CRM push.`,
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
        `${PLAN_POLICY.agency.liveSearchesPerMonth} pooled territory searches and ${PLAN_POLICY.agency.includedEmailCredits} pooled email credits per month, ${PLAN_POLICY.agency.savedLeads.toLocaleString("en-US")} saved leads, ${PLAN_POLICY.agency.teamSeats} seats and API access.`,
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
