/** Estimate only. Not a measured pump price or a compliance claim. */
export const PETROL_INR_PER_LITRE = 105;

export const LEADERBOARD_SORTS = ['fuel', 'co2', 'cost', 'rides', 'rating'];

function numberOr(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function round(value, places) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function blankPerson(ride, profile, organizationName) {
  return {
    id: ride.driver_id,
    name: profile?.full_name?.trim() || 'Commuter',
    organizationId: ride.organization_id,
    organizationName,
    ridesOffered: 0,
    ridesCompleted: 0,
    ratingAvg: numberOr(profile?.rating_avg),
    ratingCount: numberOr(profile?.rating_count),
    netFuelSavedLitres: 0,
    netAvoidedCo2eKg: 0,
    costSavedInr: 0,
  };
}

function blankOrganization(id, name) {
  return {
    id,
    name: name || 'Organization',
    ridesOffered: 0,
    ridesCompleted: 0,
    ratingAvg: null,
    ratingCount: 0,
    netFuelSavedLitres: 0,
    netAvoidedCo2eKg: 0,
    costSavedInr: 0,
  };
}

function addImpact(target, impact) {
  const fuel = numberOr(impact?.net_fuel_saved_litres);
  const co2 = numberOr(impact?.net_avoided_co2e_kg);
  target.netFuelSavedLitres += fuel;
  target.netAvoidedCo2eKg += co2;
  target.costSavedInr += fuel * PETROL_INR_PER_LITRE;
}

function sortValue(row, sort) {
  if (sort === 'co2') return row.netAvoidedCo2eKg;
  if (sort === 'cost') return row.costSavedInr;
  if (sort === 'rides') return row.ridesOffered;
  if (sort === 'rating') return row.ratingCount > 0 ? row.ratingAvg : -1;
  return row.netFuelSavedLitres;
}

function rankRows(rows, sort, limit) {
  return [...rows]
    .sort(
      (a, b) =>
        sortValue(b, sort) - sortValue(a, sort) ||
        String(a.name).localeCompare(String(b.name)) ||
        String(a.id).localeCompare(String(b.id)),
    )
    .slice(0, limit)
    .map((row, index) => ({
      ...row,
      rank: index + 1,
      netFuelSavedLitres: round(row.netFuelSavedLitres, 3),
      netAvoidedCo2eKg: round(row.netAvoidedCo2eKg, 3),
      costSavedInr: round(row.costSavedInr, 2),
      ratingAvg: row.ratingCount > 0 ? round(row.ratingAvg, 2) : null,
    }));
}

/**
 * Ranks drivers by the rides they offered and the estimated savings on the
 * completed shared trips among them. Organization rows are omitted when the
 * caller already scoped the data to one organization.
 */
export function buildLeaderboard({
  rides = [],
  impacts = [],
  profiles = [],
  organizations = [],
  sort = 'fuel',
  organizationId = null,
  limit = 25,
} = {}) {
  const chosenSort = LEADERBOARD_SORTS.includes(sort) ? sort : 'fuel';
  const impactByRide = new Map(
    impacts.filter((row) => row?.ride_id).map((row) => [row.ride_id, row]),
  );
  const profileById = new Map(profiles.filter((row) => row?.id).map((row) => [row.id, row]));
  const organizationName = new Map(
    organizations.filter((row) => row?.id).map((row) => [row.id, row.name]),
  );
  const people = new Map();
  const orgs = new Map();

  for (const ride of rides) {
    if (!ride?.driver_id || !ride.organization_id || ride.status === 'cancelled') continue;
    if (organizationId && ride.organization_id !== organizationId) continue;

    const profile = profileById.get(ride.driver_id);
    const person =
      people.get(ride.driver_id) ??
      blankPerson(ride, profile, organizationName.get(ride.organization_id) || 'Organization');
    const organization =
      orgs.get(ride.organization_id) ??
      blankOrganization(ride.organization_id, organizationName.get(ride.organization_id));

    person.ridesOffered += 1;
    organization.ridesOffered += 1;
    if (ride.status === 'completed') {
      person.ridesCompleted += 1;
      organization.ridesCompleted += 1;
      const impact = impactByRide.get(ride.id);
      if (impact) {
        addImpact(person, impact);
        addImpact(organization, impact);
      }
    }
    people.set(ride.driver_id, person);
    orgs.set(ride.organization_id, organization);
  }

  for (const organization of orgs.values()) {
    const members = [...people.values()].filter(
      (person) => person.organizationId === organization.id && person.ratingCount > 0,
    );
    const weight = members.reduce((sum, person) => sum + person.ratingCount, 0);
    organization.ratingCount = weight;
    organization.ratingAvg = weight
      ? members.reduce((sum, person) => sum + person.ratingAvg * person.ratingCount, 0) / weight
      : null;
  }

  const commuters = [...people.values()];
  const summarySource = organizationId
    ? commuters
    : [...orgs.values()];
  const summary = summarySource.reduce(
    (total, row) => {
      total.ridesOffered += row.ridesOffered;
      total.ridesCompleted += row.ridesCompleted;
      total.netFuelSavedLitres += row.netFuelSavedLitres;
      total.netAvoidedCo2eKg += row.netAvoidedCo2eKg;
      total.costSavedInr += row.costSavedInr;
      return total;
    },
    {
      ridesOffered: 0,
      ridesCompleted: 0,
      netFuelSavedLitres: 0,
      netAvoidedCo2eKg: 0,
      costSavedInr: 0,
    },
  );

  return {
    sort: chosenSort,
    summary: {
      ridesOffered: summary.ridesOffered,
      ridesCompleted: summary.ridesCompleted,
      netFuelSavedLitres: round(summary.netFuelSavedLitres, 3),
      netAvoidedCo2eKg: round(summary.netAvoidedCo2eKg, 3),
      costSavedInr: round(summary.costSavedInr, 2),
    },
    organizations: organizationId ? [] : rankRows([...orgs.values()], chosenSort, limit),
    commuters: rankRows(commuters, chosenSort, limit),
  };
}
