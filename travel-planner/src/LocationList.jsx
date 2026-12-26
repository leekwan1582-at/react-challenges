import { useState, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { buildBaiduMapUrl, buildBaiduPlaceUrl } from './utils/tripReport';

const initialFormState = {
  name: '',
  address: '',
  description: '',
  region_id: '',
  category_id: '',
  visit_date: '',
  start_time: '',
  end_time: '',
  priority: 'P2',
  booking_status: 'not_booked',
  lat: '',
  lng: '',
  gcj02_lat: '',
  gcj02_lng: '',
  bd09_lat: '',
  bd09_lng: ''
};

const PRIORITY_OPTIONS = [
  { value: 'P1', label: 'P1 - Must', badgeClass: 'bg-danger' },
  { value: 'P2', label: 'P2 - Recommended', badgeClass: 'bg-primary' },
  { value: 'P3', label: 'P3 - Optional', badgeClass: 'bg-secondary' },
  { value: 'P4', label: 'P4 - Backup', badgeClass: 'bg-dark' }
];

const BOOKING_STATUS_OPTIONS = [
  { value: 'confirmed', label: 'Confirmed', badgeClass: 'bg-success' },
  { value: 'pending', label: 'Pending', badgeClass: 'bg-warning text-dark' },
  { value: 'not_booked', label: 'Not Booked', badgeClass: 'bg-danger' },
  { value: 'optional', label: 'Optional', badgeClass: 'bg-info text-dark' },
  { value: 'cancelled', label: 'Cancelled', badgeClass: 'bg-secondary' }
];

const PRIORITY_MAP = Object.fromEntries(PRIORITY_OPTIONS.map((o) => [o.value, o]));
const BOOKING_STATUS_MAP = Object.fromEntries(BOOKING_STATUS_OPTIONS.map((o) => [o.value, o]));

function formatTimeRange(startTime, endTime) {
  const start = startTime ? String(startTime).slice(0, 5) : '';
  const end = endTime ? String(endTime).slice(0, 5) : '';
  if (start && end) return `${start}–${end}`;
  return start || end || '';
}

export default function LocationList({
  locations = [],
  regions = [],
  categories = [],
  activeLocation = null,
  onSelectLocation,
  onAddLocation,
  onUpdateLocation,
  onDeleteLocation,
  onMoveLocation,
  selectedCoords = null,
  searchPrefill = null,
  onClearSelectedCoords
}) {
  const [formData, setFormData] = useState(initialFormState);
  const [editingId, setEditingId] = useState(null);
  const [errors, setErrors] = useState({});
  const [locationToDelete, setLocationToDelete] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isViewOnly, setIsViewOnly] = useState(false);
  const [groupByDate, setGroupByDate] = useState(true);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const nameInputRef = useRef(null);

  // Update form coordinates when map is clicked
  useEffect(() => {
    if (selectedCoords) {
      setFormData((prev) => ({
        ...prev,
        lat: selectedCoords.lat?.toString() ?? '',
        lng: selectedCoords.lng?.toString() ?? ''
      }));
      setErrors((prev) => ({ ...prev, lat: '', lng: '' }));
      setIsFormOpen(true);
    }
  }, [selectedCoords]);

  // Update form name, address & comparison coords if prefilled from map search
  useEffect(() => {
    if (searchPrefill) {
      setFormData((prev) => ({
        ...prev,
        name: searchPrefill.name || prev.name,
        address: searchPrefill.address || prev.address,
        gcj02_lat: searchPrefill.gcj02_lat?.toString() ?? prev.gcj02_lat,
        gcj02_lng: searchPrefill.gcj02_lng?.toString() ?? prev.gcj02_lng,
        bd09_lat: searchPrefill.bd09_lat?.toString() ?? prev.bd09_lat,
        bd09_lng: searchPrefill.bd09_lng?.toString() ?? prev.bd09_lng
      }));
      setErrors((prev) => ({ ...prev, name: '' }));
      setIsFormOpen(true);
    }
  }, [searchPrefill]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));

    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleViewClick = (e, location) => {
    e.stopPropagation();
    setEditingId(location.id);
    setIsViewOnly(true);
    setErrors({});
    setFormData({
      name: location.name || '',
      address: location.address || '',
      description: location.description || '',
      region_id: location.region_id?.toString() || '',
      category_id: location.category_id?.toString() || '',
      visit_date: location.visit_date || '',
      start_time: location.start_time ? String(location.start_time).slice(0, 5) : '',
      end_time: location.end_time ? String(location.end_time).slice(0, 5) : '',
      priority: location.priority || 'P2',
      booking_status: location.booking_status || 'not_booked',
      lat: location.lat?.toString() || '',
      lng: location.lng?.toString() || '',
      gcj02_lat: location.gcj02_lat?.toString() || '',
      gcj02_lng: location.gcj02_lng?.toString() || '',
      bd09_lat: location.bd09_lat?.toString() || '',
      bd09_lng: location.bd09_lng?.toString() || ''
    });
    if (onSelectLocation) {
      onSelectLocation(location);
    }
    setIsFormOpen(true);
  };

  const handleEditClick = (e, location) => {
    e.stopPropagation();
    setEditingId(location.id);
    setIsViewOnly(false);
    setErrors({});
    setFormData({
      name: location.name || '',
      address: location.address || '',
      description: location.description || '',
      region_id: location.region_id?.toString() || '',
      category_id: location.category_id?.toString() || '',
      visit_date: location.visit_date || '',
      start_time: location.start_time ? String(location.start_time).slice(0, 5) : '',
      end_time: location.end_time ? String(location.end_time).slice(0, 5) : '',
      priority: location.priority || 'P2',
      booking_status: location.booking_status || 'not_booked',
      lat: location.lat?.toString() || '',
      lng: location.lng?.toString() || '',
      gcj02_lat: location.gcj02_lat?.toString() || '',
      gcj02_lng: location.gcj02_lng?.toString() || '',
      bd09_lat: location.bd09_lat?.toString() || '',
      bd09_lng: location.bd09_lng?.toString() || ''
    });
    if (onSelectLocation) {
      onSelectLocation(location);
    }
    setIsFormOpen(true);
    setTimeout(() => nameInputRef.current?.focus(), 0);
  };

  const handleOpenInsert = () => {
    setEditingId(null);
    setIsViewOnly(false);
    setErrors({});
    setFormData(initialFormState);
    if (onClearSelectedCoords) {
      onClearSelectedCoords();
    }
    setIsFormOpen(true);
    setTimeout(() => nameInputRef.current?.focus(), 0);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setIsViewOnly(false);
    setErrors({});
    setFormData(initialFormState);
    setIsFormOpen(false);
    if (onClearSelectedCoords) {
      onClearSelectedCoords();
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Location name is required';
    }

    // Validate Latitude if provided
    if (formData.lat.trim()) {
      const latNum = Number(formData.lat);
      if (isNaN(latNum)) {
        newErrors.lat = 'Latitude must be a valid number';
      } else if (latNum < -90 || latNum > 90) {
        newErrors.lat = 'Latitude must be between -90 and 90';
      }
    }

    // Validate Longitude if provided
    if (formData.lng.trim()) {
      const lngNum = Number(formData.lng);
      if (isNaN(lngNum)) {
        newErrors.lng = 'Longitude must be a valid number';
      } else if (lngNum < -180 || lngNum > 180) {
        newErrors.lng = 'Longitude must be between -180 and 180';
      }
    }

    // If one coordinate is filled, require the other
    if ((formData.lat.trim() && !formData.lng.trim()) || (!formData.lat.trim() && formData.lng.trim())) {
      if (!formData.lat.trim()) newErrors.lat = 'Both latitude and longitude are required';
      if (!formData.lng.trim()) newErrors.lng = 'Both latitude and longitude are required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validateForm()) {
      return;
    }

    const editingLocation = editingId !== null ? locations.find((l) => l.id === editingId) : null;

    const payload = {
      name: formData.name.trim(),
      address: formData.address.trim(),
      ...(formData.description.trim() ? { description: formData.description.trim() } : {}),
      ...(formData.region_id ? { region_id: Number(formData.region_id) } : {}),
      ...(formData.category_id ? { category_id: Number(formData.category_id) } : {}),
      visit_date: formData.visit_date || null,
      ...(formData.start_time || editingLocation?.start_time
        ? { start_time: formData.start_time || null }
        : {}),
      ...(formData.end_time || editingLocation?.end_time
        ? { end_time: formData.end_time || null }
        : {}),
      ...((formData.priority && formData.priority !== 'P2') ||
      (editingLocation?.priority && editingLocation.priority !== 'P2')
        ? { priority: formData.priority }
        : {}),
      ...((formData.booking_status && formData.booking_status !== 'not_booked') ||
      (editingLocation?.booking_status && editingLocation.booking_status !== 'not_booked')
        ? { booking_status: formData.booking_status }
        : {}),
      lat: formData.lat.trim(),
      lng: formData.lng.trim(),
      ...(formData.gcj02_lat !== '' ? { gcj02_lat: formData.gcj02_lat.trim() } : {}),
      ...(formData.gcj02_lng !== '' ? { gcj02_lng: formData.gcj02_lng.trim() } : {}),
      ...(formData.bd09_lat !== '' ? { bd09_lat: formData.bd09_lat.trim() } : {}),
      ...(formData.bd09_lng !== '' ? { bd09_lng: formData.bd09_lng.trim() } : {})
    };

    if (editingId !== null) {
      if (onUpdateLocation) {
        onUpdateLocation({
          id: editingId,
          ...payload
        });
      }
      setEditingId(null);
    } else {
      if (onAddLocation) {
        onAddLocation(payload);
      }
    }

    setFormData(initialFormState);
    setErrors({});
    setIsFormOpen(false);
    if (onClearSelectedCoords) {
      onClearSelectedCoords();
    }
  };

  const promptDelete = (e, location) => {
    e.stopPropagation();
    setLocationToDelete(location);
  };

  const confirmDelete = () => {
    if (!locationToDelete) return;
    const targetId = locationToDelete.id;
    if (editingId === targetId) {
      handleCancelEdit();
    }
    if (onDeleteLocation) {
      onDeleteLocation(targetId);
    }
    setLocationToDelete(null);
  };

  const cancelDelete = () => {
    setLocationToDelete(null);
  };

  const handleItemClick = (location) => {
    if (onSelectLocation) {
      onSelectLocation(location);
    }
    nameInputRef.current?.focus();
  };

  const isEditing = editingId !== null;

  // Group locations by visit_date while preserving original array index for reordering
  const groupedLocations = (() => {
    const groups = [];
    const map = new Map();
    locations.forEach((loc, idx) => {
      const key = loc.visit_date || 'Unscheduled';
      if (!map.has(key)) {
        const entry = { date: key, items: [] };
        map.set(key, entry);
        groups.push(entry);
      }
      map.get(key).items.push({ location: loc, index: idx });
    });
    return groups;
  })();

  const toggleGroup = (dateKey) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [dateKey]: !prev[dateKey]
    }));
  };

  const allCollapsed =
    groupedLocations.length > 0 &&
    groupedLocations.every((g) => Boolean(collapsedGroups[g.date]));

  const toggleAllGroups = () => {
    if (allCollapsed) {
      setCollapsedGroups({});
    } else {
      const next = {};
      groupedLocations.forEach((g) => {
        next[g.date] = true;
      });
      setCollapsedGroups(next);
    }
  };

  const renderLocationItem = (location, index) => {
    const isSelected = activeLocation?.id === location.id;
    const timeRange = formatTimeRange(location.start_time, location.end_time);
    const priorityInfo = location.priority ? PRIORITY_MAP[location.priority] : null;
    const statusInfo =
      location.booking_status && location.booking_status !== 'not_booked'
        ? BOOKING_STATUS_MAP[location.booking_status]
        : null;
    return (
      <div
        key={location.id}
        onClick={() => handleItemClick(location)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            handleItemClick(location);
          }
        }}
        className={`list-group-item list-group-item-action d-flex justify-content-between align-items-center ${
          isSelected ? 'active text-white' : ''
        } ${editingId === location.id ? 'border-warning' : ''}`}
        style={{ cursor: 'pointer' }}
        title="Click to view and fly to this location on the map"
      >
        <div className="me-2">
          <h6 className={`mb-1 ${isSelected ? 'text-white' : ''}`}>
            <span className="me-1 fw-bold">{index + 1}.</span>
            <i className="fas fa-map-marker-alt me-2 text-danger"></i>
            {location.name}
          </h6>
          {((!groupByDate && location.visit_date) || timeRange || priorityInfo || statusInfo) && (
            <div className="d-flex flex-wrap gap-1 mb-1">
              {!groupByDate && location.visit_date && (
                <span className={`badge ${isSelected ? 'bg-light text-dark' : 'bg-secondary'}`}>
                  <i className="fas fa-calendar-alt me-1"></i>
                  {location.visit_date}
                </span>
              )}
              {timeRange && (
                <span className={`badge ${isSelected ? 'bg-light text-dark' : 'bg-info text-dark'}`}>
                  <i className="fas fa-clock me-1"></i>
                  {timeRange}
                </span>
              )}
              {priorityInfo && (
                <span
                  className={`badge ${
                    isSelected ? 'bg-light text-dark' : priorityInfo.badgeClass
                  }`}
                >
                  {priorityInfo.value}
                </span>
              )}
              {statusInfo && (
                <span
                  className={`badge ${
                    isSelected ? 'bg-light text-dark' : statusInfo.badgeClass
                  }`}
                >
                  {statusInfo.label}
                </span>
              )}
            </div>
          )}
          {(location.address || location.description) && (
            <small className={`d-block ${isSelected ? 'text-white-50' : 'text-muted'}`}>
              {location.address || location.description}
            </small>
          )}
          {(location.lat || location.lng) && (
            <small className={`d-block ${isSelected ? 'text-white-50' : 'text-muted'}`}>
              WGS-84: {location.lat}, {location.lng}
            </small>
          )}
          {(location.gcj02_lat || location.gcj02_lng) && (
            <small className={`d-block ${isSelected ? 'text-white-50' : 'text-muted'}`}>
              GCJ-02: {location.gcj02_lat}, {location.gcj02_lng}
            </small>
          )}
          {(location.bd09_lat || location.bd09_lng) && (
            <small className={`d-block ${isSelected ? 'text-white-50' : 'text-muted'}`}>
              BD-09: {location.bd09_lat}, {location.bd09_lng}
            </small>
          )}
        </div>
        <div className="btn-group btn-group-sm flex-shrink-0">
          {onMoveLocation && (
            <>
              <button
                type="button"
                className={`btn ${isSelected ? 'btn-light' : 'btn-outline-secondary'}`}
                title="Move Up"
                disabled={index === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveLocation(index, -1);
                }}
              >
                <i className="fas fa-arrow-up"></i>
              </button>
              <button
                type="button"
                className={`btn ${isSelected ? 'btn-light' : 'btn-outline-secondary'}`}
                title="Move Down"
                disabled={index === locations.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveLocation(index, 1);
                }}
              >
                <i className="fas fa-arrow-down"></i>
              </button>
            </>
          )}
          <button
            type="button"
            className={`btn ${isSelected ? 'btn-light' : 'btn-outline-info'}`}
            title="View Location"
            onClick={(e) => handleViewClick(e, location)}
          >
            <i className="fas fa-eye"></i>
          </button>
          <button
            type="button"
            className={`btn ${editingId === location.id ? 'btn-warning' : isSelected ? 'btn-light' : 'btn-outline-primary'}`}
            title="Edit Location"
            onClick={(e) => handleEditClick(e, location)}
          >
            <i className="fas fa-edit"></i>
          </button>
          <button
            type="button"
            className={`btn ${isSelected ? 'btn-danger text-white' : 'btn-outline-danger'}`}
            title="Delete Location"
            onClick={(e) => promptDelete(e, location)}
          >
            <i className="fas fa-trash"></i>
          </button>
          <button
            type="button"
            className={`btn ${isSelected ? 'btn-light' : 'btn-outline-info'}`}
            title="Open in Baidu Map (BD-09 Coords)"
            disabled={!location.bd09_lat || !location.bd09_lng}
            onClick={(e) => {
              e.stopPropagation();
              const url = buildBaiduMapUrl(location);
              if (url) window.open(url, '_blank', 'noopener,noreferrer');
            }}
          >
            <i className="fas fa-map-pin"></i>
          </button>
          <button
            type="button"
            className={`btn ${isSelected ? 'btn-light' : 'btn-outline-secondary'}`}
            title="Search Place in Baidu Map"
            onClick={(e) => {
              e.stopPropagation();
              const regionName =
                location.region_name ||
                regions.find((r) => String(r.id) === String(location.region_id))?.name ||
                (location.address?.match(/([\u4e00-\u9fa5]{2,6}(?:市|自治州))/)?.[1] || '');
              const url = buildBaiduPlaceUrl(location.name, regionName);
              if (url) window.open(url, '_blank', 'noopener,noreferrer');
            }}
          >
            <i className="fas fa-search-location"></i>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="location-list position-relative">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h3 className="mb-0">My Travel Destinations</h3>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleOpenInsert}
        >
          <i className="fas fa-plus-circle me-1"></i>
          Insert
        </button>
      </div>

      {/* Locations List Controls */}
      {locations.length > 0 && (
        <div className="d-flex justify-content-between align-items-center mb-2">
          <button
            type="button"
            className={`btn btn-sm ${groupByDate ? 'btn-outline-primary active' : 'btn-outline-secondary'}`}
            onClick={() => setGroupByDate((prev) => !prev)}
          >
            <i className="fas fa-calendar-alt me-1"></i>
            {groupByDate ? 'Grouped by Date' : 'Flat List'}
          </button>
          {groupByDate && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={toggleAllGroups}
            >
              <i className={`fas ${allCollapsed ? 'fa-expand-alt' : 'fa-compress-alt'} me-1`}></i>
              {allCollapsed ? 'Expand All' : 'Collapse All'}
            </button>
          )}
        </div>
      )}

      {/* Locations List */}
      <div className="list-group">
        {locations.length === 0 ? (
          <div className="list-group-item text-center text-muted py-3">
            No locations saved yet. Click on the map or use the form above to add one!
          </div>
        ) : groupByDate ? (
          groupedLocations.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.date]);
            return (
              <div key={group.date} className="mb-2">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.date)}
                  className="list-group-item list-group-item-action bg-light fw-semibold d-flex justify-content-between align-items-center py-2"
                >
                  <span>
                    <i className={`fas ${isCollapsed ? 'fa-chevron-right' : 'fa-chevron-down'} me-2 text-muted`}></i>
                    {group.date}
                  </span>
                  <span className="badge bg-primary rounded-pill">{group.items.length}</span>
                </button>
                {!isCollapsed && group.items.map(({ location, index }) => renderLocationItem(location, index))}
              </div>
            );
          })
        ) : (
          locations.map((location, index) => renderLocationItem(location, index))
        )}
      </div>

      {/* Add / Edit Location Popup Modal */}
      {isFormOpen && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          role="dialog"
          aria-modal="true"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)', zIndex: 1055 }}
        >
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" role="document">
            <form onSubmit={handleSubmit} className="modal-content shadow border-0" noValidate>
              <div className="modal-header">
                <h5 className="modal-title mb-0">
                  {isViewOnly ? 'View Location' : isEditing ? 'Edit Location' : 'Add New Location'}
                  {selectedCoords && !isEditing && (
                    <span className="badge bg-info text-dark ms-2 small">Coords filled from map</span>
                  )}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  onClick={handleCancelEdit}
                ></button>
              </div>
              <div className="modal-body">
                <fieldset disabled={isViewOnly} className="border-0 p-0 m-0">
                <div className="mb-3">
                  <label className="form-label mb-1">Name</label>
                  <input
                    ref={nameInputRef}
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                    placeholder="Enter location name"
                  />
                  {errors.name && <div className="invalid-feedback">{errors.name}</div>}
                </div>

                <div className="mb-3">
                  <label className="form-label mb-1">Address</label>
                  <input
                    type="text"
                    name="address"
                    value={formData.address}
                    onChange={handleChange}
                    className="form-control"
                    placeholder="Enter address"
                  />
                </div>

                <div className="mb-3">
                  <label className="form-label mb-1">Description</label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    className="form-control"
                    rows="2"
                    placeholder="Enter description or notes"
                  />
                </div>

                <div className="row g-2 mb-3">
                  <div className="col">
                    <label className="form-label mb-1">Region</label>
                    <select
                      name="region_id"
                      value={formData.region_id}
                      onChange={handleChange}
                      className="form-select form-select-sm"
                    >
                      <option value="">Select Region</option>
                      {regions.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col">
                    <label className="form-label mb-1">Category</label>
                    <select
                      name="category_id"
                      value={formData.category_id}
                      onChange={handleChange}
                      className="form-select form-select-sm"
                    >
                      <option value="">Select Category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label mb-1">Visit Date</label>
                  <input
                    type="date"
                    name="visit_date"
                    value={formData.visit_date}
                    onChange={handleChange}
                    className="form-control"
                  />
                </div>

                <div className="row g-2 mb-3">
                  <div className="col">
                    <label className="form-label mb-1">Start Time</label>
                    <input
                      type="time"
                      name="start_time"
                      value={formData.start_time}
                      onChange={handleChange}
                      className="form-control form-control-sm"
                    />
                  </div>
                  <div className="col">
                    <label className="form-label mb-1">End Time</label>
                    <input
                      type="time"
                      name="end_time"
                      value={formData.end_time}
                      onChange={handleChange}
                      className="form-control form-control-sm"
                    />
                  </div>
                </div>

                <div className="row g-2 mb-3">
                  <div className="col">
                    <label className="form-label mb-1">Priority</label>
                    <select
                      name="priority"
                      value={formData.priority}
                      onChange={handleChange}
                      className="form-select form-select-sm"
                    >
                      {PRIORITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col">
                    <label className="form-label mb-1">Booking Status</label>
                    <select
                      name="booking_status"
                      value={formData.booking_status}
                      onChange={handleChange}
                      className="form-select form-select-sm"
                    >
                      {BOOKING_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="row g-2 mb-3">
                  <div className="col">
                    <label className="form-label mb-1">Latitude</label>
                    <input
                      type="text"
                      name="lat"
                      value={formData.lat}
                      onChange={handleChange}
                      className={`form-control ${errors.lat ? 'is-invalid' : ''}`}
                      placeholder="e.g., 1.3521 (-90 to 90)"
                    />
                    {errors.lat && <div className="invalid-feedback">{errors.lat}</div>}
                  </div>
                  <div className="col">
                    <label className="form-label mb-1">Longitude</label>
                    <input
                      type="text"
                      name="lng"
                      value={formData.lng}
                      onChange={handleChange}
                      className={`form-control ${errors.lng ? 'is-invalid' : ''}`}
                      placeholder="e.g., 103.8198 (-180 to 180)"
                    />
                    {errors.lng && <div className="invalid-feedback">{errors.lng}</div>}
                  </div>
                </div>

                <div className="row g-2 mb-3">
                  <div className="col">
                    <label className="form-label mb-1">GCJ-02 Lat</label>
                    <input
                      type="text"
                      name="gcj02_lat"
                      value={formData.gcj02_lat}
                      onChange={handleChange}
                      className="form-control form-control-sm"
                      placeholder="Optional"
                    />
                  </div>
                  <div className="col">
                    <label className="form-label mb-1">GCJ-02 Lng</label>
                    <input
                      type="text"
                      name="gcj02_lng"
                      value={formData.gcj02_lng}
                      onChange={handleChange}
                      className="form-control form-control-sm"
                      placeholder="Optional"
                    />
                  </div>
                </div>

                <div className="row g-2 mb-0">
                  <div className="col">
                    <label className="form-label mb-1">BD-09 Lat</label>
                    <input
                      type="text"
                      name="bd09_lat"
                      value={formData.bd09_lat}
                      onChange={handleChange}
                      className="form-control form-control-sm"
                      placeholder="Optional"
                    />
                  </div>
                  <div className="col">
                    <label className="form-label mb-1">BD-09 Lng</label>
                    <input
                      type="text"
                      name="bd09_lng"
                      value={formData.bd09_lng}
                      onChange={handleChange}
                      className="form-control form-control-sm"
                      placeholder="Optional"
                    />
                  </div>
                </div>
                </fieldset>
              </div>
              <div className="modal-footer bg-light">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="btn btn-outline-secondary"
                >
                  {isViewOnly ? 'Close' : 'Cancel'}
                </button>
                {isViewOnly ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsViewOnly(false);
                      setTimeout(() => nameInputRef.current?.focus(), 0);
                    }}
                    className="btn btn-primary"
                  >
                    <i className="fas fa-edit me-2"></i>
                    Edit
                  </button>
                ) : (
                  <button type="submit" className={`btn ${isEditing ? 'btn-success' : 'btn-primary'}`}>
                    <i className={`fas ${isEditing ? 'fa-check' : 'fa-plus-circle'} me-2`}></i>
                    {isEditing ? 'Update Location' : 'Add Location'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bootstrap Confirmation Modal for Delete */}
      {locationToDelete && (
        <>
          <div 
            className="modal fade show d-block" 
            tabIndex="-1" 
            role="dialog"
            aria-modal="true"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)', zIndex: 1055 }}
          >
            <div className="modal-dialog modal-dialog-centered" role="document">
              <div className="modal-content shadow border-0">
                <div className="modal-header bg-danger text-white">
                  <h5 className="modal-title">
                    <i className="fas fa-exclamation-triangle me-2"></i>
                    Confirm Delete
                  </h5>
                  <button 
                    type="button" 
                    className="btn-close btn-close-white" 
                    aria-label="Close"
                    onClick={cancelDelete}
                  ></button>
                </div>
                <div className="modal-body py-4">
                  <p className="mb-1">Are you sure you want to delete this travel destination?</p>
                  <div className="p-3 bg-light rounded mt-3 border">
                    <strong className="d-block">{locationToDelete.name}</strong>
                    {locationToDelete.address && (
                      <small className="text-muted d-block">{locationToDelete.address}</small>
                    )}
                    {locationToDelete.lat && locationToDelete.lng && (
                      <small className="text-muted">{locationToDelete.lat}, {locationToDelete.lng}</small>
                    )}
                  </div>
                  <small className="text-danger d-block mt-2">
                    <i className="fas fa-info-circle me-1"></i>
                    This action will also remove the marker from the map.
                  </small>
                </div>
                <div className="modal-footer bg-light">
                  <button 
                    type="button" 
                    className="btn btn-secondary" 
                    onClick={cancelDelete}
                  >
                    Cancel
                  </button>
                  <button 
                    type="button" 
                    className="btn btn-danger" 
                    data-testid="confirm-delete-btn"
                    onClick={confirmDelete}
                  >
                    <i className="fas fa-trash me-1"></i>
                    Delete Location
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

LocationList.propTypes = {
  locations: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      name: PropTypes.string.isRequired,
      address: PropTypes.string,
      description: PropTypes.string,
      visit_date: PropTypes.string,
      start_time: PropTypes.string,
      end_time: PropTypes.string,
      priority: PropTypes.string,
      booking_status: PropTypes.string,
      lat: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
      lng: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
    })
  ),
  regions: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      name: PropTypes.string.isRequired
    })
  ),
  categories: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      name: PropTypes.string.isRequired
    })
  ),
  activeLocation: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    name: PropTypes.string,
    address: PropTypes.string,
    description: PropTypes.string,
    lat: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    lng: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
  }),
  onSelectLocation: PropTypes.func,
  onAddLocation: PropTypes.func,
  onUpdateLocation: PropTypes.func,
  onDeleteLocation: PropTypes.func,
  onMoveLocation: PropTypes.func,
  selectedCoords: PropTypes.shape({
    lat: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    lng: PropTypes.oneOfType([PropTypes.string, PropTypes.number])
  }),
  searchPrefill: PropTypes.shape({
    name: PropTypes.string,
    address: PropTypes.string
  }),
  onClearSelectedCoords: PropTypes.func
};
