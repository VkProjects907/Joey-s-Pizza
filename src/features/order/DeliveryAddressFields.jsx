"use client";

import { useEffect, useState } from "react";

export default function DeliveryAddressFields({ value, onChange, locationButton, locationError }) {
  const { address, city, state, zip } = value;
  const [active, setActive] = useState(false);
  const [result, setResult] = useState(null);
  const canSearch = /^\d+[A-Za-z]?\s+\S.{2,}/.test(address.trim())
    && (/^\d{5}(?:-\d{4})?$/.test(zip.trim()) || (city.trim() && /^[A-Z]{2}$/i.test(state.trim())));
  const requestKey = JSON.stringify([address, city, state, zip]);
  const current = active && result?.key === requestKey ? result : null;

  useEffect(() => {
    if (!active || !canSearch) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/address-suggestions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address, city, state, zip }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, suggestions: data.suggestions || [], unavailable: !response.ok });
        }
      } catch {
        if (!controller.signal.aborted) setResult({ key: requestKey, suggestions: [], unavailable: true });
      }
    }, 550);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, address, canSearch, city, requestKey, state, zip]);

  function update(event) {
    const { name, value: input } = event.target;
    onChange({ [name]: name === "state" ? input.toUpperCase() : input });
    setActive(true);
  }

  return (
    <fieldset className="space-y-3 rounded-lg border border-stone-200 p-4">
      <legend className="px-1 font-semibold">Delivery address</legend>
      <p className="text-xs text-stone-600">Enter your street and ZIP to see address suggestions, or fill in the address yourself.</p>
      <label className="grid gap-1 text-sm">Street address
        <input className="input w-full" name="address" autoComplete="street-address" value={address} onChange={update} required minLength={5} maxLength={100} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">City
          <input className="input w-full" name="city" autoComplete="address-level2" value={city} onChange={update} required maxLength={60} />
        </label>
        <label className="grid gap-1 text-sm">State
          <input className="input w-full uppercase" name="state" autoComplete="address-level1" value={state} onChange={update} required maxLength={2} pattern="[A-Za-z]{2}" />
        </label>
        <label className="grid gap-1 text-sm">ZIP code
          <input className="input w-full" name="zip" autoComplete="postal-code" value={zip} onChange={update} required maxLength={10} />
        </label>
      </div>
      {locationButton}
      {locationError && <p role="status" className="text-xs text-red-700">{locationError}</p>}
      {active && canSearch && (
        <div aria-live="polite">
          {!current && <p className="text-xs text-stone-600">Looking for address matches…</p>}
          {current?.unavailable && <p className="text-xs text-stone-600">Address suggestions are unavailable. You can still enter your address manually.</p>}
          {current && !current.unavailable && current.suggestions.length === 0 && <p className="text-xs text-stone-600">No suggestions found. Check the address or continue with what you entered.</p>}
          {current?.suggestions.length > 0 && (
            <ul aria-label="Suggested delivery addresses" className="divide-y divide-stone-100 rounded-lg border border-stone-200 bg-white">
              {current.suggestions.map((suggestion) => (
                <li key={JSON.stringify(suggestion)}>
                  <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-amber-50 focus-visible:bg-amber-50" onClick={() => {
                    onChange(suggestion);
                    setActive(false);
                    setResult(null);
                  }}>
                    <span className="block font-semibold">{suggestion.address}</span>
                    <span className="text-stone-600">{suggestion.city}, {suggestion.state} {suggestion.zip}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </fieldset>
  );
}
