// src/firebase.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, onAuthStateChanged, signInAnonymously } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBUu8r57y-9NDW1iK9NFHo_zERwOxozf28",
  authDomain: "gsi-tickets.firebaseapp.com",
  projectId: "gsi-tickets",
  storageBucket: "gsi-tickets.firebasestorage.app",
  messagingSenderId: "906371951100",
  appId: "1:906371951100:web:965552462a50007d3fea79"
};

const app = initializeApp(firebaseConfig);

// Firestore + Auth
export const db = getFirestore(app);
export const auth = getAuth(app);

// login anónimo automático (pra não complicar login agora)
onAuthStateChanged(auth, (user) => {
  if (!user) {
    signInAnonymously(auth).catch((err) => {
      console.error("Erro ao autenticar anonimamente:", err);
    });
  }
});
