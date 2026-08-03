// Client-side Firebase AI Logic (SPEC §7).
//
// The AI generation call goes browser -> Firebase AI Logic -> Gemini Developer
// API. It does NOT pass through the Cloudflare Worker (the app's single origin is
// static assets + the /api/* auth/write proxy; AI is the one deliberate
// exception, see SPEC §4). This module is heavy (pulls in the Firebase SDK), so
// it is loaded via dynamic import() only when the contribution flow needs it —
// the gallery bundle stays light.
import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, Schema } from "firebase/ai";
import { firebaseConfig, RECAPTCHA_SITE_KEY } from "./firebase-config.ts";
import { buildPrompt } from "./prompt.ts";
import { ROLE_KEYS } from "./validate.ts";

// What the model returns (SPEC §7): only name/tags/roles. The caller normalizes
// and validates this through the shared scheme validator before previewing.
export interface AiScheme {
  name: string;
  tags: string[];
  roles: Record<string, string>;
}

// Structured-output schema handed to Gemini to request the roles as strings.
// Built from ROLE_KEYS so the property names match the current palette.
function responseSchema() {
  const roleProps: Record<string, ReturnType<typeof Schema.string>> = {};
  for (const key of ROLE_KEYS) {
    roleProps[key] = Schema.string({ description: "#RRGGBB hex color" });
  }
  // No `additionalProperties`: the Gemini Developer API rejects that key in
  // response schemas (400 "Cannot find field"). Schema.object already makes every
  // listed property required (nothing in optionalProperties), and unknown keys are
  // rejected downstream by the shared scheme validator.
  const roles = Schema.object({ properties: roleProps });
  return Schema.object({
    properties: {
      name: Schema.string({ description: "a short, evocative English name for the scheme" }),
      tags: Schema.array({
        items: Schema.string(),
        description: "5-8 lowercase English tags (include the input tags); do NOT include 'ai' or 'ai-generated'",
      }),
      roles,
    },
  });
}

// Lazily build (once) the generative model bound to the Gemini Developer API
// backend, with App Check attached when a reCAPTCHA site key is configured.
let modelPromise: ReturnType<typeof buildModel> | undefined;

function firebaseApp(): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

async function buildModel() {
  const app = firebaseApp();
  // App Check protects the free Gemini quota from bots. Optional: skipped when no
  // site key is set yet (works while App Check enforcement is off).
  if (RECAPTCHA_SITE_KEY) {
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (e: unknown) {
      // initializeAppCheck throws if already initialized (e.g. a second flow open);
      // the existing instance is fine, so ignore. If it's a misconfiguration, rethrow.
      const isAlreadyInitialized =
        (e as { code?: string })?.code === "appCheck/already-initialized" ||
        (e instanceof Error ? e.message : String(e)).includes("already initialized");
      if (!isAlreadyInitialized) {
        throw e;
      }
    }
  }
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  return getGenerativeModel(ai, {
    model: "gemini-2.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: responseSchema(),
    },
  });
}

/** Generate one scheme (name/tags/roles) for the given tags via Firebase AI
 *  Logic. Throws on network/model/parse failure; the caller handles the error. */
export async function generateScheme(tags: string[]): Promise<AiScheme> {
  modelPromise ??= buildModel();
  let model: Awaited<ReturnType<typeof buildModel>>;
  try {
    model = await modelPromise;
  } catch (e) {
    modelPromise = undefined;
    throw e;
  }
  const result = await model.generateContent(buildPrompt(tags));
  const text = result.response.text();
  return JSON.parse(text) as AiScheme;
}
