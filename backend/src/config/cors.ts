import cors from "cors";

export const corsOptions = cors({
  origin: "http://localhost:8000",
  credentials: true,
});