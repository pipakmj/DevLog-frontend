import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { loadPortfolioRecords } from "../api/portfolioRecords";
import { suggestFromRecords } from "../utils/recordDraft";
import "../styles/PortfolioRecordDraft.css";

const sections = [
    ["overview", "프로젝트 개요"],
    ["roles", "담당 역할"],
    ["features", "주요 기능"],
    ["troubleshoots", "문제 해결"],
    ["metrics", "성과와 지표"],
    ["techStack", "기술 스택 후보 · TIL 태그"],
];

function Sources({ source }) {
    return (
        <div className="record-sources">
            {(source.links || [source]).map(link => (
                <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                    {link.label}<span aria-hidden="true"> ↗</span>
                </a>
            ))}
        </div>
    );
}

function RecordReview({ form, onApply, onClose }) {
    const dialog = useRef(null);
    const [snapshot] = useState(form);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [selected, setSelected] = useState([]);
    const items = result?.items ?? [];

    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        loadPortfolioRecords(snapshot.projectId, signal).then(records => {
            if (signal.aborted) return;
            const proposals = suggestFromRecords(records, snapshot);
            setResult({
                items: proposals, posts: records.posts.length, commits: records.commits.length,
                failed: records.failed, skipped: records.skipped,
            });
            // A TIL tag is not necessarily a technology used on this project.
            setSelected(proposals.filter(item => item.field !== "techStack").map(item => item.id));
        }).catch(() => {
            if (!signal.aborted) setError(true);
        });
        return () => controller.abort();
    }, [snapshot, attempt]);

    const toggle = id => setSelected(prev => prev.includes(id) ? prev.filter(value => value !== id) : [...prev, id]);
    const all = items.length === selected.length;
    return createPortal(
        <dialog className="record-review" ref={dialog} onCancel={onClose} aria-labelledby="review-title">
            <header>
                <div>
                    <h2 id="review-title">기록에서 찾은 초안</h2>
                    <p>빈 항목과 새로운 내용만 제안합니다. 출처를 확인하고 반영할 내용을 선택하세요.</p>
                </div>
                <button type="button" onClick={onClose} aria-label="초안 검토 닫기">×</button>
            </header>
            <div className="record-scroll">
                {error ? (
                    <div className="record-empty">
                        <p role="alert">프로젝트 기록을 불러오지 못했습니다. 입력한 내용은 유지됩니다.</p>
                        <button type="button" onClick={() => { setError(false); setAttempt(value => value + 1); }}>
                            다시 시도
                        </button>
                    </div>
                ) : !result ? (
                    <p className="record-empty" role="status">프로젝트와 연결된 기록을 읽고 있습니다…</p>
                ) : (
                    <>
                        <div className="record-summary">
                            <span>내 TIL <b>{result.posts}건</b></span>
                            <span>공개 커밋 <b>{result.commits}건</b></span>
                            {items.length > 0 && <button type="button" onClick={() => setSelected(all ? [] : items.map(item => item.id))}>
                                {all ? "전체 해제" : "전체 선택"}
                            </button>}
                        </div>
                        {result.failed.length > 0 && (
                            <p className="record-warning" role="status">
                                {result.failed.join(", ")} 저장소는 읽지 못했습니다. 가져온 기록만 표시합니다.
                            </p>
                        )}
                        {result.skipped > 0 && <p className="record-warning">연결 순서상 처음 5개 저장소를 확인했습니다. 나머지 {result.skipped}개는 제외했습니다.</p>}
                        {items.length === 0 && (
                            <p className="record-empty">추가할 내용이 없습니다. 이미 작성한 내용과 중복되는 항목은 제외합니다.
                                TIL에 ‘문제’와 ‘해결’을 구분해 적으면 문제 해결 항목으로 제안됩니다.</p>
                        )}
                        {sections.map(([field, heading]) => {
                            const group = items.filter(item => item.field === field);
                            if (!group.length) return null;
                            return (
                                <fieldset key={field}>
                                    <legend>{heading}</legend>
                                    {group.map(item => (
                                        <div className="record-item" key={item.id}>
                                            <label>
                                                <input type="checkbox" checked={selected.includes(item.id)}
                                                    onChange={() => toggle(item.id)} />
                                                <span>{item.text}
                                                    {item.detail && <small>{field === "troubleshoots" && "해결 · "}{item.detail}</small>}
                                                </span>
                                            </label>
                                            <Sources source={item.source} />
                                        </div>
                                    ))}
                                </fieldset>
                            );
                        })}
                    </>
                )}
            </div>
            <footer>
                <p>비공개 초안에만 반영됩니다. 출처 링크는 포함되지 않습니다.</p>
                <button type="button" className="record-apply" disabled={!selected.length}
                    onClick={() => onApply(items.filter(item => selected.includes(item.id)))}>
                    {selected.length}개 반영하기
                </button>
            </footer>
        </dialog>, document.body
    );
}

export default function PortfolioRecordDraft({ form, onApply }) {
    const [open, setOpen] = useState(false);
    const [count, setCount] = useState(0);
    return (
        <div className="record-invite">
            <div>
                <h3>GitHub 커밋과 내 TIL로 시작하기</h3>
                <p>최근 TIL 20건과 공개 저장소 최대 5개의 최근 커밋을 살펴봅니다. 외부 AI에 기록을 보내지 않습니다.</p>
                {count > 0 && <p role="status">초안에 {count}개를 반영했습니다. 아래에서 편집할 수 있습니다.</p>}
            </div>
            <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>기록으로 초안 만들기</button>
            {open && <RecordReview form={form} onClose={() => setOpen(false)} onApply={items => {
                onApply(items);
                setCount(items.length);
                setOpen(false);
            }} />}
        </div>
    );
}
