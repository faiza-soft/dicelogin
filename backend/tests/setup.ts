// সব test-এর আগে। আসল database / secret কখনো ব্যবহার হয় না:
//  - DATABASE_URL সবসময় TEST_DATABASE_URL (না থাকলে এমন ঠিকানা যেখানে কিছুই যায় না)
//  - JWT / encryption key test-এর নিজস্ব
process.env.NODE_ENV = "test";

const testDb = process.env.TEST_DATABASE_URL;
if (testDb && /sverals\.com/i.test(testDb)) {
  throw new Error("TEST_DATABASE_URL points at the real database. Use a separate test database.");
}
process.env.DATABASE_URL = testDb ?? "postgres://no-database-in-unit-tests:5432/none";

process.env.JWT_SECRET = "test-access-secret";
process.env.REFRESH_SECRET = "test-refresh-secret";
process.env.DATA_ENCRYPTION_KEY = "b9OoRk3iJ5fOQ8Wk6m0Xc1u2y3t4r5e6w7q8a9s0d1f="; // 32 byte, শুধু test
process.env.CLIENT_URL = "http://localhost:8000";
// Email যায় না — invite / OTP-র ক্ষেত্রে পাঠানো ব্যর্থ হওয়াটা app সামলায়
process.env.EMAIL_USER = "";
process.env.EMAIL_PASS = "";
