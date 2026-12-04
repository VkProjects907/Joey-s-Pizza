import { taxStreet } from "./deliveryAddress";

const OLYMPUS_ADDRESS_API = "https://api.olympus.new-odyssey.com/v1/sales-tax/rates/address";
const CALIFORNIA_ADDRESS_API = "https://services.maps.cdtfa.ca.gov/api/taxrate/GetRateByAddress";
const BUSINESS_STATE = "CA";

export function validTaxDestination({ city, state, zip }) {
  return city.length >= 2 && city.length <= 60 && /^[A-Z]{2}$/.test(state) && /^\d{5}(?:-\d{4})?$/.test(zip);
}

export function totalWithSalesTax(subtotalCents, priorityFeeCents, rate) {
  const taxableCents = subtotalCents + priorityFeeCents;
  const taxCents = Math.round(taxableCents * rate);
  return { taxCents, totalCents: taxableCents + taxCents };
}

async function fetchRate(url, params, headers = {}) {
  let response;
  try {
    response = await fetch(`${url}?${new URLSearchParams(params)}`, {
      headers: { Accept: "application/json", ...headers },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });
  } catch {
    throw new Error("The tax service is temporarily unavailable. Try again.");
  }
  if (response.status === 400) throw new Error("Check the delivery street, city, state, and ZIP code.");
  if (!response.ok) throw new Error("The tax service is temporarily unavailable. Try again.");
  return response.json();
}

export async function lookupSalesTax({ street, city, state, zip }) {
  const lookupStreet = taxStreet(street);
  let rate;
  if (state === BUSINESS_STATE) {
    const result = await fetchRate(CALIFORNIA_ADDRESS_API, { address: lookupStreet, city, zip: zip.slice(0, 5) });
    if (result.geocodeInfo?.confidence !== "High" || result.taxRateInfo?.length !== 1) {
      throw new Error("We couldn’t match this California delivery address to one tax rate. Check the street address and ZIP code.");
    }
    rate = result.taxRateInfo[0]?.rate;
  } else {
    const key = process.env.OLYMPUS_SALES_TAX_API_KEY;
    const result = await fetchRate(OLYMPUS_ADDRESS_API, { street: lookupStreet, state, zip }, key ? { "X-API-Key": key } : {});
    const data = result?.data;
    if (data?.status === "unsupported") throw new Error("This demo does not have a tax rate for that delivery state.");
    if (data?.status !== "matched" || data.state?.code !== state) {
      throw new Error("The delivery address did not match one tax jurisdiction. Check the street address and ZIP code.");
    }
    rate = data.combined_rates?.general_interstate;
  }
  if (!Number.isFinite(rate) || rate < 0 || rate > 1) throw new Error("The tax provider did not return a usable rate.");
  return { rate, location: [city, state, zip].join(", ") };
}
