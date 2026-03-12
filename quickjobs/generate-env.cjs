try {
  require("dotenv").config();
} catch {
  // dotenv is optional – in CI, env vars come from GitHub Secrets
}
const fs = require("fs");

const required = [
  "FIREBASE_API_KEY",
  "FIREBASE_AUTH_DOMAIN",
  "FIREBASE_PROJECT_ID",
  "FIREBASE_STORAGE_BUCKET",
  "FIREBASE_MESSAGING_SENDER_ID",
  "FIREBASE_APP_ID",
];

for (const k of required) {
  if (!process.env[k]) {
    console.error(`Missing ${k} in .env`);
    process.exit(1);
  }
}

const measurement = process.env.FIREBASE_MEASUREMENT_ID
  ? `,\n    measurementId: "${process.env.FIREBASE_MEASUREMENT_ID}"`
  : "";

const content = `export const environment = {
  production: false,
  firebase: {
    apiKey: "${process.env.FIREBASE_API_KEY}",
    authDomain: "${process.env.FIREBASE_AUTH_DOMAIN}",
    projectId: "${process.env.FIREBASE_PROJECT_ID}",
    storageBucket: "${process.env.FIREBASE_STORAGE_BUCKET}",
    messagingSenderId: "${process.env.FIREBASE_MESSAGING_SENDER_ID}",
    appId: "${process.env.FIREBASE_APP_ID}"${measurement}
  }
};
`;

fs.mkdirSync("./src/environments", { recursive: true });
fs.writeFileSync("./src/environments/environment.ts", content, "utf8");
console.log("Generated src/environments/environment.ts");