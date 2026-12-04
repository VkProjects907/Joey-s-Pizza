const SUFFIXES = {
  alley: "Aly", avenue: "Ave", boulevard: "Blvd", circle: "Cir", court: "Ct",
  drive: "Dr", highway: "Hwy", lane: "Ln", parkway: "Pkwy", place: "Pl",
  road: "Rd", street: "St", terrace: "Ter", trail: "Trl", way: "Way",
};

export function splitDeliveryStreet(value) {
  const match = String(value ?? "").trim().replace(/\s+/g, " ").match(/^(.*?)(?:,?\s+(?:apt\.?|unit|suite|ste\.?)\s+|\s*#\s*)([A-Za-z0-9-]+)$/i);
  return match ? { street: match[1].trim(), unit: match[2] } : { street: String(value ?? "").trim().replace(/\s+/g, " "), unit: "" };
}

export function taxStreet(value) {
  const { street } = splitDeliveryStreet(value);
  return street.replace(/\b([a-z]+)\.?(?=(?:\s+(?:N|S|E|W|NE|NW|SE|SW))?$)/i,
    (part, word) => SUFFIXES[word.toLowerCase()] ?? part);
}
