import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getSharedPortfolio } from "../api/portfolioApi";
import LoadingSpinner from "../components/LoadingSpinner";
import PortfolioDocument from "../components/PortfolioDocument";

export default function PortfolioShared() {
    const { shareToken } = useParams();
    const [result, setResult] = useState(null);

    useEffect(() => {
        let active = true;
        getSharedPortfolio(shareToken).then(response => {
            if (active) setResult({ shareToken, portfolio: response?.data?.data ?? response?.data });
        }).catch(error => {
            if (!active) return;
            const unavailable = error.response?.status === 404;
            const message = error.response?.data?.message || (unavailable
                ? "공유가 중단됐거나 주소가 바뀌었을 수 있습니다."
                : "포트폴리오를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
            setResult({ shareToken, error: message, unavailable });
        });
        return () => { active = false; };
    }, [shareToken]);

    if (result?.shareToken !== shareToken) return <div className="case-loading"><LoadingSpinner /></div>;
    if (result.error) return (
        <div className="case-error">
            <h2>공유 포트폴리오를 열 수 없습니다.</h2>
            <p>{result.error}</p>
            {result.unavailable && <p>작성자에게 최신 링크를 요청해 주세요.</p>}
            <Link to="/">홈으로 돌아가기</Link>
        </div>
    );
    return <PortfolioDocument portfolio={result.portfolio} />;
}
