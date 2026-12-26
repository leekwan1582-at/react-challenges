import { useState, useEffect, useCallback } from "react"
import "bootstrap/dist/css/bootstrap.min.css"
import Map from "./Map"
import LocationList from "./LocationList"
import { api } from "./api/client"
import { downloadTripReport, formatBookingDateRange } from "./utils/tripReport"
import "./App.css"

const STORAGE_KEY = "travel_planner_locations"

const BOOKING_STATUS_META = {
  confirmed: { label: 'Confirmed', badgeClass: 'bg-success' },
  pending: { label: 'Pending', badgeClass: 'bg-warning text-dark' },
  not_booked: { label: 'Not Booked', badgeClass: 'bg-danger' },
  optional: { label: 'Optional', badgeClass: 'bg-info text-dark' },
  cancelled: { label: 'Cancelled', badgeClass: 'bg-secondary' }
}

const BOOKING_TYPES = [
  'flight',
  'train',
  'hotel',
  'car',
  'attraction',
  'restaurant',
  'tour',
  'other'
]

const emptyBookingForm = {
  id: null,
  title: '',
  location_id: '',
  booking_date: '',
  end_date: '',
  booking_type: 'other',
  provider: '',
  reference_no: '',
  cost_cny: '',
  status: 'pending',
  notes: ''
}

const initialLocations = [
  { id: 1, name: 'Marina Bay Sands', address: '10 Bayfront Ave, Singapore 018956', lat: '1.2838', lng: '103.8591', visit_date: null, sort_order: 1 },
  { id: 2, name: 'Gardens by the Bay', address: '18 Marina Gardens Dr, Singapore 018953', lat: '1.2816', lng: '103.8636', visit_date: null, sort_order: 2 },
  { id: 3, name: 'Singapore Zoo', address: '80 Mandai Lake Rd, Singapore 729826', lat: '1.4043', lng: '103.7930', visit_date: null, sort_order: 3 },
  { id: 4, name: 'Sentosa Island', address: 'Sentosa Island, Singapore 099981', lat: '1.2494', lng: '103.8303', visit_date: null, sort_order: 4 },
  { id: 5, name: 'Chinatown', address: 'Chinatown, Singapore', lat: '1.2838', lng: '103.8434', visit_date: null, sort_order: 5 }
]

function loadLocalLocations() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      const parsed = JSON.parse(stored)
      if (Array.isArray(parsed)) return parsed
    }
  } catch (e) {
    console.error("Failed to load locations from localStorage", e)
  }
  return initialLocations
}

