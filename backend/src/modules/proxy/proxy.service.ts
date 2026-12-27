import dns from "dns/promises";
import net from "net";
import nodeFetch from "node-fetch";
import { HttpsProxyAgent } from "https-proxy-agent";
import { SocksProxyAgent } from "socks-proxy-agent";
import { isPrivateAddress } from "../automation/webhook.service.js";
import { spamListsFor } from "./ipReputation.js";
import { ipApiOverSsh } from "./sshCheck.js";
import { CheckProxyRequest, CheckProxyResponse } from "./proxy.types.js";

const HOSTNAME_RE = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;

/**
 * The address the server will connect to — never one inside our own network: a proxy "check" of
 * 127.0.0.1:5432 or the database's address would let anyone signed in map the server's private ports.
 * The name is looked up once and that address is used, so it can't change between the check and the connection.
 */
export const proxyTarget = async (host: string, port: unknown): Promise<{ address: string } | { error: string }> => {
  const p = Number(port);
  if (!Number.isInteger(p) || p < 1 || p > 65535) return { error: "The port must be a number from 1 to 65535." };
  const name = String(host ?? "").trim().replace(/^\[|\]$/g, "");
  if (!net.isIP(name) && !HOSTNAME_RE.test(name)) return { error: "Enter the proxy's host name or IP address only." };
  const addrs = net.isIP(name) ? [name] : (await dns.lookup(name, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addrs.length) return { error: "The proxy's host name can't be found." };
  if (process.env.WEBHOOK_ALLOW_PRIVATE !== "1" && addrs.some(isPrivateAddress)) {
    return { error: "Private and local addresses can't be checked from the server. Check this proxy in the DiceLogin app." };
  }
  return { address: net.isIPv6(addrs[0]) ? `[${addrs[0]}]` : addrs[0] };
};

const IP_API_PATH = "/json/?fields=status,message,query,countryCode,regionName,city,isp,org,timezone,mobile,proxy,hosting";

export const checkProxyService = async (
  body: CheckProxyRequest
): Promise<CheckProxyResponse> => {
  const { type, host, port, username, password } = body;
  const target = await proxyTarget(host, port);
  if ("error" in target) return { success: false, error: target.error };

  try {
    const started = Date.now();
    let data: any;
    if (type === "ssh") {
      data = await ipApiOverSsh({ host: target.address, port: Number(port), username: username ?? null, password: password ?? null }, IP_API_PATH);
    } else {
      const auth = username && password ? `${encodeURIComponent(username)}:${encodeURIComponent(password)}@` : "";
      const agent: any =
        type === "socks5" || type === "socks4"
          ? new SocksProxyAgent(`${type}://${auth}${target.address}:${Number(port)}`)
          : new HttpsProxyAgent(`http://${auth}${target.address}:${Number(port)}`);
      const response = await nodeFetch(`http://ip-api.com${IP_API_PATH}`, { agent, timeout: 15000 } as any);
      data = await response.json();
    }
    const latencyMs = Date.now() - started;

    if (data.status === "success") {
      const spam = await spamListsFor(String(data.query ?? ""));
      return {
        success: true,
        ip:      data.query,
        country: data.countryCode?.toLowerCase(),
        region:  data.regionName?.toLowerCase(),
        city:    data.city?.toLowerCase(),
        isp:     data.isp || data.org || undefined,
        kind:    data.mobile ? "mobile" : data.hosting ? "datacenter" : "residential",
        timezone: data.timezone || undefined,
        latencyMs,
        spamLists: spam.listed,
        spamListsChecked: spam.checked,
        knownProxy: !!data.proxy,
      };
    }

    return { success: false, error: "IP check failed" };
  } catch (error: any) {
    return {
      success: false,
      error: error?.message || "Connection failed",
    };
  }
};