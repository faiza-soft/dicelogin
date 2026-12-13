"use client";

import { useEffect } from "react";
import { rememberReferral } from "@/lib/referral";

/** On every page: a ?ref= in the address is a referral link — remember it for the sign-up */
export default function ReferralCapture() {
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref) rememberReferral(ref);
  }, []);
  return null;
}
