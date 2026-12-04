import { splitDeliveryStreet, taxStreet } from "../../../../lib/deliveryAddress";

const CENSUS_ADDRESS_API = "https://geocoding.geo.census.gov/geocoder/locations/address";

export async function POST(request) {
  let input;
  try {
    input = await request.json();
  } catch {
    return Response.json({ suggestions: [] }, { status: 400 });
  }
  const address = String(input?.address ?? "").trim();
  const city = String(input?.city ?? "").trim();
  const state = String(input?.state ?? "").trim().toUpperCase();
  const zip = String(input?.zip ?? "").trim();
  const zip5 = /^\d{5}(?:-\d{4})?$/.test(zip) ? zip.slice(0, 5) : "";
  if (!/^\d+[A-Za-z]?\s+\S/.test(address) || address.length > 100 || city.length > 60
    || (!zip5 && (!city || !/^[A-Z]{2}$/.test(state)))) {
    return Response.json({ suggestions: [] });
  }

  try {
    const params = new URLSearchParams({
      street: taxStreet(address), benchmark: "Public_AR_Current", format: "json",
    });
    if (zip5) params.set("zip", zip5);
    else {
      params.set("city", city);
      params.set("state", state);
    }
    const response = await fetch(`${CENSUS_ADDRESS_API}?${params}`, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return Response.json({ suggestions: [] }, { status: 503 });
    const data = await response.json();
    const { unit } = splitDeliveryStreet(address);
    const matches = Array.isArray(data.result?.addressMatches) ? data.result.addressMatches : [];
    const suggestions = [];
    for (const match of matches) {
      const street = match.matchedAddress?.split(",")[0]?.trim();
      const { city: matchedCity, state: matchedState, zip: matchedZip } = match.addressComponents ?? {};
      if (!street || !matchedCity || !/^[A-Z]{2}$/.test(matchedState ?? "") || !/^\d{5}$/.test(matchedZip ?? "")) continue;
      const suggestion = {
        address: unit ? `${street} #${unit}` : street,
        city: matchedCity,
        state: matchedState,
        zip: zip5 === matchedZip ? zip : matchedZip,
      };
      if (!suggestions.some((item) => Object.keys(suggestion).every((key) => item[key] === suggestion[key]))) {
        suggestions.push(suggestion);
      }
      if (suggestions.length === 4) break;
    }
    return Response.json({ suggestions });
  } catch {
    return Response.json({ suggestions: [] }, { status: 503 });
  }
}
