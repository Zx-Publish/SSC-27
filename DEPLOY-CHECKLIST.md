# Deployment checklist — SSC 2027

1. In Firebase Console for `ssc27-1d054`, enable Email/Password Authentication.
2. Create the admin user in Firebase Authentication.
3. Assign that user's UID the custom claim `{ "admin": true }` using a trusted Admin SDK environment.
4. Create Firestore database and Firebase Storage bucket.
5. Ensure Cloud Functions billing/deployment prerequisites are enabled.
6. From the project root, run:
   ```bash
   firebase login
   firebase use ssc27-1d054
   cd functions && npm install && cd ..
   firebase deploy --only firestore:rules,storage,functions
   ```
7. Push the frontend files to GitHub and enable Pages for the repository root.
8. Test one code per education group, mismatch rejection, duplicate-use rejection, notice updates, scheduled release before/after its time, and admin access from a second browser.

Never put an Admin SDK service-account private key or an admin password in GitHub. The code generator and PDF scheduler require an account with the Firebase custom claim `admin: true`.
