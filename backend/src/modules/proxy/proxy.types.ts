export type ProxyType = "http" | "https" | "socks5" | "socks4" | "ssh";

export interface CheckProxyRequest {
  type:      ProxyType;
  host:      string;
  port:      number;
  username?: string | null;
  password?: string | null;
}

export interface CheckProxyResponse {
  success:  boolean;
  ip?:      string;
  country?: string;
  region?:  string;
  city?:    string;
  isp?:     string;
  /** residential | datacenter | mobile */
  kind?:    string;
  timezone?: string;
  latencyMs?: number;
  /** spam lists that name the IP (empty: none of those that answered) */
  spamLists?: string[];
  /** how many spam lists answered (0: unknown) */
  spamListsChecked?: number;
  /** the IP is known as a proxy, VPN or Tor exit */
  knownProxy?: boolean;
  error?:   string;
}