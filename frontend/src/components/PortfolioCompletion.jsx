import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "../styles/PortfolioCompletion.css";

function focusField(target) {
    const control = document.getElementById(target);
    control?.focus({ preventScroll: true });
    control?.scrollIntoView?.({ block: "center" });
}

function Guide({ report, onClose }) {
    const dialog = useRef(null);
    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    const dismiss = () => {
        dialog.current.close();
        onClose();
    };
    const jump = target => {
        dismiss();
        focusField(target);
    };
    return createPortal(
        <dialog ref={dialog} className="completion-guide" aria-labelledby="guide-title" onCancel={event => { event.preventDefault(); dismiss(); }}>
            <header>
                <div>
                    <h2 id="guide-title">항목별 작성 가이드</h2>
                    <p>작성 완성도 {report.score}점 · 항목을 누르면 입력칸으로 이동합니다.</p>
                </div>
                <button type="button" aria-label="작성 가이드 닫기" onClick={dismiss}>×</button>
            </header>
            <div className="guide-scroll">
                <ol>
                    {report.sections.map((item, index) => {
                        const done = item.points === item.max;
                        return (
                            <li key={item.key}>
                                <button type="button" className={"guide-row" + (done ? " complete" : "")}
                                    onClick={() => jump(item.target)}>
                                    <span className="guide-icon" aria-hidden="true">{done ? "✓" : index + 1}</span>
                                    <strong>{item.label}</strong>
                                    <span className="guide-points">{item.points} / {item.max}점</span>
                                    <span className="guide-tip">{item.hint}</span>
                                    <span className="guide-arrow" aria-hidden="true">›</span>
                                </button>
                            </li>
                        );
                    })}
                </ol>
                <p className="guide-note">입력 여부에 따라 100점 만점으로 계산합니다. 주요 기능과 문제 해결은 작성 중인 행에 빈칸이 있으면 각각 10점까지 받습니다. 완전히 빈 행은 제외합니다.</p>
            </div>
        </dialog>, document.body
    );
}

export default function PortfolioCompletion({ report, disabled, open, setOpen }) {
    const { score, completed, sections, next } = report;
    return (
        <section className={"completion-panel" + (next ? "" : " complete")} aria-label="포트폴리오 작성 현황">
            <div className="completion-heading">
                <h3>작성 완성도</h3>
                <strong aria-live="polite" aria-atomic="true">{score}<small>점</small></strong>
            </div>
            <progress aria-label="작성 완성도" value={score} max={100} />
            <div className="completion-meta">
                <span>{sections.length}개 중 {completed}개 완료</span>
                <button type="button" onClick={() => setOpen(true)} disabled={disabled} aria-haspopup="dialog">
                    항목별 가이드 <span aria-hidden="true">›</span>
                </button>
            </div>
            {next ? (
                <button type="button" className="completion-next" disabled={disabled}
                    onClick={() => focusField(next.target)}>
                    <strong>다음은 {next.label}</strong><span aria-hidden="true">→</span>
                    <small>{next.hint}</small>
                </button>
            ) : (
                <p className="completion-done">모든 항목을 채웠습니다. 공유 전에 미리보기로 내용을 확인해 보세요.</p>
            )}
            {open && <Guide report={report} onClose={() => setOpen(false)} />}
        </section>
    );
}
