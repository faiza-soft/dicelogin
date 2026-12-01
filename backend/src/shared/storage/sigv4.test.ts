import { describe, expect, it } from "vitest";
import { presignS3 } from "./sigv4.js";

describe("S3 presigned URLs (SigV4)", () => {
  it("matches the example in the AWS documentation", () => {
    // https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html — "Example"
    const url = presignS3(
      {
        endpoint: "https://s3.amazonaws.com",
        region: "us-east-1",
        bucket: "examplebucket",
        accessKeyId: "AKIAIOSFODNN7EXAMPLE",
        secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        pathStyle: false,
      },
      "GET",
      "test.txt",
      86400,
      new Date("2013-05-24T00:00:00Z"),
    );
    expect(url).toBe(
      "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
    );
  });

  it("uses path style for R2 / MinIO and keeps slashes in keys", () => {
    const url = presignS3(
      { endpoint: "https://acc.r2.cloudflarestorage.com", region: "auto", bucket: "dl", accessKeyId: "k", secretAccessKey: "s", pathStyle: true },
      "PUT",
      "snapshots/ws1/p1/s1.bin",
      600,
    );
    expect(url.startsWith("https://acc.r2.cloudflarestorage.com/dl/snapshots/ws1/p1/s1.bin?X-Amz-Algorithm=")).toBe(true);
  });
});
