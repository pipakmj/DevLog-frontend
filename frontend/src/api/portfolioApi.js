import axiosInstance from "./axiosInstance";

export const getPortfolioBuilderProjects = (page = 0, size = 20) => {
    return axiosInstance.get(`/api/portfolio-builder/projects?page=${page}&size=${size}`);
};

export const getPortfolio = (portfolioId) => {
    return axiosInstance.get(`/api/portfolios/${portfolioId}`);
};

export const getProjectPortfolio = (projectId) => {
    return axiosInstance.get(`/api/projects/${projectId}/portfolio`);
};

export const savePortfolioDraft = (projectId, payload) =>
    axiosInstance.put(`/api/projects/${projectId}/portfolio/draft`, payload);

export const createPortfolio = (portfolioData) => {
    return axiosInstance.post("/api/portfolios", portfolioData);
};

export const updatePortfolio = (portfolioId, portfolioData) => {
    return axiosInstance.patch(`/api/portfolios/${portfolioId}`, portfolioData);
};

export const deletePortfolio = (portfolioId) => {
    return axiosInstance.delete(`/api/portfolios/${portfolioId}`);
};

export const getPortfolioAiFeedback = (portfolioData) => {
    return axiosInstance.post("/api/portfolios/ai-feedback", portfolioData, {
        timeout: 60000
    });
};

export const createPortfolioPreview = (portfolioData) => {
    return axiosInstance.post("/api/portfolios/preview", portfolioData, { responseType: "blob", timeout: 60000 });
};

export const downloadPortfolioPdf = (portfolioId, fileName) => {
    return axiosInstance.post(
        `/api/portfolios/${portfolioId}/pdf`,
        { fileName },
        {
            responseType: "blob",
            timeout: 60000
        }
    );
};

function shareToken(response, id) {
    const result = response.data.data;
    if (!result || String(result.portfolioId) !== String(id)) throw new Error("Unexpected portfolio");
    if (result.isPublic === false && !result.shareToken) return "";
    if (result.isPublic === true && typeof result.shareToken === "string" && /^[A-Za-z0-9_-]+$/.test(result.shareToken)) {
        return result.shareToken;
    }
    throw new Error("Invalid share state");
}

export const getPortfolioShare = async (id, signal) =>
    shareToken(await axiosInstance.get(`/api/portfolios/${id}/share`, { signal }), id);

export async function changePortfolioShare(id, action, expectedShareToken) {
    if (!["enable", "regenerate", "stop"].includes(action) || typeof expectedShareToken !== "string") {
        throw new Error("Check the current link first");
    }
    const isPublic = action !== "stop";
    const token = shareToken(await axiosInstance.post(`/api/portfolios/${id}/share`, {
        isPublic, regenerate: action === "regenerate", expectedShareToken,
    }), id);
    if (Boolean(token) !== isPublic || (action === "regenerate" && token === expectedShareToken)) {
        throw new Error("Share change not confirmed");
    }
    return token;
}

export const getPortfolioVersions = (id, signal) =>
    axiosInstance.get(`/api/portfolios/${id}/versions`, { signal });

export const restorePortfolioVersion = (id, versionId, draftVersion) =>
    axiosInstance.post(`/api/portfolios/${id}/versions/${encodeURIComponent(versionId)}/restore`, { draftVersion });

export const getPortfolioViews = id => axiosInstance.get(`/api/portfolios/${id}/views`);

export const getSharedPortfolio = (shareToken) => {
    return axiosInstance.get(`/api/portfolios/share/${shareToken}`, {
        _silent: true
    });
};
