import nodeFetch from "node-fetch";
import { HttpsProxyAgent } from "https-proxy-agent";
import { SocksProxyAgent } from "socks-proxy-agent";
import { CheckProxyRequest, CheckProxyResponse } from "./proxy.types.js";

export const checkProxyService = async (
  body: CheckProxyRequest
): Promise<CheckProxyResponse> => {
  const { type, host, port, username, password } = body;

  try {
    const auth = username && password ? `${encodeURIComponent(username)}:${encodeURIComponent(password)}@` : "";
    let agent: any;

    if (type === "socks5" || type === "socks4") {
      agent = new SocksProxyAgent(`${type}://${auth}${host}:${port}`);
    } else {
      agent = new HttpsProxyAgent(`http://${auth}${host}:${port}`);
    }

    const started = Date.now();
    const response = await nodeFetch("http://ip-api.com/json/?fields=status,message,query,countryCode,regionName,city,isp,org,timezone,mobile,hosting", {
      agent,
      timeout: 15000,
    } as any);
    const latencyMs = Date.now() - started;

    const data = await response.json() as any;

    if (data.status === "success") {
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