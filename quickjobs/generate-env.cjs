try {
  require("dotenv").config();
} catch {
  // dotenv is optional – in CI, env vars come from GitHub Secrets
}
const fs = require("fs");
const path = require("path");

const envFile = path.join(__dirname, "src", "environments", "environment.ts");

// If environment.ts already exists (local dev), skip generation
if (fs.existsSync(envFile)) {
  console.log("src/environments/environment.ts already exists – skipping generation.");
  process.exit(0);
}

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
  },
  contact: {
    providerUrl: "https://api.emailjs.com/api/v1.0/email/send",
    serviceId: "${process.env.EMAILJS_SERVICE_ID || ''}",
    templateId: "${process.env.EMAILJS_TEMPLATE_ID || ''}",
    publicKey: "${process.env.EMAILJS_PUBLIC_KEY || ''}",
    recipientEmail: "${process.env.EMAILJS_RECIPIENT_EMAIL || 'jobpoint.ch@gmail.com'}"
  },
  openaiApiKey: "${process.env.OPENAI_API_KEY || ''}",
  stripePublishableKey: "${process.env.STRIPE_PUBLISHABLE_KEY || ''}",
  stripeSecretKey: "${process.env.STRIPE_SECRET_KEY || ''}",
  stripePaymentLink: "${process.env.STRIPE_PAYMENT_LINK || ''}"
};
`;

fs.mkdirSync("./src/environments", { recursive: true });
fs.writeFileSync(envFile, content, "utf8");
console.log("Generated src/environments/environment.ts");