export default function App() {
  const [useBackend, setUseBackend] = useState(false)
  const [trips, setTrips] = useState([])
  const [regions, setRegions] = useState([
    { id: 1, name: '大理白族自治州' },
    { id: 2, name: '丽江市' },
    { id: 3, name: '昆明市' },
    { id: 4, name: '其他' }
  ])
  const [categories, setCategories] = useState([
    { id: 1, name: '景点' },
    { id: 2, name: '交通' },
    { id: 3, name: '住宿' },
    { id: 4, name: '餐饮' },
    { id: 5, name: '其他' }
  ])
  const [activeTripId, setActiveTripId] = useState(null)
  const [locations, setLocations] = useState(loadLocalLocations)
  const [selectedCoords, setSelectedCoords] = useState(null)
  const [searchPrefill, setSearchPrefill] = useState(null)
  const [activeLocation, setActiveLocation] = useState(null)

  // Trip modal state: null | { mode: 'create' | 'edit', title: string, description: string }
  const [tripModal, setTripModal] = useState(null)
  const [showReportMenu, setShowReportMenu] = useState(false)

  // Bookings state
  const [bookings, setBookings] = useState([])
  const [showBookingsModal, setShowBookingsModal] = useState(false)
  const [bookingForm, setBookingForm] = useState(emptyBookingForm)

  // Load trips from MariaDB backend if available
  const loadTrips = useCallback(async () => {
    try {
      const data = await api.getTrips()
      if (Array.isArray(data)) {
        setUseBackend(true)
        setTrips(data)
        if (data.length > 0) {
          setActiveTripId((prev) => (prev && data.some((t) => t.id === prev) ? prev : data[0].id))
        } else {
          setActiveTripId(null)
          setLocations([])
          setBookings([])
        }
      }
    } catch {
      // Backend not running — stay in localStorage mode
      setUseBackend(false)
    }
  }, [])

  useEffect(() => {
    loadTrips()
    api.getRegions().then((data) => Array.isArray(data) && setRegions(data)).catch(() => {})
    api.getCategories().then((data) => Array.isArray(data) && setCategories(data)).catch(() => {})
  }, [loadTrips])

  // Load locations and bookings for active trip when using backend
  useEffect(() => {
    if (!useBackend || !activeTripId) {
      setBookings([])
      return
    }
    let cancelled = false
    api
      .getLocations(activeTripId)
      .then((rows) => {
        if (!cancelled) {
          setLocations(rows)
          setActiveLocation(null)
        }
      })
      .catch((err) => console.error("Failed to load trip locations", err))
    api
      .getBookings(activeTripId)
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) {
          setBookings(rows)
        }
      })
      .catch((err) => console.error("Failed to load trip bookings", err))
    return () => {
      cancelled = true
    }
  }, [useBackend, activeTripId])

  // Persist to localStorage when in offline/local mode
  useEffect(() => {
    if (useBackend) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(locations))
    } catch (e) {
      console.error("Failed to save locations to localStorage", e)
    }
  }, [locations, useBackend])

  const activeTrip = trips.find((t) => t.id === activeTripId) || null

  const handleSaveTrip = async (e) => {
    e.preventDefault()
    if (!tripModal || !tripModal.title.trim()) return
    try {
      if (tripModal.mode === 'create') {
        const created = await api.createTrip({
          title: tripModal.title.trim(),
          description: tripModal.description.trim()
        })
        setTrips((prev) => [created, ...prev])
        setActiveTripId(created.id)
      } else if (tripModal.mode === 'edit' && activeTripId) {
        const updated = await api.updateTrip(activeTripId, {
          title: tripModal.title.trim(),
          description: tripModal.description.trim()
        })
        setTrips((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      }
      setTripModal(null)
    } catch (err) {
      alert(err.message)
    }
  }

  const handleDeleteTrip = async () => {
    if (!activeTripId) return
    if (!window.confirm(`Delete trip "${activeTrip?.title}" and all its destinations?`)) return
    try {
      await api.deleteTrip(activeTripId)
      const remaining = trips.filter((t) => t.id !== activeTripId)
      setTrips(remaining)
      setActiveTripId(remaining.length > 0 ? remaining[0].id : null)
      if (remaining.length === 0) {
        setLocations([])
        setBookings([])
      }
    } catch (err) {
      alert(err.message)
    }
  }

  const handleAddLocation = async (newLocation) => {
    if (useBackend) {
      if (!activeTripId) {
        alert("Please create or select a trip first.")
        return
      }
      try {
        const created = await api.createLocation(activeTripId, newLocation)
        const updatedList = await api.getLocations(activeTripId)
        setLocations(updatedList)
        setSelectedCoords(null)
        setSearchPrefill(null)
        setActiveLocation(created)
      } catch (err) {
        alert(err.message)
      }
      return
    }

    const locationWithId = {
      ...newLocation,
      id: newLocation.id || Date.now(),
      sort_order: locations.length + 1
    }
    setLocations((prev) => [...prev, locationWithId])
    setSelectedCoords(null)
    setSearchPrefill(null)
    setActiveLocation(locationWithId)
  }

  const handleUpdateLocation = async (updatedLocation) => {
    if (useBackend) {
      try {
        const saved = await api.updateLocation(updatedLocation.id, updatedLocation)
        const updatedList = await api.getLocations(activeTripId)
        setLocations(updatedList)
        setActiveLocation(saved)
      } catch (err) {
        alert(err.message)
      }
      return
    }

    setLocations((prev) =>
      prev.map((loc) => (loc.id === updatedLocation.id ? updatedLocation : loc))
    )
    setActiveLocation(updatedLocation)
  }

  const handleDeleteLocation = async (id) => {
    if (useBackend) {
      try {
        await api.deleteLocation(id)
        setLocations((prev) => prev.filter((loc) => loc.id !== id))
        if (activeLocation?.id === id) setActiveLocation(null)
      } catch (err) {
        alert(err.message)
      }
      return
    }

    setLocations((prev) => prev.filter((loc) => loc.id !== id))
    if (activeLocation?.id === id) {
      setActiveLocation(null)
    }
  }

  const handleMoveLocation = async (index, delta) => {
    const targetIndex = index + delta
    if (targetIndex < 0 || targetIndex >= locations.length) return

    const reordered = [...locations]
    const [moved] = reordered.splice(index, 1)
    reordered.splice(targetIndex, 0, moved)

    setLocations(reordered)

    if (useBackend && activeTripId) {
      try {
        const updated = await api.reorderLocations(
          activeTripId,
          reordered.map((l) => l.id)
        )
        setLocations(updated)
      } catch (err) {
        console.error("Failed to reorder locations", err)
      }
    }
  }

  const handleMapClick = (coords) => {
    setSelectedCoords(coords)
    setSearchPrefill(null)
  }

  const handleSearchResultSelect = (result) => {
    setSelectedCoords({ lat: result.lat, lng: result.lng })
    setSearchPrefill({
      name: result.name,
      address: result.address,
      gcj02_lat: result.gcj02_lat ?? '',
      gcj02_lng: result.gcj02_lng ?? '',
      bd09_lat: result.bd09_lat ?? '',
      bd09_lng: result.bd09_lng ?? ''
    })
  }

  const handleSaveBooking = async (e) => {
    e.preventDefault()
    if (!activeTripId || !bookingForm.title.trim()) return
    const payload = {
      title: bookingForm.title.trim(),
      location_id: bookingForm.location_id ? Number(bookingForm.location_id) : null,
      booking_date: bookingForm.booking_date || null,
      end_date: bookingForm.end_date || null,
      booking_type: bookingForm.booking_type || 'other',
      provider: bookingForm.provider.trim() || null,
      reference_no: bookingForm.reference_no.trim() || null,
      cost_cny: bookingForm.cost_cny !== '' ? Number(bookingForm.cost_cny) : null,
      status: bookingForm.status || 'pending',
      notes: bookingForm.notes.trim() || null
    }
    try {
      if (bookingForm.id) {
        await api.updateBooking(bookingForm.id, payload)
      } else {
        await api.createBooking(activeTripId, payload)
      }
      const updated = await api.getBookings(activeTripId)
      setBookings(Array.isArray(updated) ? updated : [])
      setBookingForm(emptyBookingForm)
    } catch (err) {
      alert(err.message)
    }
  }

  const handleEditBooking = (booking) => {
    setBookingForm({
      id: booking.id,
      title: booking.title || '',
      location_id: booking.location_id ? String(booking.location_id) : '',
      booking_date: booking.booking_date || '',
      end_date: booking.end_date || '',
      booking_type: booking.booking_type || 'other',
      provider: booking.provider || '',
      reference_no: booking.reference_no || '',
      cost_cny: booking.cost_cny !== null && booking.cost_cny !== undefined ? String(booking.cost_cny) : '',
      status: booking.status || 'pending',
      notes: booking.notes || ''
    })
  }

  const handleDeleteBooking = async (id) => {
    if (!window.confirm('Delete this booking?')) return
    try {
      await api.deleteBooking(id)
      setBookings((prev) => prev.filter((b) => b.id !== id))
      if (bookingForm.id === id) setBookingForm(emptyBookingForm)
    } catch (err) {
      alert(err.message)
    }
  }

  const handleMoveBooking = async (index, delta) => {
    const targetIndex = index + delta
    if (targetIndex < 0 || targetIndex >= bookings.length) return

    const reordered = [...bookings]
    const [moved] = reordered.splice(index, 1)
    reordered.splice(targetIndex, 0, moved)

    setBookings(reordered)

    if (useBackend && activeTripId) {
      try {
        const updated = await api.reorderBookings(
          activeTripId,
          reordered.map((b) => b.id)
        )
        setBookings(updated)
      } catch (err) {
        console.error("Failed to reorder bookings", err)
      }
    }
  }

  const bookingCounts = bookings.reduce(
    (acc, b) => {
      const key = b.status || 'pending'
      acc[key] = (acc[key] || 0) + 1
      return acc
    },
    { confirmed: 0, pending: 0, not_booked: 0, optional: 0, cancelled: 0 }
  )

  const handleSelectLocation = (location) => {
    setActiveLocation(location)
  }

  return (
    <div className="container-fluid px-3 py-2 vh-100 d-flex flex-column">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-2">
        <h1 className="mb-0">Travel Planner</h1>

        {useBackend && (
          <div className="d-flex flex-wrap align-items-center gap-2">
            <select
              className="form-select form-select-sm"
              style={{ width: 'auto', minWidth: '200px' }}
              value={activeTripId || ''}
              onChange={(e) => setActiveTripId(Number(e.target.value) || null)}
              aria-label="Select Trip"
            >
              {trips.length === 0 ? (
                <option value="">No trips yet</option>
              ) : (
                trips.map((trip) => (
                  <option key={trip.id} value={trip.id}>
                    {trip.title}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setTripModal({ mode: 'create', title: '', description: '' })}
            >
              <i className="fas fa-plus me-1"></i>New Trip
            </button>

            {activeTrip && (
              <>
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  onClick={() =>
                    setTripModal({
                      mode: 'edit',
                      title: activeTrip.title,
                      description: activeTrip.description || ''
                    })
                  }
                >
                  <i className="fas fa-edit me-1"></i>Edit Trip
                </button>
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm"
                  onClick={handleDeleteTrip}
                >
                  <i className="fas fa-trash me-1"></i>Delete Trip
                </button>
                <button
                  type="button"
                  className="btn btn-outline-info btn-sm"
                  onClick={() => {
                    setBookingForm(emptyBookingForm)
                    setShowBookingsModal(true)
                  }}
                >
                  <i className="fas fa-ticket-alt me-1"></i>Bookings ({bookings.length})
                </button>
                <div className="btn-group position-relative">
                  <button
                    type="button"
                    className="btn btn-outline-success btn-sm dropdown-toggle"
                    onClick={() => setShowReportMenu((prev) => !prev)}
                  >
                    <i className="fas fa-file-download me-1"></i>Report
                  </button>
                  {showReportMenu && (
                    <ul
                      className="dropdown-menu show"
                      style={{ position: 'absolute', top: '100%', right: 0, zIndex: 1050 }}
                    >
                      <li>
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => {
                            setShowReportMenu(false)
                            downloadTripReport(activeTrip, locations, 'html', bookings)
                          }}
                        >
                          HTML (.html)
                        </button>
                      </li>
                      <li>
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => {
                            setShowReportMenu(false)
                            downloadTripReport(activeTrip, locations, 'docx', bookings)
                          }}
                        >
                          Word (.docx)
                        </button>
                      </li>
                      <li>
                        <button
                          type="button"
                          className="dropdown-item"
                          onClick={() => {
                            setShowReportMenu(false)
                            downloadTripReport(activeTrip, locations, 'md', bookings)
                          }}
                        >
                          Markdown (.md)
                        </button>
                      </li>
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="row g-3 flex-grow-1 overflow-hidden">
        <div className="col-lg-8 h-100">
          <div className="map-container">
            <Map
              locations={locations}
              onMapClick={handleMapClick}
              selectedCoords={selectedCoords}
              activeLocation={activeLocation}
              onSearchResultSelect={handleSearchResultSelect}
              onMarkerClick={handleSelectLocation}
            />
          </div>
        </div>
        <div className="col-lg-4 h-100">
          <LocationList
            locations={locations}
            regions={regions}
            categories={categories}
            activeLocation={activeLocation}
            onSelectLocation={handleSelectLocation}
            onAddLocation={handleAddLocation}
            onUpdateLocation={handleUpdateLocation}
            onDeleteLocation={handleDeleteLocation}
            onMoveLocation={handleMoveLocation}
            selectedCoords={selectedCoords}
            searchPrefill={searchPrefill}
            onClearSelectedCoords={() => {
              setSelectedCoords(null)
              setSearchPrefill(null)
            }}
          />
        </div>
      </div>

      {/* Trip Create / Edit Modal */}
      {tripModal && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)', zIndex: 1055 }}
        >
          <div className="modal-dialog modal-dialog-centered" role="document">
            <form onSubmit={handleSaveTrip} className="modal-content shadow border-0">
              <div className="modal-header">
                <h5 className="modal-title">
                  {tripModal.mode === 'create' ? 'Create New Trip' : 'Edit Trip'}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  onClick={() => setTripModal(null)}
                ></button>
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label">Trip Title</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g., Yunnan Trip 2026"
                    value={tripModal.title}
                    onChange={(e) => setTripModal((prev) => ({ ...prev, title: e.target.value }))}
                    required
                  />
                </div>
                <div className="mb-0">
                  <label className="form-label">Description (Optional)</label>
                  <textarea
                    className="form-control"
                    rows="2"
                    placeholder="Notes about this trip..."
                    value={tripModal.description}
                    onChange={(e) =>
                      setTripModal((prev) => ({ ...prev, description: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="modal-footer bg-light">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setTripModal(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {tripModal.mode === 'create' ? 'Create Trip' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Booking Tracker Modal */}
      {showBookingsModal && activeTrip && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)', zIndex: 1055 }}
        >
          <div
            className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable"
            role="document"
          >
            <div className="modal-content shadow border-0">
              <div className="modal-header">
                <h5 className="modal-title mb-0">
                  <i className="fas fa-ticket-alt me-2 text-info"></i>
                  Booking Tracker — {activeTrip.title}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  onClick={() => {
                    setShowBookingsModal(false)
                    setBookingForm(emptyBookingForm)
                  }}
                ></button>
              </div>
              <div className="modal-body">
                <div className="d-flex flex-wrap gap-2 mb-3 align-items-center">
                  <span className="badge bg-success">Confirmed: {bookingCounts.confirmed}</span>
                  <span className="badge bg-warning text-dark">Pending: {bookingCounts.pending}</span>
                  <span className="badge bg-danger">Not Booked: {bookingCounts.not_booked}</span>
                  <span className="badge bg-info text-dark">Optional: {bookingCounts.optional}</span>
                  {bookingCounts.cancelled > 0 && (
                    <span className="badge bg-secondary">Cancelled: {bookingCounts.cancelled}</span>
                  )}
                </div>

                <div className="table-wrap mb-4" style={{ overflowX: 'auto' }}>
                  <table className="table table-sm table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>#</th>
                        <th>Item</th>
                        <th>Date</th>
                        <th>Provider</th>
                        <th>Ref No.</th>
                        <th className="text-end">Cost (CNY)</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bookings.length === 0 ? (
                        <tr>
                          <td colSpan="8" className="text-center text-muted py-3">
                            No bookings yet. Use the form below to add one.
                          </td>
                        </tr>
                      ) : (
                        bookings.map((b, idx) => {
                          const meta = BOOKING_STATUS_META[b.status] || {
                            label: b.status || 'Pending',
                            badgeClass: 'bg-secondary'
                          }
                          return (
                            <tr key={b.id}>
                              <td>{idx + 1}</td>
                              <td>
                                <strong>{b.title}</strong>
                                {b.location_name && (
                                  <small className="d-block text-muted">
                                    <i className="fas fa-map-marker-alt me-1"></i>
                                    {b.location_name}
                                  </small>
                                )}
                              </td>
                              <td className="text-nowrap">{formatBookingDateRange(b.booking_date, b.end_date)}</td>
                              <td>{b.provider || '-'}</td>
                              <td>{b.reference_no || '-'}</td>
                              <td className="text-end">
                                {b.cost_cny !== null && b.cost_cny !== undefined
                                  ? Number(b.cost_cny).toFixed(2)
                                  : '-'}
                              </td>
                              <td>
                                <span className={`badge ${meta.badgeClass}`}>{meta.label}</span>
                              </td>
                              <td className="text-nowrap">
                                <div className="btn-group btn-group-sm">
                                  <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    title="Move Up"
                                    disabled={idx === 0}
                                    onClick={() => handleMoveBooking(idx, -1)}
                                  >
                                    <i className="fas fa-arrow-up"></i>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    title="Move Down"
                                    disabled={idx === bookings.length - 1}
                                    onClick={() => handleMoveBooking(idx, 1)}
                                  >
                                    <i className="fas fa-arrow-down"></i>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline-primary"
                                    title="Edit Booking"
                                    onClick={() => handleEditBooking(b)}
                                  >
                                    <i className="fas fa-edit"></i>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline-danger"
                                    title="Delete Booking"
                                    onClick={() => handleDeleteBooking(b.id)}
                                  >
                                    <i className="fas fa-trash"></i>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <form onSubmit={handleSaveBooking} className="border rounded p-3 bg-light">
                  <h6 className="mb-3">
                    {bookingForm.id ? 'Edit Booking' : 'Add Booking'}
                  </h6>
                  <div className="row g-2 mb-2">
                    <div className="col-md-4">
                      <label className="form-label form-label-sm mb-1">Title *</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="e.g., KMG → Dali Train"
                        value={bookingForm.title}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, title: e.target.value }))
                        }
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label form-label-sm mb-1">Linked Location</label>
                      <select
                        className="form-select form-select-sm"
                        value={bookingForm.location_id}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, location_id: e.target.value }))
                        }
                      >
                        <option value="">None</option>
                        {locations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-2">
                      <label className="form-label form-label-sm mb-1">Date / Check-in</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={bookingForm.booking_date}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, booking_date: e.target.value }))
                        }
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label form-label-sm mb-1">End / Check-out</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        min={bookingForm.booking_date || undefined}
                        value={bookingForm.end_date}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, end_date: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-md-3">
                      <label className="form-label form-label-sm mb-1">Type</label>
                      <select
                        className="form-select form-select-sm"
                        value={bookingForm.booking_type}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, booking_type: e.target.value }))
                        }
                      >
                        {BOOKING_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label form-label-sm mb-1">Provider</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="e.g., 12306 / Trip.com"
                        value={bookingForm.provider}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, provider: e.target.value }))
                        }
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label form-label-sm mb-1">Ref No.</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Ref"
                        value={bookingForm.reference_no}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, reference_no: e.target.value }))
                        }
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label form-label-sm mb-1">Cost (CNY)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="form-control form-control-sm"
                        placeholder="0.00"
                        value={bookingForm.cost_cny}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, cost_cny: e.target.value }))
                        }
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label form-label-sm mb-1">Status</label>
                      <select
                        className="form-select form-select-sm"
                        value={bookingForm.status}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, status: e.target.value }))
                        }
                      >
                        {Object.entries(BOOKING_STATUS_META).map(([val, meta]) => (
                          <option key={val} value={val}>
                            {meta.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="row g-2 align-items-end">
                    <div className="col-md-8">
                      <label className="form-label form-label-sm mb-1">Notes</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Optional booking notes..."
                        value={bookingForm.notes}
                        onChange={(e) =>
                          setBookingForm((prev) => ({ ...prev, notes: e.target.value }))
                        }
                      />
                    </div>
                    <div className="col-md-4 d-flex justify-content-end gap-2">
                      {bookingForm.id && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => setBookingForm(emptyBookingForm)}
                        >
                          Cancel Edit
                        </button>
                      )}
                      <button type="submit" className="btn btn-sm btn-primary">
                        {bookingForm.id ? 'Update Booking' : 'Save Booking'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
              <div className="modal-footer bg-light">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowBookingsModal(false)
                    setBookingForm(emptyBookingForm)
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
