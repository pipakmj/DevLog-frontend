import { useCallback, useEffect, useRef, useState } from "react";
import { savePortfolioDraft } from "../api/portfolioApi";
import { useAuth } from "./useAuth";

// The tab copy only covers edits that have not reached the private server draft yet.
function tabCopy(key, value) {
    if (!key) return;
    try {
        if (value === null) sessionStorage.removeItem(key);
        else if (value !== undefined) sessionStorage.setItem(key, JSON.stringify(value));
        else return JSON.parse(sessionStorage.getItem(key));
    } catch { /* Saving on the server still works with browser storage disabled. */ }
}

export function usePortfolioDraft(projectId, json) {
    const { user } = useAuth();
    const userId = user?.userId;
    const state = useRef(null);
    // A restore can change the server revision without changing the visible fields.
    const [generation, setGeneration] = useState(0);
    const [notice, setNotice] = useState("");

    const begin = useCallback((id, draft) => {
        const key = userId ? ["devlog-draft", userId, id].join(":") : null;
        const version = draft?.version || "";
        const copy = tabCopy(key);
        const recovered = copy?.version === version ? copy.content : null;
        state.current = { id, key, version, recovered };
        setGeneration(previous => previous + 1);
        setNotice(recovered ? "이 탭의 편집 내용을 복구했습니다." :
            draft?.content ? "비공개 초안을 불러왔습니다." : "편집하면 비공개로 자동 저장됩니다.");
        return recovered || draft?.content;
    }, [userId]);

    const flush = useCallback(async () => {
        const entry = state.current;
        if (!entry || entry.id !== projectId) throw new Error("프로젝트를 다시 불러와 주세요.");
        clearTimeout(entry.timer);
        while (entry.pending) await entry.pending;
        if (entry.saved === entry.latest) return entry.version;
        const snapshot = entry.latest;
        setNotice("임시저장 중…");
        entry.pending = (async () => {
            try {
                const response = await savePortfolioDraft(entry.id, {
                    ...JSON.parse(snapshot), draftVersion: entry.version
                });
                const version = response.data.data;
                if (!version) throw new Error("임시저장 결과를 확인해 주세요.");
                entry.version = version;
                entry.saved = snapshot;
                if (entry.saved === entry.latest) {
                    tabCopy(entry.key, null);
                    if (entry === state.current) setNotice("비공개 임시저장 완료");
                } else {
                    tabCopy(entry.key, { version, content: JSON.parse(entry.latest) });
                }
                return version;
            } catch (error) {
                if (entry === state.current) setNotice(error.response?.data?.message || "임시저장 실패 · 다시 저장해 주세요.");
                throw error;
            } finally {
                entry.pending = null;
            }
        })();
        return entry.pending;
    }, [projectId]);

    useEffect(() => {
        const entry = state.current;
        if (!entry || entry.id !== projectId) return;
        if (!entry.latest && !entry.recovered) entry.saved = json;
        entry.latest = json;
        if (entry.saved === json && !entry.pending) {
            tabCopy(entry.key, null);
            return;
        }
        tabCopy(entry.key, { version: entry.version, content: JSON.parse(json) });
        setNotice("수정 중 · 비공개 자동 저장 예정");
        entry.timer = setTimeout(() => flush().catch(() => {}), 900);
        const warn = event => {
            if (entry.saved !== entry.latest || entry.pending) {
                event.preventDefault();
                event.returnValue = true;
            }
        };
        window.addEventListener("beforeunload", warn);
        return () => {
            clearTimeout(entry.timer);
            window.removeEventListener("beforeunload", warn);
        };
    }, [projectId, json, flush, generation]);

    const published = version => {
        const entry = state.current;
        entry.version = version;
        entry.saved = entry.latest;
        tabCopy(entry.key, null);
        setNotice("완료 저장됨 · 편집하면 새 초안이 만들어집니다.");
    };

    return { begin, flush, published, notice };
}
