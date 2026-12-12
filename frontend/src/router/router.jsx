import { createBrowserRouter } from "react-router-dom";
import Layout from "../components/Layout";
import Home from "../pages/Home";
import Signin from "../pages/Signin";
import ProjectList from "../pages/ProjectList";
import ProjectDetail from "../pages/ProjectDetail";
import PostList from "../pages/PostList";
import PostDetail from "../pages/PostDetail";
import ProtectedRoute from "../components/ProtectedRoute";
import { lazy, Suspense } from 'react';
import LoadingSpinner from '../components/LoadingSpinner';

const Signup = lazy(() => import('../pages/Signup.jsx'));
const MyPage = lazy(() => import('../pages/MyPage.jsx'));
const ProjectForm = lazy(() => import('../pages/ProjectForm.jsx'));
const FindPassword = lazy(() => import('../pages/FindPassword.jsx'));
const ResetPassword = lazy(() => import('../pages/ResetPassword.jsx'));
const Terms = lazy(() => import('../pages/Terms.jsx'));
const TechTrends = lazy(() => import('../pages/TechTrends.jsx'));
const PortfolioBuilder = lazy(() => import('../pages/PortfolioBuilder.jsx'));
const PortfolioShared = lazy(() => import('../pages/PortfolioShared.jsx'));
const PostWrite = lazy(() => import('../pages/PostWrite.jsx'));

export const router = createBrowserRouter([
    {
        path: "/",
        element: <Layout />,
        children: [
            {
                index: true,
                element: <Home />
            },
            {
                path: "/signin",
                element: <Signin />
            },
            {
                path: "/signup",
                element: <Signup />
            },
            {
                path: "/forgot-password",
                element: <FindPassword />
            },
            {
                path: "/passwordreset",
                element: <ResetPassword />
            },
            {
                path: "/mypage",
                element: <ProtectedRoute><MyPage /></ProtectedRoute>
            },
            {
                path: "/projectlist",
                element: <ProjectList />
            },
            {
                path: "/project/:projectId",
                element: <ProjectDetail />
            },
            {
                path: "/project/add",
                element: <ProtectedRoute><ProjectForm /></ProtectedRoute>
            },
            {
                path: "/project/edit/:projectId",
                element: <ProtectedRoute><ProjectForm /></ProtectedRoute>
            },
            {
                path: "/portfolio/builder",
                element: <ProtectedRoute><PortfolioBuilder /></ProtectedRoute>
            },
            {
                path: "/posts",
                element: <PostList />
            },
            {
                path: "/posts/write",
                element: <ProtectedRoute><PostWrite /></ProtectedRoute>
            },
            {
                path: "/posts/edit/:postId",
                element: <ProtectedRoute><PostWrite /></ProtectedRoute>
            },
            {
                path: "/posts/:postId",
                element: <PostDetail />
            },
            {
                path: "/terms",
                element: <Terms />
            },
            {
                path: "/trends",
                element: <TechTrends />
            },
        ]
    },
    {
        path: "/portfolio/share/:shareToken",
        element: (
            <Suspense fallback={<div className="loading-screen"><LoadingSpinner /></div>}>
                <PortfolioShared />
            </Suspense>
        )
    }
]);
