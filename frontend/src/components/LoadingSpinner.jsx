import { useEffect, useState } from "react";
import "../styles/LoadingSpinner.css";

export default function LoadingSpinner({ message = "데이터를 불러오는 중입니다..." }) {
    const [slow, setSlow] = useState(false);
    useEffect(() => {
        const timer = setTimeout(() => setSlow(true), 5000);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="loading-overlay">
            <div className="spinner-wrapper">
                <div className="loading-spinner">
                    <div className="dot1"></div>
                    <div className="dot2"></div>
                </div>
                <p className="loading-text" role="status">
                    {message}
                    {slow && <><br />오랜만에 접속하면 서버가 시작되는 데 1분 정도 걸릴 수 있습니다.</>}
                </p>
            </div>
        </div>
    );
}
