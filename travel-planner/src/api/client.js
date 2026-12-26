const JSON_HEADERS = { 'Content-Type': 'application/json' };

async function request(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return res.json();
}

export const api = {
  getRegions: () => request('/api/regions'),
  getCategories: () => request('/api/categories'),
  getTrips: () => request('/api/trips'),
  createTrip: (payload) =>
    request('/api/trips', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload)
    }),
  updateTrip: (id, payload) =>
    request(`/api/trips/${id}`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload)
    }),
  deleteTrip: (id) =>
    request(`/api/trips/${id}`, {
      method: 'DELETE'
    }),
  getLocations: (tripId) => request(`/api/trips/${tripId}/locations`),
  createLocation: (tripId, payload) =>
    request(`/api/trips/${tripId}/locations`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload)
    }),
  updateLocation: (id, payload) =>
    request(`/api/locations/${id}`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload)
    }),
  reorderLocations: (tripId, orderedIds) =>
    request(`/api/trips/${tripId}/locations/reorder`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify({ orderedIds })
    }),
  deleteLocation: (id) =>
    request(`/api/locations/${id}`, {
      method: 'DELETE'
    }),
  getBookings: (tripId) => request(`/api/trips/${tripId}/bookings`),
  createBooking: (tripId, payload) =>
    request(`/api/trips/${tripId}/bookings`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload)
    }),
  updateBooking: (id, payload) =>
    request(`/api/bookings/${id}`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload)
    }),
  reorderBookings: (tripId, orderedIds) =>
    request(`/api/trips/${tripId}/bookings/reorder`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify({ orderedIds })
    }),
  deleteBooking: (id) =>
    request(`/api/bookings/${id}`, {
      method: 'DELETE'
    })
};
