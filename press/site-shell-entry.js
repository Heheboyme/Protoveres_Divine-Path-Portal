import { initializeApp,getApps } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";
import { initializePressShell } from "./site-shell.js";
const app=getApps().length?getApps()[0]:initializeApp(firebaseConfig);
initializePressShell(getFirestore(app),getAuth(app));