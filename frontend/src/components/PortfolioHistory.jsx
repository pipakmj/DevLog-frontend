import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getPortfolioVersions } from "../api/portfolioApi";
import { portfolioTemplate } from "../utils/portfolioTemplates";
import PortfolioDocument from "./PortfolioDocument";
import "../styles/PortfolioHistory.css";

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const labels = { CURRENT: "현재 저장본", SAVED: "이전 저장본", BEFORE_RESTORE: "복원 전 초안" };
const image = item => [item?.imageUrl ?? "", item?.description ?? ""];

// Compare the editor's visible fields, ignoring server metadata, JSON key order and empty image slots.
function fields(p) {
    return {
        "제목": p.portfolioTitle ?? "",
        "템플릿": portfolioTemplate(p.templateId).id,
        "요약 정보": [p.projectPeriod, p.teamSize, p.primaryRole].map(v => String(v ?? "")),
        "개요": p.overview ?? "",
        "담당 역할": p.roles ?? "",
        "기술 스택": p.techStack ?? [],
        "주요 기능": (p.features ?? []).map(f => [f.title ?? "", f.description ?? ""]),
        "문제 해결": (p.troubleshoots ?? []).map(t => [t.issue ?? "", t.resolution ?? ""]),
        "성과": p.metrics ?? "",
        "이미지": [image(p.images?.architecture), image(p.images?.erd), ...(p.images?.ui ?? []).map(image)],
    };
}

function VersionDialog({ portfolioId, project, current, onRestore, onClose }) {
    const dialog = useRef(null);
    const [history, setHistory] = useState(null);
    const [attempt, setAttempt] = useState(0);
    const [selected, setSelected] = useState(0);
    const [error, setError] = useState("");
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        getPortfolioVersions(portfolioId, controller.signal).then(response => {
            const items = response.data.data;
            if (!Array.isArray(items) || !items.length || items.some(item =>
                !item?.id || !item.content || String(item.content.projectId) !== String(current.projectId)
            )) throw new Error("Unexpected portfolio history");
            if (!controller.signal.aborted) setHistory(items);
        }).catch(() => {
            if (!controller.signal.aborted) setError("버전 기록을 불러오지 못했습니다.");
        });
        return () => controller.abort();
    }, [portfolioId, current.projectId, attempt]);

    const close = () => {
        if (busy) return;
        dialog.current.close();
        onClose();
    };
    const choose = index => {
        setSelected(index);
        setConfirm(false);
        setError("");
    };
    const version = history?.[selected];
    const content = version?.content;
    const previous = content && fields(content);
    const editing = fields(current);
    const differences = previous ? Object.keys(previous).filter(key =>
        JSON.stringify(previous[key]) !== JSON.stringify(editing[key])) : [];
    const title = item => item.content.portfolioTitle || project?.projectName || "제목 없는 포트폴리오";
    const stamp = item => item.archivedAt ? dateFormat.format(new Date(item.archivedAt)) : "";
    const choice = item => {
        if (!item.archivedAt) return labels[item.kind] + " · " + portfolioTemplate(item.content.templateId).label;
        const short = stamp(item).slice(2).replace(/\. (\d\d)\. (\d\d)\. /, ".$1.$2 ");
        return labels[item.kind] + " · " + short;
    };
    const restore = async () => {
        setBusy(true);
        setError("");
        try {
            await onRestore(version.id);
            dialog.current.close();
            onClose(true);
        } catch (e) {
            setError(e.response?.data?.message || "복원 결과를 확인하지 못했습니다. 현재 입력은 유지됩니다.");
            setBusy(false);
            setConfirm(false);
        }
    };

    return createPortal(
        <dialog className="version-dialog" ref={dialog} aria-labelledby="version-title"
            onCancel={event => { event.preventDefault(); close(); }}>
            <header>
                <div>
                    <h2 id="version-title">버전 기록</h2>
                    <p>이전 기록은 나만 볼 수 있습니다. 최근 10개까지 보관하며 시각은 한국 시간 기준입니다.</p>
                </div>
                <button type="button" aria-label="버전 기록 닫기" disabled={busy} onClick={close}>×</button>
            </header>
            {!version ? (
                <div className="version-wait">
                    {error ? <><p role="alert">{error}</p>
                        <button type="button" onClick={() => { setError(""); setAttempt(n => n + 1); }}>다시 시도</button>
                    </> : <p role="status">저장 기록을 불러오고 있습니다…</p>}
                </div>
            ) : (
                <>
                    <div className="version-body">
                        <div className="version-list" role="group" aria-label="미리 볼 버전 선택">
                            {history.map((item, index) => (
                                <button type="button" key={item.id} aria-pressed={selected === index}
                                    disabled={busy} onClick={() => choose(index)}>
                                    <span>{labels[item.kind]}</span>
                                    <strong>{title(item)}</strong>
                                    <small>{portfolioTemplate(item.content.templateId).label}</small>
                                    {item.archivedAt && <time dateTime={item.archivedAt}>{stamp(item)}</time>}
                                </button>
                            ))}
                        </div>
                        <select className="version-select" value={selected} onChange={e => choose(Number(e.target.value))}
                            aria-label="미리 볼 버전 선택" disabled={busy}>
                            {history.map((item, index) => (
                                <option key={item.id} value={index}>{choice(item)}</option>
                            ))}
                        </select>
                        <div className="version-preview" key={version.id}>
                            <p className="version-difference" role="status">
                                {differences.length ? "편집본과 다른 항목 · " + differences.join(", ") : "현재 편집본과 내용이 같습니다."}
                            </p>
                            <PortfolioDocument preview portfolio={{
                                ...content, projectName: title(version), githubUrls: project?.githubUrls, githubUrl: project?.githubUrl,
                            }} />
                        </div>
                    </div>
                    <footer>
                        {error ? <p role="alert">{error}</p> : confirm ?
                            <p role="status">이 버전으로 초안을 바꿀까요? 지금 편집한 내용은 기록에 남고 공유본은 유지됩니다.</p> :
                            <p>비공개 초안으로만 복원됩니다. 저장 또는 공유하면 공개본에 반영됩니다.</p>}
                        {confirm ? (
                            <div className="version-actions">
                                <button type="button" disabled={busy} onClick={() => setConfirm(false)}>취소</button>
                                <button type="button" className="version-primary" disabled={busy} onClick={restore}>
                                    {busy ? "복원 중…" : "복원 확정"}
                                </button>
                            </div>
                        ) : (
                            <button type="button" className="version-primary" disabled={!differences.length}
                                onClick={() => { setConfirm(true); setError(""); }}>비공개 초안으로 복원</button>
                        )}
                    </footer>
                </>
            )}
        </dialog>, document.body
    );
}

export default function PortfolioHistory(props) {
    const [open, setOpen] = useState(false);
    const [restored, setRestored] = useState(false);
    useEffect(() => {
        if (!restored) return;
        const timer = setTimeout(() => setRestored(false), 5000);
        return () => clearTimeout(timer);
    }, [restored]);
    return (
        <div className="version-entry">
            <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
                <svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 4v6h6M3.25 10a9 9 0 1 1 .65 6M12 7v5l3 2" />
                </svg> 버전 기록
            </button>
            {restored ? <p role="status">비공개 초안으로 복원했습니다. 공유본은 유지됩니다.</p> :
                <p>이전 저장본을 확인하고 초안으로 되돌릴 수 있습니다.</p>}
            {open && <VersionDialog {...props} onClose={done => {
                setOpen(false);
                if (done) setRestored(true);
            }} />}
        </div>
    );
}
