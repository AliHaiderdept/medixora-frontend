//authApi.js

import API from "./api";

export const registerApi = (data) => API.post("/register", data);

export const loginApi = (data) => API.post("/login", data);

export const logoutApi = () => API.post("/logout");

export const getUserApi = () => API.get("/user");

export const getUsersApi = () => API.get("/users");