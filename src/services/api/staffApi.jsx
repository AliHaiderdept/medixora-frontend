import API from "./api";

export const getStaff = () => API.get("/staff");

export const getAvailability = () => API.get("/availability");

export const setAvailability = (data) =>
  API.post("/availability", data);

export const deleteAvailability = (id) =>
  API.delete(`/availability/${id}`);