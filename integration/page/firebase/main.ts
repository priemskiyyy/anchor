import { Anchor } from "@priemskiyyy/anchor";
import { firebase, idToken } from "@priemskiyyy/anchor-firebase";
import { initializeApp } from "firebase/app";
import {
  EmailAuthProvider,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  linkWithCredential,
  signInAnonymously,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { createLab } from "anchor-integration/page/createLab";
import {
  FIREBASE_EMULATOR,
  FIREBASE_PROJECT,
  PASSWORD,
} from "anchor-integration/shared/endpoints";

const sdk = getAuth(
  initializeApp({ apiKey: "emulator", projectId: FIREBASE_PROJECT }),
);

connectAuthEmulator(sdk, `http://${FIREBASE_EMULATOR}`, {
  disableWarnings: true,
});

const anchor = new Anchor({
  adapter: firebase({ sdk, tokens: { api: idToken() } }),
});

const lab = {
  ...createLab(anchor),
  signUp: async (email: string) => {
    await createUserWithEmailAndPassword(sdk, email, PASSWORD);
  },
  signIn: async (email: string) => {
    await signInWithEmailAndPassword(sdk, email, PASSWORD);
  },
  signInAnonymously: async () => {
    await signInAnonymously(sdk);
  },
  upgradeGuest: async (email: string) => {
    if (sdk.currentUser === null) {
      throw new Error("Expected a guest.");
    }

    await linkWithCredential(
      sdk.currentUser,
      EmailAuthProvider.credential(email, PASSWORD),
    );
  },
};

declare global {
  // Playwright calls it with page.evaluate.
  var firebaseLab: typeof lab;
}

globalThis.firebaseLab = lab;

await anchor.start();
