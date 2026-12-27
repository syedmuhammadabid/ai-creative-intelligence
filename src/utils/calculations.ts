import { Decimal } from "decimal.js";
export const ratio = (a: number, b: number, m = 1) =>
  b === 0 ? null : new Decimal(a).times(m).div(b).toNumber();
export const round = (value: number, digits: number) =>
  new Decimal(value).toDecimalPlaces(digits).toNumber();
