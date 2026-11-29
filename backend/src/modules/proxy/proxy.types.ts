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
  error?:   string;
}