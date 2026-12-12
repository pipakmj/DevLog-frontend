import axios from "axios";
import { baseURL } from "./baseURL";

export const SESSION_MARKER = "devlog:signed-in";
let accessToken = null;
let resetToken = null;
let version = 0;
let renewal = null;

// 이전 버전의 자격 증명을 다시 읽어 사용하지 않는다.
try {
    if (localStorage.getItem("accessToken")) localStorage.setItem(SESSION_MARKER, "1");
    for (const key of ["accessToken", "nickname", "resetToken", "token"]) localStorage.removeItem(key);
} catch {
    // 저장소가 차단돼도 현재 탭에서는 로그인이 가능하다.
}

export function hasSession() {
    if (accessToken) return true;
    try { return localStorage.getItem(SESSION_MARKER) === "1"; }
    catch { return false; }
}

export function startSession(token) {
    version++;
    renewal = null;
    accessToken = token;
    resetToken = null;
    try { localStorage.setItem(SESSION_MARKER, "1"); } catch { /* 메모리만 사용 */ }
}

export function clearSession() {
    version++;
    renewal = null;
    accessToken = null;
    resetToken = null;
    try { localStorage.removeItem(SESSION_MARKER); } catch { /* 메모리만 사용 */ }
}

export const getAccessToken = () => accessToken;
export const sessionVersion = () => version;
export const getResetToken = () => resetToken;
export const setResetToken = token => { resetToken = token; };

export function renewSession(timeout) {
    if (renewal) return renewal;
    const generation = version;
    renewal = axios.post("/auth/refresh", {}, {
        baseURL,
        withCredentials: true,
        timeout,
    }).then(({ data }) => {
        if (generation !== version) throw new Error("Session changed");
        const token = data?.data?.access_token;
        if (!token) throw new Error("Missing access token");
        accessToken = token;
        return token;
    }).catch(error => {
        if (generation === version && error.response?.status === 401) {
            clearSession();
            window.dispatchEvent(new Event("auth:expired"));
        }
        throw error;
    }).finally(() => {
        if (generation === version) renewal = null;
    });
    return renewal;
}
