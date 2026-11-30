import { Request, Response } from "express";
import { checkProxyService } from "./proxy.service.js";
import { CheckProxyRequest } from "./proxy.types.js";

export const checkProxy = async (req: Request, res: Response) => {
  try {
    const body = req.body as CheckProxyRequest;

    // validation
    if (!body.host || !body.port || !body.type) {
      return res.status(400).json({
        success: false,
        error:   "host, port, type required",
      });
    }

    const result = await checkProxyService(body);
    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error:   "Internal server error",
    });
  }
};