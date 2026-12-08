import type { Metadata } from "next";
import FaqSchema from "@/components/seo/FaqSchema";
import SoftwareApplicationSchema from "@/components/seo/SoftwareApplicationSchema";
import { SITE_URL } from "@/components/seo/site";
import { PLAN_POLICY } from "@/lib/planPolicy";
import { formatPlanPrice, getPlanPriceCents } from "@/lib/planPricing";

const TITLE = "Pricing: Local Lead Generation Plans from $0";
const DESCRIPTION =
  `Start free with ${PLAN_POLICY.free.liveSearchesPerMonth} live searches a month. Pro is ${formatPlanPrice(getPlanPriceCents("pro", "monthly"))}/mo or ${formatPlanPrice(getPlanPriceCents("pro", "annual"))}/year. Agency is ${formatPlanPrice(getPlanPriceCents("agency", "monthly"))}/mo or ${formatPlanPrice(getPlanPriceCents("agency", "annual"))}/year.`;
const OG_IMAGE =
  "/og?title=Simple+plans+that+scale+with+you&subtitle=Start+free.+Upgrade+when+the+deals+roll+in.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/pricing` },
  openGraph: {
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    url: `${SITE_URL}/pricing`,
    type: "website",
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: "LeadZipp pricing plans" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | LeadZipp`,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
};

/**
 * Copy mirrors the pricing page FAQ verbatim (PRICING_FAQS in
 * src/app/pricing/page.tsx) so the FAQPage rich result matches on-page
 * content. If that copy changes, update this list to match.
 */
const PRICING_FAQ = [
  {
    question: "Can I switch plans later?",
    answer:
      "Yes. You can upgrade or downgrade your plan at any time. Changes take effect at the start of your next billing cycle.",
  },
  {
    question: "When will I be charged?",
    answer:
      "New Pro and Agency subscriptions start when you pay at checkout. They renew at the end of each billing period until canceled. You can use the Free plan without a card.",
  },
  {
    question: "What payment methods do you accept?",
    answer:
      "All major credit and debit cards, processed by Stripe. Checkout is card only.",
  },
];

export default function PricingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <SoftwareApplicationSchema />
      <FaqSchema items={PRICING_FAQ} />
      {children}
    </>
  );
}
