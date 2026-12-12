/* eslint-disable react-refresh/only-export-components */
import { createContext, useState, useEffect, useCallback } from "react";
import { signOut } from "../api/authApi";
import { getMyInfo } from "../api/userApi";
import { clearSession, hasSession, sessionVersion, SESSION_MARKER, startSession } from "../api/session";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [isLoading, setIsLoading] = useState(hasSession);
    const [user, setUser] = useState(null);

    const login = useCallback(({ accessToken, id, nickname }) => {
        if (accessToken) startSession(accessToken);
        setUser(previous => ({ nickname, userId: id ?? previous?.userId }));
        setIsLoading(false);
    }, []);

    const logout = useCallback(async () => {
        const generation = sessionVersion();
        try {
            await signOut();
        } catch (error) {
            if (error.response?.status !== 401) {
                alert("서버의 로그아웃을 확인할 수 없습니다. 이 브라우저의 로그인 정보를 지웁니다.");
            }
        } finally {
            if (generation === sessionVersion() || !hasSession()) {
                clearSession();
                setUser(null);
                window.location.replace("/signin");
            }
        }
    }, []);

    useEffect(() => {
        let active = true;
        const generation = sessionVersion();
        const expired = () => {
            setUser(null);
            setIsLoading(false);
        };
        const onStorage = event => {
            if (event.key === SESSION_MARKER && !event.newValue) {
                clearSession();
                expired();
            }
        };
        window.addEventListener("auth:expired", expired);
        window.addEventListener("storage", onStorage);

        if (hasSession()) {
            getMyInfo().then(({ data }) => {
                if (active && generation === sessionVersion()) login(data.data);
            }).catch(() => {
                if (active && generation === sessionVersion()) expired();
            });
        }
        return () => {
            active = false;
            window.removeEventListener("auth:expired", expired);
            window.removeEventListener("storage", onStorage);
        };
    }, [login]);

    return (
        <AuthContext.Provider value={{ user, login, isLoggedIn: !!user, logout, isLoading }}>
            {children}
        </AuthContext.Provider>
    );
};
