/** 2900 → "$29", 2320 → "$23.20" */
export const formatMoney = (cents: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);

export type ApiPlan = {
  id: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  profileLimit: number;
  memberLimit: number;
  /** add-ons: packs of `addonProfileStep` profiles at `addonProfilePrice` cents a month; one member at `addonMemberPrice` */
  addonProfileStep: number;
  addonProfilePrice: number;
  addonMemberPrice: number;
  features: string[];
  highlight: boolean;
};
