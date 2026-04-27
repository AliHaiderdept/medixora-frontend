import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  getUserApi,
  loginApi,
  logoutApi,
  registerApi,
  getUsersApi,
} from "../services/api/authApi.jsx";
import {
  createService,
  deleteService as deleteServiceApi,
  getServices,
  updateService as updateServiceApi,
} from "../services/api/serviceApi.jsx";
import {
  createAppointment,
  deleteAppointment,
  getAppointments,
  updateAppointment,
} from "../services/api/appointmentApi.jsx";
import {
  deleteAvailability,
  getAvailability,
  getStaff,
  setAvailability,
} from "../services/api/staffApi.jsx";

const AppContext = createContext(null);

const TOKEN_KEY = "medixora_token";
const USER_KEY = "medixora_current_user";

function normalizeAvailability(item) {
  return {
    id: item.id,
    staffId: item.staffId ?? item.staff_id,
    day: item.day,
    slot: item.slot,
  };
}

function normalizeBooking(item) {
  return {
    id: item.id,
    customerId: item.customerId ?? item.customer_id,
    customerName: item.customerName ?? item.customer_name,
    serviceId: item.serviceId ?? item.service_id,
    serviceTitle: item.serviceTitle ?? item.service_title,
    date: item.date,
    day: item.day,
    slot: item.slot,
    status: item.status,
    assignedStaffId: item.assignedStaffId ?? item.assigned_staff_id,
    createdAt: item.createdAt ?? item.created_at,
  };
}

export function AppProvider({ children }) {
  const [users, setUsers] = useState([]);
  const [staff, setStaff] = useState([]);
  const [services, setServices] = useState([]);
  const [availability, setAvailabilityState] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = localStorage.getItem(USER_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const activeServices = useMemo(
    () => services.filter((s) => s.status === "active"),
    [services],
  );

  const persistUser = (user) => {
    setCurrentUser(user);

    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
      return;
    }

    localStorage.removeItem(USER_KEY);
  };

  const fetchServices = async () => {
    const res = await getServices();
    setServices(res.data || []);
  };

  const fetchAvailability = async () => {
    const res = await getAvailability();
    setAvailabilityState((res.data || []).map(normalizeAvailability));
  };

  const fetchAppointments = async () => {
    const res = await getAppointments();
    const normalized = (res.data || []).map(normalizeBooking);
    setAppointments(normalized);
    setBookings(normalized);
  };

  const fetchStaff = async () => {
    const res = await getStaff();
    setStaff(res.data || []);
  };

  const fetchUsers = async () => {
    if (!currentUser || currentUser.role !== "Admin") {
      return;
    }

    try {
      const res = await getUsersApi();
      setUsers(res.data || []);
    } catch {
      // Ignore in non-admin sessions.
    }
  };

  const refreshCoreData = async () => {
    await Promise.all([fetchServices(), fetchAvailability(), fetchAppointments(), fetchStaff()]);
  };

  const registerUser = async (data) => {
    const res = await registerApi(data);
    const token = res.data?.token;
    const user = res.data?.user;

    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    }

    persistUser(user ?? null);

    await refreshCoreData();

    if (user?.role === "Admin") {
      await fetchUsers();
    }

    return { ok: true, user, ...res.data };
  };

  const loginUser = async (data) => {
    const res = await loginApi(data);
    const token = res.data?.token;
    const user = res.data?.user;

    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    }

    persistUser(user ?? null);

    await refreshCoreData();

    if (user?.role === "Admin") {
      await fetchUsers();
    }

    return { ok: true, user, ...res.data };
  };

  const logoutUser = async () => {
    try {
      await logoutApi();
    } catch {
      // Ignore logout errors and continue local cleanup.
    }

    localStorage.removeItem(TOKEN_KEY);
    persistUser(null);
    setUsers([]);
  };

  const addService = async (data) => {
    await createService(data);
    await fetchServices();
  };

  const updateService = async (id, data) => {
    await updateServiceApi(id, data);
    await fetchServices();
  };

  const deleteService = async (id) => {
    await deleteServiceApi(id);
    await fetchServices();
  };

  const setStaffAvailability = async (staffId, day, slot) => {
    const payload = {
      staff_id: staffId,
      day,
      slot,
    };

    try {
      await setAvailability(payload);
      await fetchAvailability();
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        message: error?.response?.data?.message || "Unable to set availability.",
      };
    }
  };

  const removeAvailability = async (id) => {
    await deleteAvailability(id);
    await fetchAvailability();
  };

  const createBooking = async (data) => {
    const payload = {
      customer_id: data.customerId,
      customer_name: data.customerName,
      service_id: data.serviceId,
      service_title: data.serviceTitle,
      date: data.date,
      day: data.day,
      slot: data.slot,
    };

    try {
      const res = await createAppointment(payload);
      await fetchAppointments();

      return {
        ok: true,
        booking: normalizeBooking(res.data),
      };
    } catch (error) {
      return {
        ok: false,
        message: error?.response?.data?.message || "Unable to create booking.",
      };
    }
  };

  const updateBookingStatus = async (id, status) => {
    await updateAppointment(id, { status });
    await fetchAppointments();
  };

  const cancelBooking = async (id) => {
    await deleteAppointment(id);
    await fetchAppointments();
  };

  useEffect(() => {
    const bootstrap = async () => {
      const token = localStorage.getItem(TOKEN_KEY);

      await refreshCoreData();

      if (!token) {
        return;
      }

      try {
        const res = await getUserApi();
        const user = res.data;
        persistUser(user);

        if (user?.role === "Admin") {
          await fetchUsers();
        }
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        persistUser(null);
      }
    };

    bootstrap();
  }, []);

  useEffect(() => {
    if (currentUser?.role === "Admin") {
      fetchUsers();
    }
  }, [currentUser]);

  const value = {
    users: users.length > 0 ? users : staff,
    staff,
    currentUser,
    services,
    activeServices,
    availability,
    bookings,
    appointments,
    registerUser,
    loginUser,
    logoutUser,
    addService,
    updateService,
    deleteService,
    setStaffAvailability,
    removeAvailability,
    createBooking,
    updateBookingStatus,
    cancelBooking,
    fetchServices,
    fetchAppointments,
    fetchAvailability,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error("useApp must be used inside AppProvider");
  }

  return context;
}
