
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../app/generated/prisma/client";
import { hashPassword } from "../lib/auth/password";

const connectionString = process.env.DATABASE_URL;
const demoPassword = process.env.DEMO_DRIVER_PASSWORD;

if (!connectionString) {
  throw new Error("DATABASE_URL .env dosyasında bulunamadı.");
}

if (!demoPassword || demoPassword.length < 12) {
  throw new Error(
    "DEMO_DRIVER_PASSWORD tanımlanmalı ve en az 12 karakter olmalı."
  );
}

const driverPassword: string = demoPassword;

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const categories = [
  {
    name: "Premium SUV",
    description: "Premium luxury SUV vehicles",
    passengerCapacity: 6,
    luggageCapacity: 4,
  },
  {
    name: "Luxury SUV",
    description: "Luxury full-size SUV vehicles",
    passengerCapacity: 6,
    luggageCapacity: 4,
  },
  {
    name: "Full-Size SUV",
    description: "Spacious full-size SUV vehicles",
    passengerCapacity: 6,
    luggageCapacity: 5,
  },
  {
    name: "Executive Sedan",
    description: "Executive luxury sedan vehicles",
    passengerCapacity: 3,
    luggageCapacity: 3,
  },
  {
    name: "Executive Van",
    description: "Executive passenger van vehicles",
    passengerCapacity: 12,
    luggageCapacity: 10,
  },
];

const vehicles = [
  {
    brand: "Cadillac",
    model: "Escalade",
    year: 2024,
    licensePlate: "DEMO001",
    color: "Black",
    categoryName: "Premium SUV",
    passengerCapacity: 6,
    luggageCapacity: 4,
    rateCents: 400,
  },
  {
    brand: "Lincoln",
    model: "Navigator",
    year: 2024,
    licensePlate: "DEMO002",
    color: "Black",
    categoryName: "Luxury SUV",
    passengerCapacity: 6,
    luggageCapacity: 4,
    rateCents: 350,
  },
  {
    brand: "Chevrolet",
    model: "Suburban",
    year: 2023,
    licensePlate: "DEMO003",
    color: "Black",
    categoryName: "Full-Size SUV",
    passengerCapacity: 6,
    luggageCapacity: 5,
    rateCents: 300,
  },
  {
    brand: "GMC",
    model: "Yukon",
    year: 2024,
    licensePlate: "DEMO004",
    color: "Black",
    categoryName: "Full-Size SUV",
    passengerCapacity: 6,
    luggageCapacity: 5,
    rateCents: 280,
  },
  {
    brand: "Mercedes-Benz",
    model: "E-Class",
    year: 2024,
    licensePlate: "DEMO005",
    color: "Black",
    categoryName: "Executive Sedan",
    passengerCapacity: 3,
    luggageCapacity: 3,
    rateCents: 450,
  },
  {
    brand: "Mercedes-Benz",
    model: "Sprinter",
    year: 2023,
    licensePlate: "DEMO006",
    color: "Black",
    categoryName: "Executive Van",
    passengerCapacity: 12,
    luggageCapacity: 10,
    rateCents: 800,
  },
];

const drivers = [
  {
    firstName: "Liam",
    lastName: "Carter",
    phone: "+14165550101",
    email: "liam.carter@drivers.example",
  },
  {
    firstName: "Noah",
    lastName: "Bennett",
    phone: "+14165550102",
    email: "noah.bennett@drivers.example",
  },
  {
    firstName: "Ethan",
    lastName: "Brooks",
    phone: "+14165550103",
    email: "ethan.brooks@drivers.example",
  },
  {
    firstName: "Lucas",
    lastName: "Morgan",
    phone: "+14165550104",
    email: "lucas.morgan@drivers.example",
  },
  {
    firstName: "Oliver",
    lastName: "Reed",
    phone: "+14165550105",
    email: "oliver.reed@drivers.example",
  },
  {
    firstName: "Mason",
    lastName: "Clarke",
    phone: "+14165550106",
    email: "mason.clarke@drivers.example",
  },
];

