import { Outlet, useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { Suspense, useEffect } from "react";
import LoadingSpinner from "./LoadingSpinner";

export default function Layout() {
    const { pathname, hash } = useLocation();

    useEffect(() => {
        if (hash) {
            const element = document.getElementById(hash.replace("#", ""));
            if (element) {
                setTimeout(() => {
                    element.scrollIntoView({ behavior: "smooth" });
                }, 100);
            }
        } else { 
            window.scrollTo(0, 0);
        }
     },[pathname, hash])
    return (
        <div className="app-layout">
            <Navbar />
            <main className="main-content">
                <Suspense fallback={<LoadingSpinner message="화면을 불러오는 중입니다..." />}>
                    <Outlet />
                </Suspense>
            </main>
            <Footer />
        </div>
    );
}
