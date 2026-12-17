import { useState, useEffect, useCallback } from "react"
import "bootstrap/dist/css/bootstrap.min.css"
import Map from "./Map"
import LocationList from "./LocationList"
import { api } from "./api/client"
import { downloadTripReport } from "./utils/tripReport"
import "./App.css"

const STORAGE_KEY = "travel_planner_locations"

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
  const [activeTripId, setActiveTripId] = useState(null)
  const [locations, setLocations] = useState(loadLocalLocations)
  const [selectedCoords, setSelectedCoords] = useState(null)
  const [searchPrefill, setSearchPrefill] = useState(null)
  const [activeLocation, setActiveLocation] = useState(null)

  // Trip modal state: null | { mode: 'create' | 'edit', title: string, description: string }
  const [tripModal, setTripModal] = useState(null)
  const [showReportMenu, setShowReportMenu] = useState(false)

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
        }
      }
    } catch {
      // Backend not running — stay in localStorage mode
      setUseBackend(false)
    }
  }, [])

  useEffect(() => {
    loadTrips()
  }, [loadTrips])

  // Load locations for active trip when using backend
  useEffect(() => {
    if (!useBackend || !activeTripId) return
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
      if (remaining.length === 0) setLocations([])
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
                            downloadTripReport(activeTrip, locations, 'html')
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
                            downloadTripReport(activeTrip, locations, 'docx')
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
                            downloadTripReport(activeTrip, locations, 'md')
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
    </div>
  )
}