async function main() {
  console.log("Starting Toronto Rio Limo seed...");

  // 1. Araç kategorilerini oluştur veya mevcut olanları bul.
  const categoryMap = new Map<string, string>();

  for (const category of categories) {
    const saved = await prisma.vehicleCategory.upsert({
      where: { name: category.name },
      update: {},
      create: category,
    });

    categoryMap.set(saved.name, saved.id);
  }

  console.log("Vehicle categories ready.");

  // 2. Araçları oluştur veya güncelle.
  // Her aracın kapasitesi ve kilometre fiyatı ayrı tutulur.
  for (const vehicleData of vehicles) {
    const categoryId = categoryMap.get(vehicleData.categoryName);

    if (!categoryId) {
      throw new Error(
        `Vehicle category not found: ${vehicleData.categoryName}`
      );
    }

    const vehicle = await prisma.vehicle.upsert({
      where: { licensePlate: vehicleData.licensePlate },
      update: {
        brand: vehicleData.brand,
        model: vehicleData.model,
        year: vehicleData.year,
        color: vehicleData.color,
        categoryId,
        passengerCapacity: vehicleData.passengerCapacity,
        luggageCapacity: vehicleData.luggageCapacity,
      },
      create: {
        brand: vehicleData.brand,
        model: vehicleData.model,
        year: vehicleData.year,
        licensePlate: vehicleData.licensePlate,
        color: vehicleData.color,
        categoryId,
        passengerCapacity: vehicleData.passengerCapacity,
        luggageCapacity: vehicleData.luggageCapacity,
        status: "ACTIVE",
      },
    });

    const priceRuleName =
      `${vehicleData.brand} ${vehicleData.model} - Per KM`;

    const existingRule = await prisma.pricingRule.findFirst({
      where: {
        name: priceRuleName,
        vehicleId: vehicle.id,
        type: "PER_KILOMETER",
      },
    });

    if (existingRule) {
      console.log(`Existing price preserved: ${priceRuleName}`);
    } else {
      await prisma.pricingRule.create({
        data: {
          name: priceRuleName,
          type: "PER_KILOMETER",
          vehicleId: vehicle.id,
          vehicleCategoryId: categoryId,
          amountCents: vehicleData.rateCents,
          currency: "CAD",
          isActive: true,
        },
      });
    }
  }

  console.log("Vehicles and their prices ready.");

  // 3. Demo şoför hesaplarını oluştur veya bul.
  const passwordHash = await hashPassword(driverPassword);

  for (const driverData of drivers) {
    const user = await prisma.user.upsert({
      where: { email: driverData.email },
      update: {},
      create: {
        email: driverData.email,
        passwordHash,
        role: "DRIVER",
        isActive: true,
      },
    });

    await prisma.driver.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        firstName: driverData.firstName,
        lastName: driverData.lastName,
        phone: driverData.phone,
        status: "ACTIVE",
        userId: user.id,
      },
    });
  }

  console.log("Demo driver accounts ready.");

  // 4. Şirket ayarlarını oluştur veya bul.
  await prisma.companySettings.upsert({
    where: { singletonKey: "default" },
    update: {},
    create: {
      singletonKey: "default",
      companyName: "Toronto Rio Limo",
      currency: "CAD",
      timeZone: "America/Toronto",
      maximumAdvanceBookingDays: 90,
      minimumLeadTimeMinutes: 30,
      dynamicLeadTimeEnabled: true,
      preparationBufferMinutes: 20,
      freeDeadheadDistanceKm: 15,
      deadheadRateCentsPerKm: 0,
      longDistanceWarningKm: 250,
      freeWaitingMinutes: 15,
      waitingRateCentsPerMinute: 0,
      taxRateBasisPoints: 1300,
    },
  });

  console.log("Company settings ready.");

  // 5. Genel minimum ücret kuralını oluştur.
  const minimumFare = await prisma.pricingRule.findFirst({
    where: {
      name: "General Minimum Fare",
      type: "MINIMUM_FARE",
      vehicleId: null,
      vehicleCategoryId: null,
    },
  });

  if (!minimumFare) {
    await prisma.pricingRule.create({
      data: {
        name: "General Minimum Fare",
        type: "MINIMUM_FARE",
        amountCents: 0,
        currency: "CAD",
        isActive: true,
      },
    });
  }

  console.log("General pricing rules ready.");
  console.log("Toronto Rio Limo seed completed successfully.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
