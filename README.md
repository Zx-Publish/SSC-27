# SSC 2027 Student Portal

Glassmorphism frontend for GitHub Pages with Firebase Authentication, Firestore, Storage and callable Cloud Functions.

> Use this portal only for authorized practice papers, mock exams, and officially releasable learning resources. Do not upload confidential, leaked, or unreleased public examination papers.

## Included
- Access code format: `SSC-ABC-213-S` (3 random letters, 3 digits, group suffix)
- One-time code use; code is consumed only after the selected group matches
- Five education groups
- Group-specific PDF upload and scheduled release
- Server-side release validation and 5-minute signed PDF URL
- Live public notice
- Admin-only code generation, schedule management and notices

## 1. Configure Firebase
Create a Firebase project and enable:
- Authentication → Email/Password
- Cloud Firestore
- Cloud Storage
- Cloud Functions (Blaze billing plan may be required for deployment and storage operations)

The supplied Firebase web app configuration for project `ssc27-1d054` is already integrated in `script.js`. Keep it private from source-control? Firebase web config is not a server secret; protect data with Authentication, Rules and callable Functions.

## 2. Set the administrator claim
Create the administrator user in Firebase Authentication. Do **not** put an admin password in source code.
From a trusted local Admin SDK environment, set the custom claim:

```js
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
initializeApp({ credential: applicationDefault() });
await getAuth().setCustomUserClaims("FIREBASE_AUTH_UID", { admin: true });
```

Sign out and sign in again after setting the claim. Never commit service-account JSON or private keys to GitHub.

## 3. Deploy backend
Install Firebase CLI, sign in, select your project, then:

```bash
firebase use ssc27-1d054
cd functions
npm install
cd ..
firebase deploy --only firestore:rules,storage,functions
```

## 4. Publish frontend with GitHub Pages
Push `index.html`, `style.css`, `script.js`, and Firebase config changes to your repository. In GitHub:
Settings → Pages → Deploy from branch → `main` → `/ (root)`.

## 5. Generate codes and schedule a PDF
Open the site, click `BIO`, sign in as an account with the `admin: true` custom claim.
Generate codes for a group and securely share them with intended learners.
Upload an authorized PDF for that group and select a future release date/time. The release time is stored by Firestore and checked in Cloud Functions, not trusted from the visitor's device.

## Code format
- `S`: Science
- `B`: Business Studies
- `H`: Humanities
- `D`: Dakhil
- `V`: SSC Vocational

Example: `SSC-ABC-213-S`.

## Important production notes
- Cloud Functions use a temporary claim token (10 minutes) and consume the code transactionally after group match.
- Student sessions expire after 12 hours.
- PDF access uses a signed URL valid for 5 minutes. A recipient can still save/copy a PDF after opening it; no web app can prevent that completely.
- The countdown display uses the browser clock for presentation only. The server function is the authority for release access.
- Consider adding App Check, rate limiting, scheduled cleanup of expired claims/sessions, audit logs, and a custom domain before production.
- Firebase Storage bucket naming can vary. Check the project bucket and Admin SDK configuration.


## Firebase project configuration already added
- Project ID: `ssc27-1d054`
- Auth domain: `ssc27-1d054.firebaseapp.com`
- Storage bucket: `ssc27-1d054.firebasestorage.app`

The Firebase web API key identifies the web app; it is not an admin password or service-account secret. Do not add service-account private keys to this repository.
