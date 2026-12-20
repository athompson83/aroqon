const countries = new Intl.DisplayNames(["en"], {
  type: "region",
  fallback: "none",
});
const states: Record<string, string> = Object.fromEntries(
  "AL:Alabama,AK:Alaska,AZ:Arizona,AR:Arkansas,CA:California,CO:Colorado,CT:Connecticut,DE:Delaware,DC:District of Columbia,FL:Florida,GA:Georgia,HI:Hawaii,ID:Idaho,IL:Illinois,IN:Indiana,IA:Iowa,KS:Kansas,KY:Kentucky,LA:Louisiana,ME:Maine,MD:Maryland,MA:Massachusetts,MI:Michigan,MN:Minnesota,MS:Mississippi,MO:Missouri,MT:Montana,NE:Nebraska,NV:Nevada,NH:New Hampshire,NJ:New Jersey,NM:New Mexico,NY:New York,NC:North Carolina,ND:North Dakota,OH:Ohio,OK:Oklahoma,OR:Oregon,PA:Pennsylvania,RI:Rhode Island,SC:South Carolina,SD:South Dakota,TN:Tennessee,TX:Texas,UT:Utah,VT:Vermont,VA:Virginia,WA:Washington,WV:West Virginia,WI:Wisconsin,WY:Wyoming"
    .split(",")
    .map((v) => v.split(":")),
);

export function countryName(country: string) {
  return countries.of(country) ?? country;
}

// Receive only the Vercel-supplied fields. Never fall back to an IP, city,
// browser location, body field, or a non-Vercel forwarding header.
export function geography(headers: Headers, explicitRegion: boolean) {
  const country = headers.get("x-vercel-ip-country") ?? "";
  if (
    !/^[A-Z]{2}$/.test(country) ||
    /^(XX|ZZ|EU|UN|QO)$/.test(country) ||
    !countries.of(country)
  )
    return null;
  const region = headers.get("x-vercel-ip-country-region") ?? "";
  return {
    country,
    region:
      explicitRegion &&
      /^[A-Z0-9]{1,3}$/.test(region) &&
      (country !== "US" || Object.hasOwn(states, region))
        ? region
        : null,
  };
}

export function regionName(country: string, region: string) {
  return country === "US" && Object.hasOwn(states, region)
    ? states[region]
    : countryName(country) + " (" + region + ")";
}

export function countBand(floor: number) {
  return (
    floor.toLocaleString("en-US") + "–" + (floor + 19).toLocaleString("en-US")
  );
}
