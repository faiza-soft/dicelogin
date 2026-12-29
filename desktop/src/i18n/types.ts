/** a translation: text, or forms by Intl.PluralRules category for counts */
export type Entry = string | (Partial<Record<Intl.LDMLPluralRule, string>> & { other: string });
export type Dict = Record<string, Entry>;
