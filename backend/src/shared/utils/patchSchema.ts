import { z } from "zod";

/**
 * The schema for a change (PATCH): every field optional, and without defaults — zod's own .partial() still
 * fills a missing field with its default, so "turn it off" would also reset the fields it didn't send.
 */
export const patchSchema = <S extends z.ZodRawShape>(schema: z.ZodObject<S>) => {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => [key, field instanceof z.ZodDefault ? field.unwrap() : field]),
  ) as S;
  return schema.extend(shape).partial();
};
