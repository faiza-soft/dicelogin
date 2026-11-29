declare module 'playwright-stealth' {
  import { Page } from 'playwright';
  export function withStealth(page: Page): Promise<void>;
}