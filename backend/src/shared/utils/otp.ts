import crypto from "crypto";

export const generateOTP = () => crypto.randomInt(100000, 1000000).toString();
