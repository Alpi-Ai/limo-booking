import "dotenv/config";
import { Pool } from "pg";
import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const rl = createInterface({
  input: process.stdin,
  output: process.stdout,
});

function question(prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, (answer) => {
      resolve(answer);
    });
  });
}

async function main() {
  try {
    // 1. Veritabanında kullanıcı kontrolü
    const result = await pool.query(
      'SELECT COUNT(*)::int AS count FROM "User"'
    );

    if (result.rows[0].count > 0) {
      throw new Error(
        "User tablosunda zaten kullanıcı var. İşlem durduruldu."
      );
    }

    // 2. Yönetici e-posta adresi
    const email = (
      await question("Yönetici e-posta adresi: ")
    ).trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Geçerli bir e-posta adresi gir.");
    }

    // 3. Yönetici parolası
    const password = await question("Yeni yönetici parolası: ");

    if (password.length < 15 || password.length > 128) {
      throw new Error(
        "Parola en az 15, en fazla 128 karakter olmalı."
      );
    }

    // 4. Parola tekrar kontrolü
    const confirmation = await question("Parolayı tekrar gir: ");

    if (password !== confirmation) {
      throw new Error("Parolalar eşleşmiyor.");
    }

    // 5. Parolayı Argon2 ile hash'le
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    // 6. Yönetici hesabını oluştur
    const now = new Date();

    await pool.query(
      `INSERT INTO "User"
       (
         "id",
         "email",
         "passwordHash",
         "role",
         "isActive",
         "createdAt",
         "updatedAt"
       )
       VALUES ($1, $2, $3, 'ADMIN', true, $4, $4)`,
      [
        randomUUID(),
        email,
        passwordHash,
        now,
      ]
    );

    console.log("\n================================");
    console.log("YÖNETİCİ HESABI OLUŞTURULDU");
    console.log("================================");
    console.log("E-posta:", email);
    console.log("Rol: ADMIN");
    console.log("Hesap durumu: Aktif");
    console.log("================================");

  } finally {
    rl.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("\nİşlem başarısız:", error.message);
  process.exitCode = 1;
});