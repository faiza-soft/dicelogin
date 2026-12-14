import { cryptomus } from "./cryptomus.js";
import type { GatewayDriver } from "./types.js";

/** Every gateway DiceLogin can use. A new one: write its driver and add it here. */
export const DRIVERS: GatewayDriver[] = [cryptomus];

export const driverOf = (id: string) => DRIVERS.find((d) => d.id === id) ?? null;

export * from "./types.js";
