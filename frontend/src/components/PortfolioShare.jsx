import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getPortfolioShare, changePortfolioShare } from "../api/portfolioApi";
import "../styles/PortfolioShare.css";

const actions = {
    stop: {
        label: "공유 중단",
        question: "이 링크로 공유를 중단할까요?",
        detail: "현재 주소로는 더 이상 열 수 없습니다. 다시 공유하면 새 주소가 발급됩니다.",
        result: "공유를 중단했습니다. 기존 링크는 사용할 수 없습니다.",
    },
    regenerate: {
        label: "링크 재발급",
        question: "공유 주소를 바꿀까요?",
        detail: "기존 링크는 즉시 중단됩니다. 계속 공유할 사람에게 새 주소를 전달해 주세요.",
        result: "새 주소를 발급했습니다. 기존 링크는 사용할 수 없습니다.",
    },
    enable: {
        label: "저장본 공유 시작",
        question: "마지막 저장본을 공유할까요?",
        detail: "새 링크를 가진 사람은 누구나 마지막으로 저장한 내용을 볼 수 있습니다. 편집 중인 초안은 비공개로 유지됩니다.",
        result: "저장본을 공유했습니다. 새 주소를 복사해 주세요.",
    },
};

function ShareDialog({ id, token, onChange, modal, onClose }) {
    const dialog = useRef(null);
    const input = useRef(null);
    const cancel = useRef(null);
    const [loading, setLoading] = useState(!modal.issued);
    const [retry, setRetry] = useState(0);
    const [action, setAction] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(modal.warning || "");
    const [error, setError] = useState("");

    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    useEffect(() => {
        if (modal.issued && !retry) return;
        const controller = new AbortController();
        const { signal } = controller;
        getPortfolioShare(id, signal).then(value => {
            if (!signal.aborted) onChange(value);
        }).catch(() => {
            if (signal.aborted) return;
            onChange(null);
            setError("공유 상태를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.");
        }).finally(() => {
            if (!signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [id, onChange, modal.issued, retry]);

    useEffect(() => {
        if (action) cancel.current?.focus();
    }, [action]);

    const close = () => {
        if (busy) return;
        dialog.current.close();
        onClose();
    };
    const url = token ? window.location.origin + "/portfolio/share/" + encodeURIComponent(token) : "";
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            setMessage("링크를 복사했습니다.");
        } catch {
            input.current?.select();
            setMessage("주소를 선택했습니다. 복사 메뉴 또는 Ctrl+C를 사용해 주세요.");
        }
    };
    const apply = async () => {
        setBusy(true);
        setMessage("");
        try {
            const next = await changePortfolioShare(id, action, token);
            onChange(next);
            setMessage(actions[action].result);
        } catch (e) {
            // Never display an old address as valid after a conflict or a lost response.
            onChange(null);
            setError(e.response?.data?.message || "공유 변경 결과를 확인하지 못했습니다. 최신 상태를 확인해 주세요.");
        } finally {
            setBusy(false);
            setAction("");
        }
    };

    return createPortal(
        <dialog className="share-dialog" aria-labelledby="share-heading" ref={dialog}
            onCancel={event => { event.preventDefault(); close(); }}>
            <header>
                <h2 id="share-heading">공유 링크 관리</h2>
                <button type="button" disabled={busy} aria-label="공유 링크 관리 닫기" onClick={close}>×</button>
            </header>
            {loading ? <p role="status">공유 상태를 확인하고 있습니다…</p> :
                error ? (
                    <>
                        <p role="alert">{error}</p>
                        <button type="button" className="share-primary" onClick={() => {
                            setError(""); setMessage(""); setLoading(true); setRetry(n => n + 1);
                        }}>최신 상태 확인</button>
                    </>
                ) : action ? (
                    <div className="share-confirm">
                        <h3>{actions[action].question}</h3>
                        <p>{actions[action].detail}</p>
                        <div className="share-buttons">
                            <button type="button" ref={cancel} disabled={busy} onClick={() => setAction("")}>취소</button>
                            <button type="button" disabled={busy} className={action === "stop" ? "share-stop" : "share-primary"}
                                onClick={apply}>{busy ? "변경 중…" : actions[action].label + " 확인"}</button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="share-summary">
                            <strong className={token ? "share-active" : ""}>{token ? "공유 중" : "비공개"}</strong>
                            <p>{token ? "링크가 있는 사람은 누구나 저장본을 볼 수 있습니다." : "현재 사용할 수 있는 공유 링크가 없습니다."}</p>
                        </div>
                        {token && (
                            <>
                                <div className="share-address">
                                    <textarea rows={4} readOnly ref={input} value={url} className="share-url-input" spellCheck={false}
                                        aria-label="공유 주소" onFocus={event => event.target.select()} />
                                    <button type="button" className="share-primary" onClick={copy}>링크 복사</button>
                                </div>
                                <a href={url} className="share-open" target="_blank" rel="noopener noreferrer">새 탭에서 열기 ↗</a>
                            </>
                        )}
                        {message && <p className="share-notice" role="status">{message}</p>}
                        <p className="share-hint">링크를 변경해도 편집 중인 초안, 버전 기록, 조회 수는 유지됩니다.</p>
                        <div className="share-buttons">
                            {token ? (
                                <>
                                    <button type="button" onClick={() => setAction("regenerate")}>링크 재발급</button>
                                    <button type="button" className="share-danger" onClick={() => setAction("stop")}>공유 중단</button>
                                </>
                            ) : (
                                <button type="button" className="share-primary" onClick={() => setAction("enable")}>
                                    저장본 공유 시작
                                </button>
                            )}
                        </div>
                    </>
                )}
        </dialog>, document.body
    );
}

export default function PortfolioShare({ id, token, onChange, modal, setModal, disabled }) {
    return (
        <div className="share-manager">
            <button type="button" className="share-toggle" aria-haspopup="dialog"
                onClick={() => setModal({})} disabled={disabled}>
                <span className={token ? "share-active" : ""}>{token === null ? "확인 필요" : token ? "공유 중" : "비공개"}</span>
                공유 링크 관리 <span aria-hidden="true">›</span>
            </button>
            {modal && <ShareDialog id={id} token={token} onChange={onChange} modal={modal} onClose={() => setModal(null)} />}
        </div>
    );
}
