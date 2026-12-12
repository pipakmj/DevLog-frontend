import { Link } from "react-router-dom";
import { AuthContext } from "../context/AuthContext"
import { useContext, useEffect, useRef, useState } from "react";

export default function Navbar() {
    const { isLoggedIn, user, logout } = useContext(AuthContext);
    const [expanded, setExpanded] = useState(false);
    const nav = useRef(null);
    const toggle = useRef(null);

    useEffect(() => {
        if (!expanded) return;
        function dismiss(event) {
            if (!nav.current?.contains(event.target)) setExpanded(false);
        }
        function escape(event) {
            if (event.key === "Escape") {
                setExpanded(false);
                toggle.current?.focus();
            }
        }
        document.addEventListener("pointerdown", dismiss);
        document.addEventListener("focusin", dismiss);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("pointerdown", dismiss);
            document.removeEventListener("focusin", dismiss);
            document.removeEventListener("keydown", escape);
        };
    }, [expanded]);

    return (
        <nav className="navbar" ref={nav} aria-label="주 메뉴">
            <Link to="/" className="nav-logo" onClick={() => setExpanded(false)}>DevLog</Link>
            <button className="nav-toggle" type="button" ref={toggle} aria-expanded={expanded}
                aria-controls="nav-links" onClick={() => setExpanded(open => !open)}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
                    strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d={expanded ? "M5 5L19 19M5 19L19 5" : "M3 5H21M3 12H21M3 19H21"} />
                </svg>
                {expanded ? "닫기" : "메뉴"}
            </button>
            <div className="nav-links" id="nav-links" onClick={event => {
                if (event.target.closest("a,button")) setExpanded(false);
            }}>
                <Link to="/#features">Features</Link>
                <Link to="/projectlist">Projects</Link>
                <Link to="/posts">Posts</Link>
                <Link to="/trends">Trends</Link>
                <Link to="/portfolio/builder">Portfolio</Link>
                {isLoggedIn && user ? (
                    <div className="user-nav-group">
                        <Link to="/mypage" className="user-nickname">{user?.nickname}님</Link>
                        <button className="logout-btn" onClick={logout}>
                            Logout
                        </button>
                    </div>
                ) : (
                    <Link to="/signin" className="login-link">Login</Link>
                )}
            </div>
        </nav>
    );
}
