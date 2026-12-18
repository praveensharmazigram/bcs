// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
/**
 * v0.17: major cities and the state and country they belong to. A plain reference list (like data/geo.json),
 * used to tell a city from an area name ("Bandra (East)", "Powai") in a card's address and to fill the state.
 * Older names point to the city's current name. Extend freely.
 */
export interface CityInfo { city: string; state: string; country: string }

const IN: [string, string, string[]?][] = [
  ['Mumbai', 'Maharashtra', ['bombay']], ['Navi Mumbai', 'Maharashtra'], ['Pune', 'Maharashtra', ['poona']], ['Thane', 'Maharashtra'], ['Nagpur', 'Maharashtra'],
  ['Nashik', 'Maharashtra'], ['Aurangabad', 'Maharashtra'], ['Bengaluru', 'Karnataka', ['bangalore']], ['Mysuru', 'Karnataka', ['mysore']],
  ['Mangaluru', 'Karnataka', ['mangalore']], ['Chennai', 'Tamil Nadu', ['madras']], ['Coimbatore', 'Tamil Nadu'], ['Madurai', 'Tamil Nadu'],
  ['Karur', 'Tamil Nadu'], ['Hyderabad', 'Telangana'], ['Secunderabad', 'Telangana'], ['Visakhapatnam', 'Andhra Pradesh', ['vizag']],
  ['Vijayawada', 'Andhra Pradesh'], ['Kochi', 'Kerala', ['cochin', 'ernakulam']], ['Thiruvananthapuram', 'Kerala', ['trivandrum']],
  ['Kozhikode', 'Kerala', ['calicut']], ['Thrissur', 'Kerala'], ['Kolkata', 'West Bengal', ['calcutta']], ['New Delhi', 'Delhi', ['delhi']],
  ['Gurugram', 'Haryana', ['gurgaon']], ['Faridabad', 'Haryana'], ['Noida', 'Uttar Pradesh'], ['Greater Noida', 'Uttar Pradesh'],
  ['Ghaziabad', 'Uttar Pradesh'], ['Lucknow', 'Uttar Pradesh'], ['Kanpur', 'Uttar Pradesh'], ['Varanasi', 'Uttar Pradesh'],
  ['Ahmedabad', 'Gujarat'], ['Surat', 'Gujarat'], ['Vadodara', 'Gujarat', ['baroda']], ['Rajkot', 'Gujarat'], ['Gandhinagar', 'Gujarat'],
  ['Morbi', 'Gujarat'], ['Jaipur', 'Rajasthan'], ['Udaipur', 'Rajasthan'], ['Jodhpur', 'Rajasthan'], ['Kota', 'Rajasthan'],
  ['Indore', 'Madhya Pradesh'], ['Bhopal', 'Madhya Pradesh'], ['Chandigarh', 'Chandigarh'], ['Ludhiana', 'Punjab'], ['Amritsar', 'Punjab'],
  ['Mohali', 'Punjab'], ['Patna', 'Bihar'], ['Ranchi', 'Jharkhand'], ['Bhubaneswar', 'Odisha'], ['Guwahati', 'Assam'],
  ['Dehradun', 'Uttarakhand'], ['Raipur', 'Chhattisgarh'], ['Panaji', 'Goa'], ['Margao', 'Goa']
];
const OTHER: [string, string, string, string[]?][] = [
  ['Kathmandu', 'Bagmati', 'Nepal'], ['Kuala Lumpur', 'Kuala Lumpur', 'Malaysia'], ['Singapore', '', 'Singapore'],
  ['Dubai', 'Dubai', 'United Arab Emirates'], ['Abu Dhabi', 'Abu Dhabi', 'United Arab Emirates'], ['Colombo', 'Western', 'Sri Lanka'],
  ['Dhaka', 'Dhaka', 'Bangladesh'], ['London', 'England', 'United Kingdom'], ['New York', 'New York', 'United States']
];

const key = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

export const CITIES: Map<string, CityInfo> = (() => {
  const m = new Map<string, CityInfo>();
  for (const [city, state, alt] of IN) for (const k of [city, ...(alt ?? [])]) m.set(key(k), { city, state, country: 'India' });
  for (const [city, state, country, alt] of OTHER) for (const k of [city, ...(alt ?? [])]) m.set(key(k), { city, state, country });
  return m;
})();

/** the city a name means ("Bangalore" -> Bengaluru, Karnataka, India), if it is in the list */
export function cityInfo(name?: string): CityInfo | undefined {
  return name ? CITIES.get(key(name)) : undefined;
}

/** the last known city named in an address line, if any */
export function cityInText(text?: string): CityInfo | undefined {
  const hay = ' ' + key(text ?? '') + ' ';
  let best: { at: number; info: CityInfo } | undefined;
  for (const [k, info] of CITIES) {
    const at = hay.lastIndexOf(' ' + k + ' ');
    if (at >= 0 && (!best || at > best.at || (at === best.at && k.length > key(best.info.city).length))) best = { at, info };
  }
  return best?.info;
}
