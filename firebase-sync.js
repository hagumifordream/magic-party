import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js";
import {
  getDatabase,
  ref,
  onValue,
  set,
  update,
  runTransaction
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBl_IMlJ_P8Eft6IkwBlfltOrEEoV0ItFw",
  authDomain: "lastmagicwar.firebaseapp.com",
  databaseURL: "https://lastmagicwar-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "lastmagicwar",
  storageBucket: "lastmagicwar.firebasestorage.app",
  messagingSenderId: "1018798175981",
  appId: "1:1018798175981:web:05f064c3952a6cea2e7ee4",
  measurementId: "G-DR1PLECK69"
};

const app = initializeApp(firebaseConfig);
try {
  getAnalytics(app);
} catch (_) {
  // 本機或瀏覽器擋掉 Analytics 時先略過，不影響同步
}

const db = getDatabase(app);

export function getRoomId() {
  const params = new URLSearchParams(window.location.search);
  return (params.get("room") || "default-room").trim();
}

export function getRole() {
  const params = new URLSearchParams(window.location.search);
  const role = (params.get("role") || "player").toLowerCase();
  return ["host", "tv", "player"].includes(role) ? role : "player";
}

export function roomRef(roomId = getRoomId()) {
  return ref(db, `rooms/${roomId}`);
}

export function subscribeRoom(onChange, roomId = getRoomId()) {
  return onValue(roomRef(roomId), (snapshot) => {
    onChange(snapshot.val() || null);
  });
}

export function hostUpdateRoom(patch, roomId = getRoomId()) {
  return update(roomRef(roomId), {
    ...patch,
    updatedAt: Date.now()
  });
}

export function resetRoom(initialState, roomId = getRoomId()) {
  return set(roomRef(roomId), {
    ...initialState,
    updatedAt: Date.now()
  });
}

export function claimBuzzer(playerName, roomId = getRoomId()) {
  const winnerRef = ref(db, `rooms/${roomId}/buzzerWinner`);
  return runTransaction(winnerRef, (current) => {
    if (!current) {
      return {
        name: playerName,
        claimedAt: Date.now()
      };
    }
    return;
  });
}