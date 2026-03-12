class LocationTracker {
  constructor() {
    this.watchId = null;
    this.isTracking = false;
    this.locationHistory = [];
    this.map = null;
    this.marker = null;
    this.path = null;
    this.pathCoordinates = [];

    this.initializeElements();
    this.initializeEventListeners();
    this.initializeMap();
    this.loadHistoryFromStorage();
  }

  initializeElements() {
    this.elements = {
      startBtn: document.getElementById("startTracking"),
      stopBtn: document.getElementById("stopTracking"),
      getCurrentBtn: document.getElementById("getCurrentLocation"),
      status: document.getElementById("status"),
      accuracy: document.getElementById("accuracy"),
      lastUpdate: document.getElementById("lastUpdate"),
      latitude: document.getElementById("latitude"),
      longitude: document.getElementById("longitude"),
      speed: document.getElementById("speed"),
      heading: document.getElementById("heading"),
      address: document.getElementById("address"),
      historyList: document.getElementById("historyList"),
      clearHistoryBtn: document.getElementById("clearHistory"),
      exportHistoryBtn: document.getElementById("exportHistory"),
      errorModal: document.getElementById("errorModal"),
      errorMessage: document.getElementById("errorMessage"),
      closeModal: document.querySelector(".close"),
    };
  }

  initializeEventListeners() {
    this.elements.startBtn.addEventListener("click", () =>
      this.startTracking()
    );
    this.elements.stopBtn.addEventListener("click", () => this.stopTracking());
    this.elements.getCurrentBtn.addEventListener("click", () =>
      this.getCurrentLocation()
    );
    this.elements.clearHistoryBtn.addEventListener("click", () =>
      this.clearHistory()
    );
    this.elements.exportHistoryBtn.addEventListener("click", () =>
      this.exportHistory()
    );
    this.elements.closeModal.addEventListener("click", () => this.hideError());

    // Close modal when clicking outside
    window.addEventListener("click", (event) => {
      if (event.target === this.elements.errorModal) {
        this.hideError();
      }
    });

    // Handle page visibility changes
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.isTracking) {
        console.log("Page hidden, continuing background tracking");
      } else if (!document.hidden && this.isTracking) {
        console.log("Page visible, resuming tracking display");
      }
    });
  }

  initializeMap() {
    // Initialize map centered on a default location
    this.map = L.map("map").setView([40.7128, -74.006], 13); // New York City default

    // Add OpenStreetMap tiles
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
    }).addTo(this.map);

    // Initialize path for tracking movement
    this.path = L.polyline([], {
      color: "#007bff",
      weight: 4,
      opacity: 0.8,
    }).addTo(this.map);
  }

  startTracking() {
    if (!navigator.geolocation) {
      this.showError("Geolocation is not supported by this browser.");
      return;
    }

    const options = {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000, // Cache for 1 minute
    };

    this.watchId = navigator.geolocation.watchPosition(
      (position) => this.handleLocationSuccess(position),
      (error) => this.handleLocationError(error),
      options
    );

    this.isTracking = true;
    this.updateTrackingStatus();
    this.showNotification("Location tracking started", "success");
  }

  stopTracking() {
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }

    this.isTracking = false;
    this.updateTrackingStatus();
    this.showNotification("Location tracking stopped", "info");
  }

  getCurrentLocation() {
    if (!navigator.geolocation) {
      this.showError("Geolocation is not supported by this browser.");
      return;
    }

    this.elements.getCurrentBtn.innerHTML =
      '<span class="loading"></span> Getting Location...';
    this.elements.getCurrentBtn.disabled = true;

    const options = {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    };

    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.handleLocationSuccess(position, false);
        this.elements.getCurrentBtn.innerHTML =
          '<span class="icon">🎯</span> Get Current Location';
        this.elements.getCurrentBtn.disabled = false;
      },
      (error) => {
        this.handleLocationError(error);
        this.elements.getCurrentBtn.innerHTML =
          '<span class="icon">🎯</span> Get Current Location';
        this.elements.getCurrentBtn.disabled = false;
      },
      options
    );
  }

  handleLocationSuccess(position, addToHistory = true) {
    const { latitude, longitude, accuracy, speed, heading } = position.coords;
    const timestamp = new Date(position.timestamp);

    // Update UI elements
    this.updateLocationDisplay(
      latitude,
      longitude,
      accuracy,
      speed,
      heading,
      timestamp
    );

    // Update map
    this.updateMap(latitude, longitude, accuracy);

    // Add to history if tracking or manually requested
    if (addToHistory) {
      this.addToHistory(
        latitude,
        longitude,
        accuracy,
        speed,
        heading,
        timestamp
      );
    }

    // Fetch address (reverse geocoding)
    this.fetchAddress(latitude, longitude);

    console.log("Location updated:", {
      latitude,
      longitude,
      accuracy,
      timestamp,
    });
  }

  handleLocationError(error) {
    let message = "An unknown error occurred.";

    switch (error.code) {
      case error.PERMISSION_DENIED:
        message =
          "Location access denied by user. Please enable location services and refresh the page.";
        break;
      case error.POSITION_UNAVAILABLE:
        message =
          "Location information is unavailable. Please check your GPS settings.";
        break;
      case error.TIMEOUT:
        message = "Location request timed out. Please try again.";
        break;
    }

    this.showError(message);
    console.error("Geolocation error:", error);

    // Stop tracking if there's an error
    if (this.isTracking) {
      this.stopTracking();
    }
  }

  updateLocationDisplay(lat, lng, accuracy, speed, heading, timestamp) {
    this.elements.latitude.textContent = lat.toFixed(6);
    this.elements.longitude.textContent = lng.toFixed(6);
    this.elements.accuracy.textContent = `${Math.round(accuracy)}m`;
    this.elements.speed.textContent = speed
      ? `${(speed * 3.6).toFixed(1)} km/h`
      : "0 km/h";
    this.elements.heading.textContent = heading
      ? `${Math.round(heading)}°`
      : "--°";
    this.elements.lastUpdate.textContent = timestamp.toLocaleTimeString();
  }

  updateMap(lat, lng, accuracy) {
    const position = [lat, lng];

    // Update marker
    if (this.marker) {
      this.marker.setLatLng(position);
    } else {
      this.marker = L.marker(position)
        .addTo(this.map)
        .bindPopup(
          `<b>Current Location</b><br>Accuracy: ${Math.round(accuracy)}m`
        )
        .openPopup();
    }

    // Add to path if tracking
    if (this.isTracking) {
      this.pathCoordinates.push(position);
      this.path.setLatLngs(this.pathCoordinates);
    }

    // Center map on current location
    this.map.setView(position, Math.max(this.map.getZoom(), 15));

    // Add accuracy circle
    if (this.accuracyCircle) {
      this.map.removeLayer(this.accuracyCircle);
    }
    this.accuracyCircle = L.circle(position, {
      radius: accuracy,
      fillColor: "#007bff",
      fillOpacity: 0.1,
      color: "#007bff",
      weight: 1,
    }).addTo(this.map);
  }

  async fetchAddress(lat, lng) {
    try {
      // Using Nominatim API for reverse geocoding (free)
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`
      );

      if (response.ok) {
        const data = await response.json();
        if (data.display_name) {
          this.elements.address.textContent = data.display_name;
        } else {
          this.elements.address.textContent = "Address not found";
        }
      } else {
        this.elements.address.textContent = "Unable to fetch address";
      }
    } catch (error) {
      console.error("Error fetching address:", error);
      this.elements.address.textContent = "Error fetching address";
    }
  }

  addToHistory(lat, lng, accuracy, speed, heading, timestamp) {
    const locationData = {
      latitude: lat,
      longitude: lng,
      accuracy,
      speed,
      heading,
      timestamp: timestamp.toISOString(),
      id: Date.now() + Math.random(), // Simple unique ID
    };

    this.locationHistory.unshift(locationData); // Add to beginning

    // Limit history to last 100 entries
    if (this.locationHistory.length > 100) {
      this.locationHistory = this.locationHistory.slice(0, 100);
    }

    this.updateHistoryDisplay();
    this.saveHistoryToStorage();
  }

  updateHistoryDisplay() {
    if (this.locationHistory.length === 0) {
      this.elements.historyList.innerHTML =
        '<p class="empty-state">No location data yet. Start tracking to see history.</p>';
      return;
    }

    const historyHTML = this.locationHistory
      .map((location) => {
        const date = new Date(location.timestamp);
        const speedText = location.speed
          ? `${(location.speed * 3.6).toFixed(1)} km/h`
          : "0 km/h";
        const headingText = location.heading
          ? `${Math.round(location.heading)}°`
          : "--°";

        return `
                <div class="history-item" data-id="${location.id}">
                    <div class="history-time">${date.toLocaleString()}</div>
                    <div class="history-coords">
                        📍 ${location.latitude.toFixed(
                          6
                        )}, ${location.longitude.toFixed(6)}
                    </div>
                    <div class="history-details">
                        ⚡ Speed: ${speedText} | 🧭 Heading: ${headingText}
                    </div>
                    <div class="history-accuracy">📏 Accuracy: ±${Math.round(
                      location.accuracy
                    )}m</div>
                </div>
            `;
      })
      .join("");

    this.elements.historyList.innerHTML = historyHTML;
  }

  updateTrackingStatus() {
    if (this.isTracking) {
      this.elements.status.textContent = "Active";
      this.elements.status.className = "status-active";
      this.elements.startBtn.disabled = true;
      this.elements.stopBtn.disabled = false;
    } else {
      this.elements.status.textContent = "Inactive";
      this.elements.status.className = "status-inactive";
      this.elements.startBtn.disabled = false;
      this.elements.stopBtn.disabled = true;
    }
  }

  clearHistory() {
    if (confirm("Are you sure you want to clear all location history?")) {
      this.locationHistory = [];
      this.pathCoordinates = [];
      this.path.setLatLngs([]);
      this.updateHistoryDisplay();
      this.saveHistoryToStorage();
      this.showNotification("History cleared successfully", "success");
    }
  }

  exportHistory() {
    if (this.locationHistory.length === 0) {
      this.showError("No location data to export.");
      return;
    }

    const dataStr = JSON.stringify(this.locationHistory, null, 2);
    const dataBlob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(dataBlob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `location-history-${
      new Date().toISOString().split("T")[0]
    }.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    URL.revokeObjectURL(url);
    this.showNotification("History exported successfully", "success");
  }

  saveHistoryToStorage() {
    try {
      localStorage.setItem(
        "locationHistory",
        JSON.stringify(this.locationHistory)
      );
    } catch (error) {
      console.error("Error saving to localStorage:", error);
    }
  }

  loadHistoryFromStorage() {
    try {
      const stored = localStorage.getItem("locationHistory");
      if (stored) {
        this.locationHistory = JSON.parse(stored);
        this.updateHistoryDisplay();
      }
    } catch (error) {
      console.error("Error loading from localStorage:", error);
    }
  }

  showError(message) {
    this.elements.errorMessage.textContent = message;
    this.elements.errorModal.style.display = "block";
  }

  hideError() {
    this.elements.errorModal.style.display = "none";
  }

  showNotification(message, type = "info") {
    // Create notification element
    const notification = document.createElement("div");
    notification.className = `notification notification-${type}`;
    notification.textContent = message;

    // Style the notification
    Object.assign(notification.style, {
      position: "fixed",
      top: "20px",
      right: "20px",
      padding: "15px 20px",
      borderRadius: "8px",
      color: "white",
      fontSize: "14px",
      fontWeight: "600",
      zIndex: "1001",
      minWidth: "250px",
      boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
      transform: "translateX(100%)",
      transition: "transform 0.3s ease",
    });

    // Set background color based on type
    const colors = {
      success: "#28a745",
      error: "#dc3545",
      info: "#007bff",
      warning: "#ffc107",
    };
    notification.style.backgroundColor = colors[type] || colors.info;

    document.body.appendChild(notification);

    // Animate in
    setTimeout(() => {
      notification.style.transform = "translateX(0)";
    }, 100);

    // Remove after 3 seconds
    setTimeout(() => {
      notification.style.transform = "translateX(100%)";
      setTimeout(() => {
        if (document.body.contains(notification)) {
          document.body.removeChild(notification);
        }
      }, 300);
    }, 3000);
  }
}

// Initialize the application when DOM is loaded
document.addEventListener("DOMContentLoaded", () => {
  // Check if geolocation is supported
  if (!navigator.geolocation) {
    alert(
      "Geolocation is not supported by this browser. Please use a modern browser to access location features."
    );
    return;
  }

  // Initialize the location tracker
  window.locationTracker = new LocationTracker();

  console.log("Live Location Tracker initialized successfully!");

  // Optional: Request permission immediately for better UX
  if (navigator.permissions) {
    navigator.permissions.query({ name: "geolocation" }).then((result) => {
      console.log("Geolocation permission status:", result.state);
      if (result.state === "denied") {
        console.warn(
          "Geolocation permission denied. User needs to enable it manually."
        );
      }
    });
  }
});

// Service Worker registration for PWA capabilities (optional)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    // Note: You would need to create a service worker file for this to work
    // navigator.serviceWorker.register('/sw.js')
    //     .then((registration) => {
    //         console.log('SW registered: ', registration);
    //     })
    //     .catch((registrationError) => {
    //         console.log('SW registration failed: ', registrationError);
    //     });
  });
}