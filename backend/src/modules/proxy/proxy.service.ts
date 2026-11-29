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

    const response = await nodeFetch("http://ip-api.com/json/", {
      agent,
    } as any);

    const data = await response.json() as any;

    if (data.status === "success") {
      return {
        success: true,
        ip:      data.query,
        country: data.countryCode?.toLowerCase(),
        region:  data.regionName?.toLowerCase(),
        city:    data.city?.toLowerCase(),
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