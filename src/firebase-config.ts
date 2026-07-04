// Public Firebase Web config for the `color-recipes` project (SPEC §7).
//
// These are NOT secrets: a Firebase Web API key is designed to ship in client
// code. It is not an access grant — it only identifies the project. Abuse of the
// AI Logic endpoint is prevented by Firebase App Check (below), not by hiding the
// key. Still, restrict the key by HTTP referrer (color.recipes + localhost) in
// the Google Cloud console as defense in depth.
export const firebaseConfig = {
  apiKey: "AIzaSyAw3s1waowzUofmZIfuLJUUQGzT-a0QhgE",
  authDomain: "color-recipes.firebaseapp.com",
  projectId: "color-recipes",
  storageBucket: "color-recipes.firebasestorage.app",
  messagingSenderId: "355249981309",
  appId: "1:355249981309:web:7171819f480e6c1a442e14",
};

// reCAPTCHA Enterprise site key for Firebase App Check (web). App Check attests
// that AI Logic requests come from the genuine app, so bots can't burn the free
// Gemini quota. Fill this in after enabling App Check in the Firebase console and
// registering the color.recipes domain, then turn on App Check enforcement for
// AI Logic. Left empty, App Check init is skipped (fine while enforcement is off,
// but enable it before relying on quota protection).
export const RECAPTCHA_SITE_KEY = "6LdA8UMtAAAAAOBXOk14A1DFM2fr54Nm1xVhdhJf";
