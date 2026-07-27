const PACKAGES = [
  {
    id: "bronze",
    name: "Bronze",
    price: 1200,
    currency: "GBP",
    deposit_pct: 0.25,
    hours: 4,
    description: "Ceremony & reception essentials",
    includes: ["4 hrs coverage", "200 edited photos", "Online gallery"],
  },
  {
    id: "silver",
    name: "Silver",
    price: 1800,
    currency: "GBP",
    deposit_pct: 0.25,
    hours: 6,
    description: "Great for intimate weddings",
    includes: ["6 hrs coverage", "350 edited photos", "Engagement mini-shoot"],
  },
  {
    id: "gold",
    name: "Gold",
    price: 2400,
    currency: "GBP",
    deposit_pct: 0.25,
    hours: 8,
    featured: true,
    description: "Matt's most popular package",
    includes: ["8 hrs coverage", "Second shooter", "500 edited photos", "£100 album credit"],
  },
  {
    id: "platinum",
    name: "Platinum",
    price: 3200,
    currency: "GBP",
    deposit_pct: 0.25,
    hours: 12,
    description: "Full wedding story, start to finish",
    includes: ["Full day coverage", "Second shooter", "Engagement session", "Premium album"],
  },
  {
    id: "half-day",
    name: "Half Day",
    price: 1500,
    currency: "GBP",
    deposit_pct: 0.25,
    hours: 5,
    description: "Ceremony through first dance",
    includes: ["5 hrs coverage", "250 edited photos", "Online gallery"],
  },
  {
    id: "full-day",
    name: "Full Day",
    price: 3200,
    currency: "GBP",
    deposit_pct: 0.25,
    hours: 12,
    description: "Getting ready through party",
    includes: ["12 hrs coverage", "Second shooter", "600 edited photos", "Online gallery"],
  },
];

function getPackages() {
  return PACKAGES.map((pkg) => ({
    ...pkg,
    deposit: Math.round(pkg.price * pkg.deposit_pct),
    balance: pkg.price - Math.round(pkg.price * pkg.deposit_pct),
  }));
}

function getPackageById(id) {
  return getPackages().find((p) => p.id === id || p.name.toLowerCase() === String(id).toLowerCase());
}

function getPackageByName(name) {
  return getPackages().find((p) => p.name.toLowerCase() === String(name).toLowerCase());
}

module.exports = { PACKAGES, getPackages, getPackageById, getPackageByName };
