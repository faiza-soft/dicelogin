import type { Metadata } from "next";
import Picture from "@/components/site/Picture";
import { PageHero } from "@/components/site/Section";
import FingerprintCheck from "@/features/site/FingerprintCheck";

export const metadata: Metadata = {
  title: "Browser fingerprint check — free test",
  description:
    "Free test: see what websites can read about your browser — IP, time zone, languages, Client Hints, screen, WebRTC leaks and more.",
};

export default function CheckPage() {
  return (
    <>
      <PageHero
        eyebrow="Free tool"
        title="What sites see about your browser"
        text="Open this page inside a DiceLogin profile to check that its IP, time zone, language and device details agree with each other."
      />
      <section className="site-container pt-12">
        <Picture src="/images/check.jpg" alt="" width={1568} height={672} priority className="mx-auto max-w-4xl" />
      </section>
      <section className="site-container max-w-4xl py-12">
        <FingerprintCheck />
        <p className="mt-8 text-xs text-muted-foreground">
          Everything is read in your browser. To show where your IP is, the address is looked up with ipwho.is; WebRTC is
          checked with a public STUN server. Nothing is stored.
        </p>
      </section>
    </>
  );
}
