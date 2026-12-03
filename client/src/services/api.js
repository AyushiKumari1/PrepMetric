import axios from "axios";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
    withCredentials: true,
});

api.interceptors.request.use(
    function(config) {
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
