import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { portfolioTemplate, templates } from "../utils/portfolioTemplates";
import PortfolioDocument from "./PortfolioDocument";
import "../styles/PortfolioTemplatePicker.css";

function SharedPreview({ portfolio, onChange, onClose }) {
    const dialog = useRef(null);
    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    return createPortal(
        <dialog className="portfolio-live-dialog" ref={dialog} onCancel={onClose} aria-labelledby="live-heading">
            <header>
                <h2 id="live-heading">공유 화면 미리보기</h2>
                <select value={portfolio.templateId} aria-label="미리보기 템플릿"
                    onChange={event => onChange(event.target.value)}>
                    {templates.map(template =>
                        <option key={template.id} value={template.id}>{template.label}</option>)}
                </select>
                <button type="button" onClick={onClose}>닫기</button>
            </header>
            <p className="live-note">템플릿을 바꾸면 초안에 저장됩니다. 공유 중인 내용과 조회 수는 그대로 유지됩니다.</p>
            <div key={portfolio.templateId} className="live-scroll">
                <PortfolioDocument portfolio={portfolio} preview />
            </div>
        </dialog>, document.body
    );
}

export default function PortfolioTemplatePicker({ portfolio, onChange }) {
    const [open, setOpen] = useState(false);
    const active = portfolioTemplate(portfolio.templateId);
    return (
        <div className="template-picker">
            <fieldset>
                <legend className="section-label">포트폴리오 템플릿</legend>
                <div className="template-choices">
                    {templates.map(({ id, label, hint }) => (
                        <label key={id} className={"template-option" + (active.id === id ? " chosen" : "")}>
                            <span className={"template-sketch sketch-" + id} aria-hidden="true">
                                <span className="sketch-paper">
                                    <span className="sketch-title" />
                                    <span className="sketch-meta" />
                                    <span className="sketch-text" />
                                    <span className="sketch-text" />
                                </span>
                            </span>
                            <span className="template-caption">
                                <span className="template-name">
                                    <input type="radio" name="templateId" value={id} checked={active.id === id}
                                        onChange={() => onChange(id)} aria-label={label} aria-describedby={"hint-" + id} />
                                    {label}
                                </span>
                                <span className="template-hint" id={"hint-" + id}>{hint}</span>
                            </span>
                        </label>
                    ))}
                </div>
            </fieldset>
            <div className="template-tools">
                <p>공유 화면과 PDF에 적용됩니다.</p>
                <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">
                    <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="3" />
                    </svg>
                    공유 화면 미리보기
                </button>
            </div>
            {open && <SharedPreview portfolio={portfolio} onChange={onChange} onClose={() => setOpen(false)} />}
        </div>
    );
}
