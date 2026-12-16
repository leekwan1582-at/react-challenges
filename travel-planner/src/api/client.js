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
    })
};
