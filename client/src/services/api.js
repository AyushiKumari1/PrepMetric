import axios from "axios";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
    withCredentials: true,
});

api.interceptors.request.use(
    function(config) {
        // Public auth endpoints must work even when this browser has an old
        // token from a different server instance or JWT signing key.
        const requestPath = new URL(config.url || "", config.baseURL || api.defaults.baseURL).pathname;
        const isPublicAuthRequest = /^\/api\/auth\/(?:login|register|oauth\/session|(?:google|github|microsoft)(?:\/callback)?)\/?$/.test(requestPath);
        if (isPublicAuthRequest) {
            if (config.headers) {
                delete config.headers.Authorization;
                delete config.headers.authorization;
            }
            return config;
        }

        let token = null;
        try {
            token = localStorage.getItem("token");
        } catch {
            token = null;
        }

        if (token) {
            config.headers.Authorization = "Bearer " + token;
        }

        return config;
    },
    function(error) {
        return Promise.reject(error);
    }
);

export default api;
