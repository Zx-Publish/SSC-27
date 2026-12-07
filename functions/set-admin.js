
const admin = require("firebase-admin");

const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const UID = "wHjPvPOcy6O9nLyRgP9tHfNehvf1";

async function setAdmin() {
  try {
    await admin.auth().setCustomUserClaims(UID, {
      admin: true
    });

    console.log("SUCCESS: Admin permission granted!");
  } catch (error) {
    console.error("ERROR:", error.message);
  } finally {
    process.exit();
  }
}

setAdmin();
