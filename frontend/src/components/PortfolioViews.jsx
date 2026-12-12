import { useState } from "react";
import { getPortfolioViews } from "../api/portfolioApi";

export default function PortfolioViews({ id }) {
    const [report, setReport] = useState(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const load = async () => {
        setLoading(true);
        setError("");
        try {
            const { data } = await getPortfolioViews(id);
            setReport(data.data);
        } catch {
            setError("통계를 불러올 수 없습니다. 잠시 뒤 다시 시도해 주세요.");
        } finally {
            setLoading(false);
        }
    };
    const days = report?.days || [];
    const peak = Math.max(1, ...days.map(day => day.views));
    const recent = days.reduce((sum, day) => sum + day.views, 0);
    return (
        <section className="portfolio-views" aria-label="공유 조회 통계">
            <button type="button" onClick={load} disabled={loading}>
                {loading ? "조회 중…" : report ? "조회 통계 새로고침" : "공유 조회 통계 보기"}
            </button>
            {error && <p role="alert">{error}</p>}
            {report && <>
                <dl>
                    <div><dt>오늘</dt><dd>{report.today.toLocaleString()}</dd></div>
                    <div><dt>30일</dt><dd>{recent.toLocaleString()}</dd></div>
                    <div><dt>누적</dt><dd>{report.total.toLocaleString()}</dd></div>
                </dl>
                <div className="view-series" aria-hidden="true">
                    {days.map(day => <span key={day.date} title={day.date + " · " + day.views + "회"}
                        style={{ height: (day.views / peak) * 100 + "%" }} />)}
                </div>
                <small>최근 30일 · 한국 시간 기준입니다. 공유 페이지를 다시 열면 조회 수가 늘어납니다.</small>
                <details>
                    <summary>날짜별 조회 수</summary>
                    <ol>{[...days].reverse().map(day =>
                        <li key={day.date}><time dateTime={day.date}>{day.date}</time><b>{day.views}회</b></li>)}</ol>
                </details>
            </>}
        </section>
    );
}
