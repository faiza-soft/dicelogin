import { describe, expect, it } from "vitest";
import { parseProxyList } from "./savedProxy.parse.js";

describe("parseProxyList", () => {
  it("reads every supported line format", () => {
    const { proxies, errors } = parseProxyList(
      [
        "1.2.3.4:8080",
        "proxy.example.com:3128:alice:p:w", // password with ":"
        "bob:secret@5.6.7.8:1080",
        "socks5://carol:pw@socks.example.com:1080",
        "https,9.9.9.9,443,,,Office",
      ].join("\n"),
      "http",
    );
    expect(errors).toEqual([]);
    expect(proxies).toEqual([
      { type: "http", host: "1.2.3.4", port: 8080, username: null, password: null, name: "" },
      { type: "http", host: "proxy.example.com", port: 3128, username: "alice", password: "p:w", name: "" },
      { type: "http", host: "5.6.7.8", port: 1080, username: "bob", password: "secret", name: "" },
      { type: "socks5", host: "socks.example.com", port: 1080, username: "carol", password: "pw", name: "" },
      { type: "https", host: "9.9.9.9", port: 443, username: null, password: null, name: "Office" },
    ]);
  });

  it("uses the chosen default protocol for lines without a scheme", () => {
    expect(parseProxyList("1.2.3.4:1080", "socks5").proxies[0].type).toBe("socks5");
  });

  it("skips blank lines, comments and the CSV header", () => {
    const { proxies, errors } = parseProxyList("type,host,port,username,password\n\n# note\nhttp,1.1.1.1,80", "http");
    expect(errors).toEqual([]);
    expect(proxies).toHaveLength(1);
  });

  it("reports bad lines with their line number and keeps the good ones", () => {
    const { proxies, errors } = parseProxyList("1.2.3.4:8080\nnot a proxy\n10.0.0.1:99999\nftp://x.com:21", "http");
    expect(proxies).toHaveLength(1);
    expect(errors.map((e) => e.line)).toEqual([2, 3, 4]);
    expect(errors[1].reason).toBe("Invalid port");
    expect(errors[2].reason).toMatch(/Unknown type/);
  });

  it("does not crash on a broken percent-escape in credentials", () => {
    expect(parseProxyList("us%er:p%ZZ@1.2.3.4:80", "http").proxies[0]).toMatchObject({ username: "us%er", password: "p%ZZ" });
  });
});
