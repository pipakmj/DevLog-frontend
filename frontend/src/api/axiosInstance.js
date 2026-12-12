import axios from "axios";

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
    (config) => {
        // 별도 깨우기 요청 없이 첫 응답을 기다린다.
        if (config.timeout === DEFAULT_TIMEOUT &&
            (lastResponseAt === null || Date.now() - lastResponseAt >= IDLE_INTERVAL)) {
            config.timeout = STARTUP_TIMEOUT;
        }
        const token = localStorage.getItem("accessToken")

        if (token) {
            config.headers.Authorization = `Bearer ${token}`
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

        // 로그인이나 회원가입 시 발생하는 401 에러는 리프레시 로직을 타지 않음
        const isAuthRequest = originalRequest.url.includes("/auth/signin") || originalRequest.url.includes("/auth/signup");

        if (error.response?.status === 401 && !originalRequest._retry && !isAuthRequest) {
            if (originalRequest._silent) {
                return Promise.reject(error);
            }

            originalRequest._retry = true;
            try {
                const res = await axios.post(`${baseURL}/auth/refresh`, {}, { withCredentials: true });
                const newAccessToken = res.data?.data?.access_token || res.data?.data?.accessToken;

                if (newAccessToken) {
                    localStorage.setItem("accessToken", newAccessToken);
                    originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
                    return axiosInstance(originalRequest);
                }
            } catch (refreshError) {
                window.dispatchEvent(new CustomEvent("auth:logout", {
                    detail: { message: "세션이 만료되었습니다. 다시 로그인해 주세요." }
                }));
                return Promise.reject(refreshError);
            }
        }
        return Promise.reject(error);
    }
);

export default axiosInstance
