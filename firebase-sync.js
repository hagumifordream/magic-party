import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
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

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
try {
  getAnalytics(app);
} catch (_) {
  // 本機或瀏覽器擋掉 Analytics 時先略過，不影響同步
}

const db = getDatabase(app);
const VALID_ROLES = ["host", "tv", "player"];

function getParams() {
  return new URLSearchParams(window.location.search);
}

export function getRoomId() {
  const raw = (getParams().get("room") || "default-room").trim();
  return raw.replace(/[.#$[\]]/g, "_") || "default-room";
}

export function getRole() {
  const urlRole = (getParams().get("role") || "").trim().toLowerCase();
  if (VALID_ROLES.includes(urlRole)) return urlRole;

  const roomId = getRoomId();
  try {
    const hostSaved = localStorage.getItem(getProfileStorageKey("host", null, roomId));
    if (hostSaved) {
      const parsed = JSON.parse(hostSaved);
      if (VALID_ROLES.includes(parsed?.role)) return parsed.role;
    }
  } catch (_) {}

  return "player";
}

export function getPlayerId() {
  const roomId = getRoomId();
  const role = getRole();
  const urlPid = (getParams().get("pid") || "").trim();
  if (urlPid) return urlPid;

  const key = `magic_war_pid_${roomId}_${role}`;
  try {
    let pid = localStorage.getItem(key);
    if (!pid) {
      pid = `${role}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      localStorage.setItem(key, pid);
    }
    return pid;
  } catch (_) {
    return `${role}_guest`;
  }
}

export function getProfileStorageKey(role = getRole(), playerId = null, roomId = getRoomId()) {
  if (role === "host") return `magic_war_profile_${roomId}_host`;
  if (role === "tv") return `magic_war_profile_${roomId}_tv`;
  const pid = playerId || getPlayerId();
  return `magic_war_profile_${roomId}_player_${pid}`;
}

export function saveProfile(profile = {}) {
  const roomId = getRoomId();
  const role = VALID_ROLES.includes(profile.role) ? profile.role : getRole();
  const pid = role === "player" ? (profile.playerId || getPlayerId()) : null;
  const payload = {
    unlocked: true,
    role,
    authRole: role,
    playerId: pid,
    nickname: profile.nickname || (role === "host" ? "主持人" : role === "tv" ? "大螢幕" : "玩家"),
    team: profile.team === "B" ? "B" : "A",
    updatedAt: Date.now()
  };

  try {
    localStorage.setItem(getProfileStorageKey(role, pid, roomId), JSON.stringify(payload));
    if (role === "host") {
      localStorage.setItem("magic_war_auth_v2", JSON.stringify(payload));
      localStorage.setItem("magic_war_auth", JSON.stringify(payload));
    }
  } catch (_) {}

  return payload;
}

export function loadProfile(role = getRole(), playerId = null, roomId = getRoomId()) {
  try {
    const raw = localStorage.getItem(getProfileStorageKey(role, playerId, roomId));
    if (raw) return JSON.parse(raw);
    if (role === "host") {
      const legacy = localStorage.getItem("magic_war_auth_v2") || localStorage.getItem("magic_war_auth");
      if (legacy) return JSON.parse(legacy);
    }
  } catch (_) {}
  return null;
}

export function clearProfile(role = getRole(), playerId = null, roomId = getRoomId()) {
  try {
    localStorage.removeItem(getProfileStorageKey(role, playerId, roomId));
    if (role === "host") {
      localStorage.removeItem("magic_war_auth_v2");
      localStorage.removeItem("magic_war_auth");
    }
  } catch (_) {}
}

export function buildRoomUrl(page, overrideRole = null) {
  const roomId = getRoomId();
  const role = VALID_ROLES.includes((overrideRole || "").toLowerCase())
    ? overrideRole.toLowerCase()
    : getRole();
  const url = new URL(page, window.location.href);
  url.searchParams.set("room", roomId);
  url.searchParams.set("role", role);
  if (role === "player") {
    url.searchParams.set("pid", getPlayerId());
  }
  return url.toString();
}

export function navigateRoom(page, overrideRole = null) {
  window.location.href = buildRoomUrl(page, overrideRole);
}

export function roomRef(roomId = getRoomId()) {
  return ref(db, `rooms/${roomId}`);
}

export function subscribeRoom(onChange, roomId = getRoomId()) {
  return onValue(roomRef(roomId), (snapshot) => {
    const val = snapshot.val();
    if (!val) {
      onChange(null);
      return;
    }
    onChange({
      stage: val.stage || "lobby",
      unlocked: Boolean(val.unlocked),
      scores: {
        A: Number(val.scores?.A ?? 0),
        B: Number(val.scores?.B ?? 0)
      },
      ...val
    });
  });
}

export function hostUpdateRoom(patch = {}, roomId = getRoomId()) {
  const nextPatch = { ...patch };
  if (patch.scores) {
    nextPatch.scores = {
      A: Number(patch.scores.A ?? 0),
      B: Number(patch.scores.B ?? 0)
    };
  }
  return update(roomRef(roomId), {
    ...nextPatch,
    updatedAt: Date.now()
  });
}

export function updateGameSlice(gameKey, data = {}, roomId = getRoomId()) {
  if (!gameKey) return Promise.resolve();
  return update(ref(db, `rooms/${roomId}/${gameKey}`), {
    ...data,
    updatedAt: Date.now()
  });
}

export function updateScores(scores = { A: 0, B: 0 }, roomId = getRoomId()) {
  return hostUpdateRoom({
    scores: {
      A: Number(scores.A ?? 0),
      B: Number(scores.B ?? 0)
    }
  }, roomId);
}

export function resetRoom(initialState = {}, roomId = getRoomId()) {
  return set(roomRef(roomId), {
    unlocked: false,
    stage: "lobby",
    scores: { A: 0, B: 0 },
    buzzerWinner: null,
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
