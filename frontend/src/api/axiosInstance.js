import axios from "axios";
import { getAccessToken, hasSession, renewSession, sessionVersion } from "./session";

const baseURL = import.meta.env.VITE_API_BASE_URL;
const DEFAULT_TIMEOUT = 10_000;
const STARTUP_TIMEOUT = 90_000;
const IDLE_INTERVAL = 15 * 60_000;
let lastResponseAt = null;

const axiosInstance = axios.create({
    baseURL: baseURL,
    timeout: DEFAULT_TIMEOUT,
    withCredentials: true
})

axiosInstance.interceptors.request.use(
    async (config) => {
        // 별도 깨우기 요청 없이 첫 응답을 기다린다.
        if (config.timeout === DEFAULT_TIMEOUT &&
            (lastResponseAt === null || Date.now() - lastResponseAt >= IDLE_INTERVAL)) {
            config.timeout = STARTUP_TIMEOUT;
        }
        const path = config.url?.split("?")[0] ?? "";
        const publicRead = config.method === "get" &&
            (/^\/api\/project\/(all|\d+)$/.test(path) ||
                /^\/api\/posts(?:\/\d+(?:\/comments)?)?$/.test(path) ||
                path.startsWith("/api/portfolios/share/"));
        const publicView = config.method === "patch" && /^\/api\/posts\/\d+\/views$/.test(path);
        const needsSession = !publicRead && !publicView &&
            (path === "/auth/signout" || path.startsWith("/api/"));
        if (needsSession && hasSession()) {
            config._sessionVersion = sessionVersion();
            const token = getAccessToken() || await renewSession(config.timeout);
            config.headers.Authorization = `Bearer ${token}`;
        }

        return config
    },
    (error) => {
        return Promise.reject(error)
    }
)

axiosInstance.interceptors.response.use(
    (response) => {
        lastResponseAt = Date.now();
        return response;
    },
    async (error) => {
        if (error.response) lastResponseAt = Date.now();
        if (error.code === "ECONNABORTED" && error.message.includes("timeout")) {
            alert("서버응답이 너무 느립니다. 잠시 후 다시 시도해주세요.");
            return Promise.reject(new Error("Request Timeout"));
        }

        const originalRequest = error.config;
        if (!originalRequest) return Promise.reject(error);

        // 서버 기동 중 일시 오류가 나면 공개 목록 GET만 한 번 더 시도한다.
        const path = originalRequest.url?.split("?")[0];
        if (originalRequest.method === "get" && originalRequest.timeout === STARTUP_TIMEOUT &&
            (path === "/api/posts" || path === "/api/project/all") &&
            [500, 502, 503, 504].includes(error.response?.status) &&
            !originalRequest._startupRetried && !originalRequest.signal?.aborted) {
            await new Promise(resolve => setTimeout(resolve, 1000));
            return axiosInstance({ ...originalRequest, _startupRetried: true });
        }

        if (error.response?.status === 401 && !originalRequest._retry && !originalRequest._silent &&
            originalRequest.headers?.Authorization && hasSession() &&
            originalRequest._sessionVersion === sessionVersion()) {
            originalRequest._retry = true;
            const token = getAccessToken();
            // 동시에 실패한 요청들은 이미 갱신된 토큰 또는 같은 갱신 요청을 공유한다.
            if (!token || originalRequest.headers.Authorization === `Bearer ${token}`) {
                await renewSession(DEFAULT_TIMEOUT);
            }
            return axiosInstance(originalRequest);
        }
        return Promise.reject(error);
    }
);

export default axiosInstance
