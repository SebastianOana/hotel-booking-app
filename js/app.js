const { ipcRenderer } = require('electron');

class HotelBookingApp {
    constructor() {
        this.rooms = [];
        this.bookings = [];
        this.currentDate = new Date();
        this.viewMode = 'month';
        this.selectedRooms = new Set();
        this.isDarkMode = localStorage.getItem('darkMode') === 'true';
        this.init();
    }

    async init() {
        await this.loadData();
        this.setupEventListeners();
        this.renderDashboard();
        this.renderRooms();
        this.renderCalendar();
        this.renderBookings();
        this.applyTheme();
    }

    async loadData() {
        try {
            const data = await ipcRenderer.invoke('load-data');
            if (data) {
                this.rooms = data.rooms || [];
                this.bookings = data.bookings || [];
            }
        } catch (error) {
            console.error('Error loading data:', error);
        }
    }

    async saveData() {
        try {
            const data = {
                rooms: this.rooms,
                bookings: this.bookings,
                lastUpdated: new Date().toISOString()
            };
            await ipcRenderer.invoke('save-data', data);
        } catch (error) {
            console.error('Error saving data:', error);
        }
    }

    setupEventListeners() {
        // Navigation
        document.getElementById('dashboardBtn').addEventListener('click', () => this.showSection('dashboard'));
        document.getElementById('roomsBtn').addEventListener('click', () => this.showSection('rooms'));
        document.getElementById('calendarBtn').addEventListener('click', () => this.showSection('calendar'));
        document.getElementById('bookingsBtn').addEventListener('click', () => this.showSection('bookings'));
        document.getElementById('historyBtn').addEventListener('click', () => this.showSection('history'));
        document.getElementById('themeToggle').addEventListener('click', () => this.toggleTheme());

        // Room management
        document.getElementById('addRoomBtn').addEventListener('click', () => this.showRoomModal());
        document.getElementById('roomForm').addEventListener('submit', (e) => this.handleRoomSubmit(e));

        // Booking management
        document.getElementById('addBookingBtn').addEventListener('click', () => this.showBookingModal());
        document.getElementById('bookingForm').addEventListener('submit', (e) => this.handleBookingSubmit(e));

        // Calendar controls
        document.getElementById('prevMonth').addEventListener('click', () => this.changeMonth(-1));
        document.getElementById('nextMonth').addEventListener('click', () => this.changeMonth(1));
        document.getElementById('clearFilter').addEventListener('click', () => this.clearRoomFilter());
        document.getElementById('availabilityStart').addEventListener('change', () => this.updateAvailabilityEndDate());

        // Modal close buttons
        document.querySelectorAll('.close').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const modal = e.target.closest('.modal');
                this.closeModal(modal.id);
            });
        });

        // Booking form auto-calculation
        document.getElementById('checkIn').addEventListener('change', () => {
            this.updateCheckOutMinDate();
            this.updateAvailableRooms();
            this.calculateTotalPrice();
        });
        document.getElementById('checkOut').addEventListener('change', () => {
            this.updateAvailableRooms();
            this.calculateTotalPrice();
        });
        document.getElementById('bookingRoom').addEventListener('change', () => this.calculateTotalPrice());

        // Window click to close modals
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                this.closeModal(e.target.id);
            }
        });
    }

    showSection(section) {
        // Update navigation
        document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
        document.getElementById(section + 'Btn').classList.add('active');

        // Show section
        document.querySelectorAll('.section').forEach(sec => sec.classList.remove('active'));
        document.getElementById(section + 'Section').classList.add('active');

        // Refresh content
        if (section === 'calendar') {
            this.renderRoomFilter();
            this.renderRoomLegend();
            this.renderCalendar();
        }
        if (section === 'bookings') this.renderBookings();
        if (section === 'history') this.renderHistory();
        if (section === 'dashboard') this.renderDashboard();
    }

    // Room Management
    showRoomModal(room = null) {
        const modal = document.getElementById('roomModal');
        const form = document.getElementById('roomForm');
        
        if (room) {
            document.getElementById('roomModalTitle').textContent = 'Edit Room';
            document.getElementById('roomId').value = room.id;
            document.getElementById('roomNumber').value = room.number;
            document.getElementById('roomType').value = room.type;
            document.getElementById('roomPrice').value = room.price;
            document.getElementById('roomCapacity').value = room.capacity;
            document.getElementById('roomColor').value = room.color || '#667eea';
            document.getElementById('roomDescription').value = room.description || '';
        } else {
            document.getElementById('roomModalTitle').textContent = 'Add Room';
            form.reset();
            document.getElementById('roomId').value = '';
        }
        
        modal.style.display = 'block';
    }

    handleRoomSubmit(e) {
        e.preventDefault();
        
        const form = e.target;
        const roomId = form.roomId.value;
        const roomData = {
            id: roomId || Date.now().toString(),
            number: form.roomNumber.value.trim(),
            type: form.roomType.value,
            price: parseFloat(form.roomPrice.value) || 0,
            capacity: parseInt(form.roomCapacity.value) || 1,
            color: form.roomColor.value,
            description: form.roomDescription.value.trim()
        };

        if (roomId) {
            // Edit existing room
            const index = this.rooms.findIndex(r => r.id === roomId);
            if (index !== -1) {
                this.rooms[index] = roomData;
            }
        } else {
            // Add new room
            this.rooms.push(roomData);
        }

        this.saveData();
        this.renderRooms();
        this.updateBookingRoomOptions();
        this.closeModal('roomModal');
    }

    deleteRoom(roomId) {
        const room = this.rooms.find(r => r.id === roomId);
        const relatedBookings = this.bookings.filter(b => b.roomId === roomId);
        
        this.showDeleteModal('room', {
            title: `Delete Room ${room.number}?`,
            details: [
                `Room Type: ${room.type}`,
                `Price: ${room.price} RON/night`,
                `Capacity: ${room.capacity} guests`
            ],
            warning: relatedBookings.length > 0 ? `This will also delete ${relatedBookings.length} booking(s)` : null,
            onConfirm: () => {
                this.rooms = this.rooms.filter(r => r.id !== roomId);
                this.bookings = this.bookings.filter(b => b.roomId !== roomId);
                this.saveData();
                this.renderRooms();
                this.renderBookings();
            }
        });
    }

    renderRooms() {
        const container = document.getElementById('roomsList');
        
        if (this.rooms.length === 0) {
            container.innerHTML = '<p>No rooms added yet. Click "Add Room" to get started.</p>';
            return;
        }

        container.innerHTML = this.rooms.map(room => `
            <div class="room-card" style="border-left: 4px solid ${room.color || '#667eea'}">
                <div class="room-header">
                    <span class="room-number">Room ${room.number}</span>
                    <span class="room-type" style="background: ${room.color || '#667eea'}">${room.type}</span>
                </div>
                <div class="room-details">
                    <div class="room-price">${parseFloat(room.price).toFixed(2)} RON/night</div>
                    <div class="room-capacity">Max ${room.capacity} guests</div>
                    ${room.description ? `<div class="room-description">${room.description}</div>` : ''}
                </div>
                <div class="room-actions">
                    <button class="btn btn-secondary" onclick="app.showRoomModal(${JSON.stringify(room).replace(/"/g, '&quot;')})">Edit</button>
                    <button class="btn btn-danger" onclick="app.deleteRoom('${room.id}')">Delete</button>
                </div>
            </div>
        `).join('');
    }

    // Booking Management
    showBookingModal(booking = null) {
        const modal = document.getElementById('bookingModal');
        const form = document.getElementById('bookingForm');
        
        this.updateBookingRoomOptions();
        
        if (booking) {
            document.getElementById('bookingModalTitle').textContent = 'Edit Booking';
            document.getElementById('bookingId').value = booking.id;
            document.getElementById('guestName').value = booking.guestName;
            document.getElementById('guestEmail').value = booking.guestEmail || '';
            document.getElementById('guestPhone').value = booking.guestPhone || '';
            document.getElementById('bookingRoom').value = booking.roomId;
            document.getElementById('checkIn').value = booking.checkIn;
            document.getElementById('checkOut').value = booking.checkOut;
            document.getElementById('guests').value = booking.guests;
            document.getElementById('totalPrice').value = booking.totalPrice;
            
            // Set minimum dates for editing
            const today = new Date().toISOString().split('T')[0];
            document.getElementById('checkIn').min = today;
            document.getElementById('checkOut').min = today;
            this.updateCheckOutMinDate();
        } else {
            document.getElementById('bookingModalTitle').textContent = 'New Booking';
            form.reset();
            document.getElementById('bookingId').value = '';
            // Clear all form fields explicitly
            document.getElementById('guestName').value = '';
            document.getElementById('guestEmail').value = '';
            document.getElementById('guestPhone').value = '';
            document.getElementById('bookingRoom').value = '';
            document.getElementById('checkIn').value = '';
            document.getElementById('checkOut').value = '';
            document.getElementById('guests').value = '';
            document.getElementById('totalPrice').value = '';
            // Set minimum date to today
            const today = new Date().toISOString().split('T')[0];
            document.getElementById('checkIn').min = today;
            document.getElementById('checkOut').min = today;
            this.updateCheckOutMinDate();
        }
        
        modal.style.display = 'block';
        // Ensure form inputs are enabled
        setTimeout(() => {
            const inputs = form.querySelectorAll('input, select, textarea');
            inputs.forEach(input => {
                input.disabled = false;
                input.readOnly = false;
            });
        }, 100);
    }

    updateBookingRoomOptions() {
        const select = document.getElementById('bookingRoom');
        select.innerHTML = '<option value="">Select a room</option>' + 
            this.rooms.map(room => `<option value="${room.id}">Room ${room.number} (${room.type})</option>`).join('');
    }

    updateAvailableRooms() {
        const checkIn = document.getElementById('checkIn').value;
        const checkOut = document.getElementById('checkOut').value;
        const select = document.getElementById('bookingRoom');
        const currentSelection = select.value;
        const editingBookingId = document.getElementById('bookingId').value;
        
        if (!checkIn || !checkOut) {
            this.updateBookingRoomOptions();
            return;
        }
        
        const availableRooms = this.getAvailableRooms(checkIn, checkOut, editingBookingId);
        const unavailableRooms = this.rooms.filter(room => 
            !availableRooms.some(availRoom => availRoom.id === room.id)
        );
        
        let options = '<option value="">Select a room</option>';
        
        // Add available rooms
        availableRooms.forEach(room => {
            options += `<option value="${room.id}">Room ${room.number} (${room.type}) - Available</option>`;
        });
        
        // Add unavailable rooms (disabled)
        unavailableRooms.forEach(room => {
            const conflictingBooking = this.bookings.find(booking => 
                booking.roomId === room.id && 
                !booking.checkedOut &&
                booking.id !== editingBookingId &&
                new Date(checkIn) < new Date(booking.checkOut) &&
                new Date(checkOut) > new Date(booking.checkIn)
            );
            
            const conflictText = conflictingBooking ? 
                ` - Booked (${new Date(conflictingBooking.checkIn).toLocaleDateString()} - ${new Date(conflictingBooking.checkOut).toLocaleDateString()})` : 
                ' - Unavailable';
                
            options += `<option value="${room.id}" disabled>Room ${room.number} (${room.type})${conflictText}</option>`;
        });
        
        select.innerHTML = options;
        
        // Restore selection if still available
        if (currentSelection && availableRooms.some(room => room.id === currentSelection)) {
            select.value = currentSelection;
        } else if (currentSelection && unavailableRooms.some(room => room.id === currentSelection)) {
            // Show warning if previously selected room is now unavailable
            select.value = '';
            const room = this.rooms.find(r => r.id === currentSelection);
            if (room) {
                this.showRoomUnavailableModal(room, checkIn, checkOut);
            }
        }
    }

    updateCheckOutMinDate() {
        const checkInValue = document.getElementById('checkIn').value;
        const checkOutField = document.getElementById('checkOut');
        
        if (checkInValue) {
            const checkInDate = new Date(checkInValue);
            checkInDate.setDate(checkInDate.getDate() + 1); // Next day minimum
            const minCheckOut = checkInDate.toISOString().split('T')[0];
            checkOutField.min = minCheckOut;
            
            // If current check-out is before new minimum, clear it
            if (checkOutField.value && checkOutField.value <= checkInValue) {
                checkOutField.value = '';
                document.getElementById('totalPrice').value = '';
            }
        }
    }

    calculateTotalPrice() {
        const checkIn = document.getElementById('checkIn').value;
        const checkOut = document.getElementById('checkOut').value;
        const roomId = document.getElementById('bookingRoom').value;
        
        if (checkIn && checkOut && roomId) {
            const room = this.rooms.find(r => r.id === roomId);
            const nights = Math.ceil((new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24));
            const total = nights * room.price;
            document.getElementById('totalPrice').value = total.toFixed(2);
        }
    }

    handleBookingSubmit(e) {
        e.preventDefault();
        
        const form = e.target;
        const bookingId = form.bookingId.value;
        // Validate dates
        const checkInDate = new Date(form.checkIn.value);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        if (checkInDate < today) {
            alert('Cannot book rooms for past dates!');
            return;
        }
        
        const bookingData = {
            id: bookingId || Date.now().toString(),
            guestName: form.guestName.value.trim(),
            guestEmail: form.guestEmail.value.trim(),
            guestPhone: form.guestPhone.value.trim(),
            roomId: form.bookingRoom.value,
            checkIn: form.checkIn.value,
            checkOut: form.checkOut.value,
            guests: parseInt(form.guests.value) || 1,
            totalPrice: parseFloat(form.totalPrice.value) || 0,
            createdAt: bookingId ? this.bookings.find(b => b.id === bookingId)?.createdAt || new Date().toISOString() : new Date().toISOString()
        };

        // Check for conflicts
        if (this.hasBookingConflict(bookingData)) {
            this.showConflictModal(bookingData);
            return;
        }

        if (bookingId) {
            // Edit existing booking
            const index = this.bookings.findIndex(b => b.id === bookingId);
            if (index !== -1) {
                this.bookings[index] = bookingData;
            }
        } else {
            // Add new booking
            this.bookings.push(bookingData);
        }

        this.saveData();
        this.renderBookings();
        this.renderCalendar();
        this.closeModal('bookingModal');
    }

    hasBookingConflict(newBooking) {
        return this.bookings.some(booking => {
            // Skip same booking or different room
            if (booking.id === newBooking.id || booking.roomId !== newBooking.roomId) {
                return false;
            }
            
            // Skip checked-out bookings completely
            if (booking.checkedOut) {
                return false;
            }
            
            const newStart = new Date(newBooking.checkIn);
            const newEnd = new Date(newBooking.checkOut);
            const existingStart = new Date(booking.checkIn);
            const existingEnd = new Date(booking.checkOut);
            
            return newStart < existingEnd && newEnd > existingStart;
        });
    }

    deleteBooking(bookingId) {
        const booking = this.bookings.find(b => b.id === bookingId);
        const room = this.rooms.find(r => r.id === booking.roomId);
        
        this.showDeleteModal('booking', {
            title: `Delete booking for ${booking.guestName}?`,
            details: [
                `Room: ${room ? room.number : 'Unknown'} (${room ? room.type : 'Unknown'})`,
                `Dates: ${new Date(booking.checkIn).toLocaleDateString()} - ${new Date(booking.checkOut).toLocaleDateString()}`,
                `Guests: ${booking.guests}`,
                `Total: ${booking.totalPrice} RON`
            ],
            warning: null,
            onConfirm: () => {
                this.bookings = this.bookings.filter(b => b.id !== bookingId);
                this.saveData();
                this.renderBookings();
                this.renderCalendar();
            }
        });
    }

    renderBookings() {
        const container = document.getElementById('bookingsList');
        
        if (this.bookings.length === 0) {
            container.innerHTML = '<p>No bookings yet. Click "New Booking" to add one.</p>';
            return;
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const activeBookings = this.bookings.filter(booking => !booking.checkedOut);
        const sortedBookings = activeBookings.sort((a, b) => new Date(a.checkIn) - new Date(b.checkIn));
        
        if (activeBookings.length === 0) {
            container.innerHTML = '<p>No active bookings. Click "New Booking" to add one.</p>';
            return;
        }
        
        container.innerHTML = sortedBookings.map(booking => {
            const room = this.rooms.find(r => r.id === booking.roomId);
            const checkIn = new Date(booking.checkIn).toLocaleDateString();
            const checkOut = new Date(booking.checkOut).toLocaleDateString();
            const checkOutDate = new Date(booking.checkOut);
            const checkInDate = new Date(booking.checkIn);
            checkOutDate.setHours(0, 0, 0, 0);
            checkInDate.setHours(0, 0, 0, 0);
            const nights = Math.ceil((checkOutDate - checkInDate) / (1000 * 60 * 60 * 24));
            
            let status = 'upcoming';
            let statusText = '🔵 Upcoming';
            let statusClass = 'status-upcoming';
            
            if (checkOutDate < today) {
                status = 'completed';
                statusText = '✅ Completed';
                statusClass = 'status-completed';
            } else if (checkInDate <= today && checkOutDate > today) {
                status = 'current';
                statusText = '🟢 Current';
                statusClass = 'status-current';
            }
            
            return `
                <div class="booking-card ${statusClass}">
                    <div class="booking-info">
                        <div class="booking-header">
                            <h4>${booking.guestName}</h4>
                            <span class="booking-status">${statusText}</span>
                        </div>
                        <div class="booking-details">
                            <div>Room ${room ? room.number : 'Unknown'} • ${checkIn} - ${checkOut} (${nights} nights)</div>
                            <div>${booking.guests} guests • ${booking.totalPrice} RON</div>
                            ${booking.checkedIn ? `<div>✅ Checked in: ${new Date(booking.checkedInAt).toLocaleString()}</div>` : ''}
                            ${booking.checkedOut ? `<div>🚪 Checked out: ${new Date(booking.checkedOutAt).toLocaleString()}</div>` : ''}
                            ${booking.guestEmail ? `<div>📧 <a href="mailto:${booking.guestEmail}" class="email-link">${booking.guestEmail}</a></div>` : ''}
                            ${booking.guestPhone ? `<div>📞 <span class="phone-link" onclick="app.copyToClipboard('${booking.guestPhone}')" title="Click to copy">${booking.guestPhone}</span></div>` : ''}
                        </div>
                    </div>
                    <div class="booking-actions">
                        ${status === 'current' && !booking.checkedIn ? `<button class="btn btn-success" onclick="app.confirmCheckIn('${booking.id}')">Check In</button>` : ''}
                        ${status === 'current' && booking.checkedIn && !booking.checkedOut ? `<button class="btn btn-warning" onclick="app.confirmCheckOut('${booking.id}')">Check Out</button>` : ''}
                        <button class="btn btn-secondary" onclick="app.showBookingModal(${JSON.stringify(booking).replace(/"/g, '&quot;')})">Edit</button>
                        <button class="btn btn-danger" onclick="app.deleteBooking('${booking.id}')">Delete</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    // Calendar Management
    changeMonth(direction) {
        this.currentDate.setMonth(this.currentDate.getMonth() + direction);
        this.renderCalendar();
    }

    renderCalendar() {
        const container = document.getElementById('calendarContainer');
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'];
        
        document.getElementById('currentMonth').textContent = 
            `${monthNames[this.currentDate.getMonth()]} ${this.currentDate.getFullYear()}`;

        if (this.viewMode === 'month') {
            this.renderMonthView(container);
        }
        // Week and day views can be implemented later
    }

    renderMonthView(container) {
        const year = this.currentDate.getFullYear();
        const month = this.currentDate.getMonth();
        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);
        const startDate = new Date(firstDay);
        startDate.setDate(startDate.getDate() - firstDay.getDay());

        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        let html = '<div class="calendar-grid">';
        
        // Header
        days.forEach(day => {
            html += `<div class="calendar-header">${day}</div>`;
        });

        // Days
        const today = new Date();
        for (let i = 0; i < 42; i++) {
            const currentDay = new Date(startDate);
            currentDay.setDate(startDate.getDate() + i);
            
            const isCurrentMonth = currentDay.getMonth() === month;
            const isToday = currentDay.toDateString() === today.toDateString();
            const dayBookings = this.getBookingsForDate(currentDay);
            
            let classes = 'calendar-day';
            if (!isCurrentMonth) classes += ' other-month';
            if (isToday) classes += ' today';
            if (dayBookings.length > 0) classes += ' booked';
            
            let bookingColors = '';
            if (dayBookings.length > 0) {
                const uniqueRooms = [...new Set(dayBookings.map(b => b.roomId))];
                bookingColors = uniqueRooms.map(roomId => {
                    const room = this.rooms.find(r => r.id === roomId);
                    return room ? room.color || '#667eea' : '#667eea';
                }).map((color, index) => 
                    `<div class="booking-dot" style="background: ${color}; left: ${index * 6}px"></div>`
                ).join('');
            }
            
            html += `
                <div class="${classes}" onclick="app.showDayOptions('${currentDay.toISOString()}')">
                    <div class="day-number">${currentDay.getDate()}</div>
                    <div class="day-bookings">
                        ${dayBookings.length > 0 ? `<div class="booking-indicators">${bookingColors}</div>` : ''}
                        ${dayBookings.length > 0 ? `<div class="booking-count">${dayBookings.length}</div>` : ''}
                    </div>
                </div>
            `;
        }
        
        html += '</div>';
        container.innerHTML = html;
    }

    getBookingsForDate(date) {
        const dateStr = date.toISOString().split('T')[0];
        let bookings = this.bookings.filter(booking => {
            const checkIn = booking.checkIn;
            const checkOut = booking.checkOut;
            return dateStr >= checkIn && dateStr < checkOut && !booking.checkedOut;
        });
        
        // Filter by selected rooms if any are selected
        if (this.selectedRooms.size > 0) {
            bookings = bookings.filter(booking => this.selectedRooms.has(booking.roomId));
        }
        
        return bookings;
    }

    showDayOptions(dateStr) {
        const date = new Date(dateStr);
        const bookings = this.getBookingsForDate(date);
        
        const modal = document.getElementById('dayOptionsModal') || this.createDayOptionsModal();
        const title = document.getElementById('dayOptionsTitle');
        const content = document.getElementById('dayOptionsContent');
        
        title.textContent = `${date.toLocaleDateString()}`;
        
        content.innerHTML = `
            <div class="day-options">
                <button class="btn btn-primary day-option-btn" onclick="app.showDayBookings('${dateStr}'); app.closeModal('dayOptionsModal')">
                    📅 View Bookings (${bookings.length})
                </button>
                <button class="btn btn-success day-option-btn" onclick="app.showDayAvailability('${dateStr}'); app.closeModal('dayOptionsModal')">
                    🏨 Check Available Rooms
                </button>
            </div>
        `;
        
        modal.style.display = 'block';
    }

    createDayOptionsModal() {
        const modal = document.createElement('div');
        modal.id = 'dayOptionsModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content day-options-modal">
                <span class="close" onclick="closeModal('dayOptionsModal')">&times;</span>
                <h3 id="dayOptionsTitle">Day Options</h3>
                <div id="dayOptionsContent"></div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    showDayBookings(dateStr) {
        const date = new Date(dateStr);
        const bookings = this.getBookingsForDate(date);
        
        if (bookings.length === 0) {
            this.showBookingDetailsModal(date, []);
            return;
        }
        
        this.showBookingDetailsModal(date, bookings);
    }

    showBookingDetailsModal(date, bookings) {
        const modal = document.getElementById('dayBookingsModal') || this.createDayBookingsModal();
        const title = document.getElementById('dayBookingsTitle');
        const content = document.getElementById('dayBookingsContent');
        
        title.textContent = `Bookings for ${date.toLocaleDateString()}`;
        
        if (bookings.length === 0) {
            content.innerHTML = '<p class="no-bookings">No bookings for this day</p>';
        } else {
            content.innerHTML = bookings.map(booking => {
                const room = this.rooms.find(r => r.id === booking.roomId);
                const checkIn = new Date(booking.checkIn).toLocaleDateString();
                const checkOut = new Date(booking.checkOut).toLocaleDateString();
                
                return `
                    <div class="day-booking-item">
                        <div class="booking-guest">
                            <strong>${booking.guestName}</strong>
                            ${booking.guestEmail ? `<br><small>📧 ${booking.guestEmail}</small>` : ''}
                            ${booking.guestPhone ? `<br><small>📞 ${booking.guestPhone}</small>` : ''}
                        </div>
                        <div class="booking-details">
                            <div><strong>Room ${room ? room.number : 'Unknown'}</strong> (${room ? room.type : 'Unknown'})</div>
                            <div>${checkIn} → ${checkOut}</div>
                            <div>${booking.guests} guest(s) • <strong>${booking.totalPrice} RON</strong></div>
                        </div>
                    </div>
                `;
            }).join('');
        }
        
        modal.style.display = 'block';
    }

    createDayBookingsModal() {
        const modal = document.createElement('div');
        modal.id = 'dayBookingsModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <span class="close" onclick="closeModal('dayBookingsModal')">&times;</span>
                <h3 id="dayBookingsTitle">Day Bookings</h3>
                <div id="dayBookingsContent"></div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    showDeleteModal(type, options) {
        const modal = document.getElementById('deleteModal') || this.createDeleteModal();
        const title = document.getElementById('deleteTitle');
        const content = document.getElementById('deleteContent');
        const confirmBtn = document.getElementById('deleteConfirm');
        
        title.textContent = options.title;
        
        let html = '<div class="delete-details">';
        options.details.forEach(detail => {
            html += `<div class="delete-detail">${detail}</div>`;
        });
        html += '</div>';
        
        if (options.warning) {
            html += `<div class="delete-warning">⚠️ ${options.warning}</div>`;
        }
        
        content.innerHTML = html;
        
        confirmBtn.onclick = () => {
            options.onConfirm();
            this.closeModal('deleteModal');
        };
        
        modal.style.display = 'block';
    }

    createDeleteModal() {
        const modal = document.createElement('div');
        modal.id = 'deleteModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content delete-modal">
                <span class="close" onclick="closeModal('deleteModal')">&times;</span>
                <h3 id="deleteTitle">Confirm Delete</h3>
                <div id="deleteContent"></div>
                <div class="form-actions">
                    <button id="deleteConfirm" class="btn btn-danger">Delete</button>
                    <button type="button" class="btn btn-secondary" onclick="closeModal('deleteModal')">Cancel</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    showConflictModal(bookingData) {
        const modal = document.getElementById('conflictModal') || this.createConflictModal();
        const room = this.rooms.find(r => r.id === bookingData.roomId);
        const conflictingBookings = this.bookings.filter(booking => {
            if (booking.roomId !== bookingData.roomId) return false;
            const newStart = new Date(bookingData.checkIn);
            const newEnd = new Date(bookingData.checkOut);
            const existingStart = new Date(booking.checkIn);
            const existingEnd = new Date(booking.checkOut);
            return newStart < existingEnd && newEnd > existingStart;
        });

        document.getElementById('conflictTitle').textContent = 'Booking Conflict';
        document.getElementById('conflictContent').innerHTML = `
            <div class="conflict-info">
                <p><strong>Room ${room.number} is already booked for these dates:</strong></p>
                ${conflictingBookings.map(booking => `
                    <div class="conflict-booking">
                        <div><strong>${booking.guestName}</strong></div>
                        <div>${new Date(booking.checkIn).toLocaleDateString()} - ${new Date(booking.checkOut).toLocaleDateString()}</div>
                    </div>
                `).join('')}
                <p>Please select different dates or another room.</p>
            </div>
        `;
        
        modal.style.display = 'block';
    }

    createConflictModal() {
        const modal = document.createElement('div');
        modal.id = 'conflictModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content conflict-modal">
                <span class="close" onclick="closeModal('conflictModal')">&times;</span>
                <h3 id="conflictTitle">Booking Conflict</h3>
                <div id="conflictContent"></div>
                <div class="form-actions">
                    <button type="button" class="btn btn-primary" onclick="closeModal('conflictModal')">OK</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    renderRoomFilter() {
        const container = document.getElementById('roomCheckboxes');
        if (this.rooms.length === 0) {
            container.innerHTML = '<p class="no-rooms">No rooms available</p>';
            return;
        }
        
        container.innerHTML = this.rooms.map(room => `
            <label class="room-checkbox">
                <input type="checkbox" value="${room.id}" onchange="app.toggleRoomFilter('${room.id}')">
                <span>Room ${room.number}</span>
            </label>
        `).join('');
    }

    toggleRoomFilter(roomId) {
        if (this.selectedRooms.has(roomId)) {
            this.selectedRooms.delete(roomId);
        } else {
            this.selectedRooms.add(roomId);
        }
        this.renderCalendar();
    }

    clearRoomFilter() {
        this.selectedRooms.clear();
        const checkboxes = document.querySelectorAll('#roomCheckboxes input[type="checkbox"]');
        checkboxes.forEach(cb => cb.checked = false);
        this.renderCalendar();
    }

    toggleDropdown(dropdownId) {
        const content = document.getElementById(dropdownId + 'Content');
        const arrow = document.getElementById(dropdownId + 'Arrow');
        
        if (content.style.display === 'none' || !content.style.display) {
            content.style.display = 'block';
            arrow.textContent = '▲';
        } else {
            content.style.display = 'none';
            arrow.textContent = '▼';
        }
    }

    renderRoomLegend() {
        const container = document.getElementById('roomLegend');
        if (this.rooms.length === 0) {
            container.innerHTML = '<p class="no-rooms">No rooms available</p>';
            return;
        }
        
        container.innerHTML = this.rooms.map(room => `
            <div class="legend-item">
                <div class="legend-color" style="background: ${room.color || '#667eea'}"></div>
                <span>Room ${room.number}</span>
            </div>
        `).join('');
    }

    confirmCheckIn(bookingId) {
        const booking = this.bookings.find(b => b.id === bookingId);
        const room = this.rooms.find(r => r.id === booking.roomId);
        
        this.showCheckInModal(booking, room);
    }

    confirmCheckOut(bookingId) {
        const booking = this.bookings.find(b => b.id === bookingId);
        const room = this.rooms.find(r => r.id === booking.roomId);
        
        this.showCheckOutModal(booking, room);
    }

    renderHistory() {
        const container = document.getElementById('historyList');
        
        const completedBookings = this.bookings.filter(booking => booking.checkedOut);
        
        if (completedBookings.length === 0) {
            container.innerHTML = '<p>No completed bookings yet.</p>';
            return;
        }
        
        const sortedBookings = completedBookings.sort((a, b) => new Date(b.checkedOutAt) - new Date(a.checkedOutAt));
        
        container.innerHTML = sortedBookings.map(booking => {
            const room = this.rooms.find(r => r.id === booking.roomId);
            const checkIn = new Date(booking.checkIn).toLocaleDateString();
            const checkOut = new Date(booking.checkOut).toLocaleDateString();
            
            return `
                <div class="booking-card status-completed">
                    <div class="booking-info">
                        <div class="booking-header">
                            <h4>${booking.guestName}</h4>
                            <span class="booking-status">✅ Completed</span>
                        </div>
                        <div class="booking-details">
                            <div>Room ${room ? room.number : 'Unknown'} • ${checkIn} - ${checkOut}</div>
                            <div>${booking.guests} guests • ${booking.totalPrice} RON</div>
                            <div>✅ Checked in: ${new Date(booking.checkedInAt).toLocaleString()}</div>
                            <div>🚪 Checked out: ${new Date(booking.checkedOutAt).toLocaleString()}</div>
                            ${booking.guestEmail ? `<div>📧 ${booking.guestEmail}</div>` : ''}
                            ${booking.guestPhone ? `<div>📞 ${booking.guestPhone}</div>` : ''}
                        </div>
                    </div>
                    <div class="booking-actions">
                        <button class="btn btn-secondary" onclick="app.undoCheckOut('${booking.id}')">Undo Check-Out</button>
                        <button class="btn btn-danger" onclick="app.deleteBooking('${booking.id}')">Delete</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    showCheckInModal(booking, room) {
        const modal = document.getElementById('checkInModal') || this.createCheckInModal();
        
        document.getElementById('checkInGuestName').textContent = booking.guestName;
        document.getElementById('checkInRoomNumber').textContent = room.number;
        document.getElementById('checkInRoomType').textContent = room.type;
        document.getElementById('checkInDate').textContent = new Date(booking.checkIn).toLocaleDateString();
        document.getElementById('checkInGuests').textContent = booking.guests;
        
        const confirmBtn = document.getElementById('confirmCheckInBtn');
        confirmBtn.onclick = () => {
            const index = this.bookings.findIndex(b => b.id === booking.id);
            this.bookings[index].checkedIn = true;
            this.bookings[index].checkedInAt = new Date().toISOString();
            this.saveData();
            this.renderBookings();
            this.closeModal('checkInModal');
        };
        
        modal.style.display = 'block';
    }

    createCheckInModal() {
        const modal = document.createElement('div');
        modal.id = 'checkInModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <span class="close" onclick="closeModal('checkInModal')">&times;</span>
                <h3>✅ Confirm Check-In</h3>
                <div class="checkin-details">
                    <div class="detail-row"><strong>Guest:</strong> <span id="checkInGuestName"></span></div>
                    <div class="detail-row"><strong>Room:</strong> <span id="checkInRoomNumber"></span> (<span id="checkInRoomType"></span>)</div>
                    <div class="detail-row"><strong>Check-in Date:</strong> <span id="checkInDate"></span></div>
                    <div class="detail-row"><strong>Guests:</strong> <span id="checkInGuests"></span></div>
                    <div class="detail-row"><strong>Time:</strong> ${new Date().toLocaleString()}</div>
                </div>
                <div class="form-actions">
                    <button id="confirmCheckInBtn" class="btn btn-success">Confirm Check-In</button>
                    <button type="button" class="btn btn-secondary" onclick="closeModal('checkInModal')">Cancel</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    showCheckOutModal(booking, room) {
        const modal = document.getElementById('checkOutModal') || this.createCheckOutModal();
        
        document.getElementById('checkOutGuestName').textContent = booking.guestName;
        document.getElementById('checkOutRoomNumber').textContent = room.number;
        document.getElementById('checkOutRoomType').textContent = room.type;
        document.getElementById('checkOutDate').textContent = new Date(booking.checkOut).toLocaleDateString();
        document.getElementById('checkOutTotal').textContent = booking.totalPrice + ' RON';
        
        const confirmBtn = document.getElementById('confirmCheckOutBtn');
        confirmBtn.onclick = () => {
            const index = this.bookings.findIndex(b => b.id === booking.id);
            this.bookings[index].checkedOut = true;
            this.bookings[index].checkedOutAt = new Date().toISOString();
            this.saveData();
            this.renderBookings();
            this.renderCalendar();
            this.renderDashboard();
            this.closeModal('checkOutModal');
        };
        
        modal.style.display = 'block';
    }

    createCheckOutModal() {
        const modal = document.createElement('div');
        modal.id = 'checkOutModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <span class="close" onclick="closeModal('checkOutModal')">&times;</span>
                <h3>🚪 Confirm Check-Out</h3>
                <div class="checkout-details">
                    <div class="detail-row"><strong>Guest:</strong> <span id="checkOutGuestName"></span></div>
                    <div class="detail-row"><strong>Room:</strong> <span id="checkOutRoomNumber"></span> (<span id="checkOutRoomType"></span>)</div>
                    <div class="detail-row"><strong>Check-out Date:</strong> <span id="checkOutDate"></span></div>
                    <div class="detail-row"><strong>Total Amount:</strong> <span id="checkOutTotal"></span></div>
                    <div class="detail-row"><strong>Time:</strong> ${new Date().toLocaleString()}</div>
                </div>
                <div class="form-actions">
                    <button id="confirmCheckOutBtn" class="btn btn-warning">Confirm Check-Out</button>
                    <button type="button" class="btn btn-secondary" onclick="closeModal('checkOutModal')">Cancel</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    undoCheckOut(bookingId) {
        const booking = this.bookings.find(b => b.id === bookingId);
        const room = this.rooms.find(r => r.id === booking.roomId);
        
        this.showUndoModal(booking, room);
    }

    showUndoModal(booking, room) {
        const modal = document.getElementById('undoModal') || this.createUndoModal();
        
        document.getElementById('undoGuestName').textContent = booking.guestName;
        document.getElementById('undoRoomNumber').textContent = room.number;
        document.getElementById('undoRoomType').textContent = room.type;
        document.getElementById('undoCheckOutTime').textContent = new Date(booking.checkedOutAt).toLocaleString();
        document.getElementById('undoTotal').textContent = booking.totalPrice + ' RON';
        
        const confirmBtn = document.getElementById('confirmUndoBtn');
        confirmBtn.onclick = () => {
            const index = this.bookings.findIndex(b => b.id === booking.id);
            this.bookings[index].checkedOut = false;
            delete this.bookings[index].checkedOutAt;
            this.saveData();
            this.renderHistory();
            this.renderBookings();
            this.renderCalendar();
            this.renderDashboard();
            this.closeModal('undoModal');
        };
        
        modal.style.display = 'block';
    }

    createUndoModal() {
        const modal = document.createElement('div');
        modal.id = 'undoModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <span class="close" onclick="closeModal('undoModal')">&times;</span>
                <h3>↩️ Undo Check-Out</h3>
                <div class="undo-details">
                    <div class="detail-row"><strong>Guest:</strong> <span id="undoGuestName"></span></div>
                    <div class="detail-row"><strong>Room:</strong> <span id="undoRoomNumber"></span> (<span id="undoRoomType"></span>)</div>
                    <div class="detail-row"><strong>Checked Out:</strong> <span id="undoCheckOutTime"></span></div>
                    <div class="detail-row"><strong>Total Amount:</strong> <span id="undoTotal"></span></div>
                </div>
                <div class="undo-warning">
                    ⚠️ This will move the booking back to current bookings and remove the check-out record.
                </div>
                <div class="form-actions">
                    <button id="confirmUndoBtn" class="btn btn-warning">Confirm Undo</button>
                    <button type="button" class="btn btn-secondary" onclick="closeModal('undoModal')">Cancel</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    toggleTheme() {
        this.isDarkMode = !this.isDarkMode;
        localStorage.setItem('darkMode', this.isDarkMode);
        this.applyTheme();
    }

    applyTheme() {
        const body = document.body;
        const themeIcon = document.querySelector('.theme-icon');
        
        if (this.isDarkMode) {
            body.classList.add('dark-mode');
            themeIcon.textContent = '☀️';
        } else {
            body.classList.remove('dark-mode');
            themeIcon.textContent = '🌙';
        }
    }

    renderDashboard() {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayStr = today.toISOString().split('T')[0];
        
        // Update current date
        document.getElementById('currentDate').textContent = today.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        
        // Calculate stats
        const totalRooms = this.rooms.length;
        const currentBookings = this.bookings.filter(booking => {
            const checkIn = new Date(booking.checkIn);
            const checkOut = new Date(booking.checkOut);
            checkIn.setHours(0, 0, 0, 0);
            checkOut.setHours(0, 0, 0, 0);
            return checkIn <= today && checkOut > today && booking.checkedIn && !booking.checkedOut;
        });
        
        const reservedBookings = this.bookings.filter(booking => {
            const checkIn = new Date(booking.checkIn);
            checkIn.setHours(0, 0, 0, 0);
            return checkIn > today && !booking.checkedOut;
        });
        
        const occupiedRooms = currentBookings.length;
        const reservedRooms = reservedBookings.length;
        const occupancyRate = totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;
        
        // Today's check-ins and check-outs
        const todayCheckIns = this.bookings.filter(booking => booking.checkIn === todayStr);
        const todayCheckOuts = this.bookings.filter(booking => booking.checkOut === todayStr);
        
        // Update stats
        document.getElementById('totalRooms').textContent = totalRooms;
        document.getElementById('occupiedRooms').textContent = occupiedRooms;
        document.getElementById('reservedRooms').textContent = reservedRooms;
        document.getElementById('occupancyRate').textContent = occupancyRate + '%';
        
        // Render booking info
        this.renderUpcomingArrivals();
        this.renderBookingReminders();
        this.renderDashboardAlerts(todayCheckIns, todayCheckOuts, currentBookings);
    }
    
    renderUpcomingArrivals() {
        const container = document.getElementById('upcomingArrivals');
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const nextWeek = new Date(today);
        nextWeek.setDate(today.getDate() + 7);
        
        const upcomingBookings = this.bookings.filter(booking => {
            const checkIn = new Date(booking.checkIn);
            checkIn.setHours(0, 0, 0, 0);
            return checkIn >= today && checkIn <= nextWeek && !booking.checkedOut;
        }).sort((a, b) => new Date(a.checkIn) - new Date(b.checkIn));
        
        if (upcomingBookings.length === 0) {
            container.innerHTML = '<p class="no-activity">No arrivals in the next 7 days</p>';
            return;
        }
        
        container.innerHTML = upcomingBookings.slice(0, 5).map(booking => {
            const room = this.rooms.find(r => r.id === booking.roomId);
            const checkInDate = new Date(booking.checkIn);
            checkInDate.setHours(0, 0, 0, 0);
            const daysUntil = Math.round((checkInDate - today) / (1000 * 60 * 60 * 24));
            
            let timeText = '';
            if (daysUntil === 0) timeText = 'Today';
            else if (daysUntil === 1) timeText = 'Tomorrow';
            else if (daysUntil > 1) timeText = `In ${daysUntil} days`;
            else timeText = 'Past due';
            
            return `
                <div class="activity-item info">
                    <div class="activity-info">
                        <strong>${booking.guestName}</strong>
                        <span>Room ${room ? room.number : 'Unknown'} • ${timeText}</span>
                    </div>
                    <div class="activity-status">
                        ${booking.guests} guest(s)
                    </div>
                </div>
            `;
        }).join('');
    }
    
    renderBookingReminders() {
        const container = document.getElementById('bookingReminders');
        const reminders = [];
        
        // Long stays (5+ nights)
        const longStays = this.bookings.filter(booking => {
            if (booking.checkedOut) return false;
            const checkIn = new Date(booking.checkIn);
            const checkOut = new Date(booking.checkOut);
            const nights = Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24));
            return nights >= 5;
        });
        
        // Large groups (4+ guests)
        const largeGroups = this.bookings.filter(booking => {
            return !booking.checkedOut && booking.guests >= 4;
        });
        
        // VIP bookings (high value)
        const vipBookings = this.bookings.filter(booking => {
            return !booking.checkedOut && booking.totalPrice >= 1000;
        });
        
        if (longStays.length > 0) {
            reminders.push({
                icon: '🏨',
                text: `${longStays.length} long stay(s) (5+ nights)`,
                type: 'info'
            });
        }
        
        if (largeGroups.length > 0) {
            reminders.push({
                icon: '👥',
                text: `${largeGroups.length} large group(s) (4+ guests)`,
                type: 'info'
            });
        }
        
        if (vipBookings.length > 0) {
            reminders.push({
                icon: '⭐',
                text: `${vipBookings.length} high-value booking(s) (1000+ RON)`,
                type: 'vip'
            });
        }
        
        const totalActiveBookings = this.bookings.filter(b => !b.checkedOut).length;
        if (totalActiveBookings > 0) {
            reminders.push({
                icon: '📊',
                text: `${totalActiveBookings} total active bookings`,
                type: 'info'
            });
        }
        
        if (reminders.length === 0) {
            container.innerHTML = '<p class="no-activity">No special reminders</p>';
            return;
        }
        
        container.innerHTML = reminders.map(reminder => `
            <div class="activity-item ${reminder.type}">
                <div class="activity-info">
                    <span>${reminder.icon} ${reminder.text}</span>
                </div>
            </div>
        `).join('');
    }
    
    renderDashboardAlerts(todayCheckIns, todayCheckOuts, currentBookings) {
        const container = document.getElementById('dashboardAlerts');
        const alerts = [];
        
        // Overdue check-outs
        const overdueCheckOuts = todayCheckOuts.filter(booking => !booking.checkedOut);
        if (overdueCheckOuts.length > 0) {
            alerts.push({
                type: 'warning',
                message: `${overdueCheckOuts.length} guest(s) haven't checked out yet`,
                icon: '⚠️'
            });
        }
        
        // Pending check-ins
        const pendingCheckIns = todayCheckIns.filter(booking => !booking.checkedIn);
        if (pendingCheckIns.length > 0) {
            alerts.push({
                type: 'info',
                message: `${pendingCheckIns.length} guest(s) expected to check in today`,
                icon: '📥'
            });
        }
        
        // High occupancy
        const occupancyRate = this.rooms.length > 0 ? Math.round((currentBookings.length / this.rooms.length) * 100) : 0;
        if (occupancyRate >= 90) {
            alerts.push({
                type: 'success',
                message: `High occupancy: ${occupancyRate}% - Great job!`,
                icon: '🎉'
            });
        }
        
        if (alerts.length === 0) {
            container.innerHTML = '';
            return;
        }
        
        container.innerHTML = `
            <h3>🔔 Alerts</h3>
            <div class="alerts-list">
                ${alerts.map(alert => `
                    <div class="alert alert-${alert.type}">
                        <span class="alert-icon">${alert.icon}</span>
                        <span class="alert-message">${alert.message}</span>
                    </div>
                `).join('')}
            </div>
        `;
    }

    updateAvailabilityEndDate() {
        const startValue = document.getElementById('availabilityStart').value;
        const endField = document.getElementById('availabilityEnd');
        
        if (startValue) {
            const startDate = new Date(startValue);
            startDate.setDate(startDate.getDate() + 1);
            const minEndDate = startDate.toISOString().split('T')[0];
            endField.min = minEndDate;
            
            if (endField.value && endField.value <= startValue) {
                endField.value = '';
            }
        }
    }

    checkAvailability() {
        const startDate = document.getElementById('availabilityStart').value;
        const endDate = document.getElementById('availabilityEnd').value;
        
        if (!startDate || !endDate) {
            alert('Please select both check-in and check-out dates');
            return;
        }
        
        console.log('Checking availability for:', startDate, 'to', endDate);
        console.log('Total rooms:', this.rooms.length);
        console.log('Active bookings:', this.bookings.filter(b => !b.checkedOut));
        
        const availableRooms = this.getAvailableRooms(startDate, endDate);
        console.log('Available rooms found:', availableRooms.length);
        
        this.displayAvailabilityResults(availableRooms, startDate, endDate);
    }

    getAvailableRooms(startDate, endDate, excludeBookingId = null) {
        return this.rooms.filter(room => {
            // Check if this room has any conflicting active bookings
            const hasConflict = this.bookings.some(booking => {
                // Skip checked-out bookings completely
                if (booking.checkedOut) return false;
                
                // Skip the booking being edited
                if (excludeBookingId && booking.id === excludeBookingId) return false;
                
                // Only check bookings for this specific room
                if (booking.roomId !== room.id) return false;
                
                const bookingStart = new Date(booking.checkIn);
                const bookingEnd = new Date(booking.checkOut);
                const rangeStart = new Date(startDate);
                const rangeEnd = new Date(endDate);
                
                // Check if date ranges overlap
                return rangeStart < bookingEnd && rangeEnd > bookingStart;
            });
            
            // Room is available if it has no conflicts
            return !hasConflict;
        });
    }

    displayAvailabilityResults(availableRooms, startDate, endDate) {
        const container = document.getElementById('availabilityResults');
        const nights = Math.ceil((new Date(endDate) - new Date(startDate)) / (1000 * 60 * 60 * 24));
        
        if (availableRooms.length === 0) {
            container.innerHTML = `
                <div class="availability-header">
                    <h4>No rooms available</h4>
                    <p>${new Date(startDate).toLocaleDateString()} - ${new Date(endDate).toLocaleDateString()} (${nights} nights)</p>
                </div>
            `;
            return;
        }
        
        container.innerHTML = `
            <div class="availability-header">
                <h4>${availableRooms.length} room(s) available</h4>
                <p>${new Date(startDate).toLocaleDateString()} - ${new Date(endDate).toLocaleDateString()} (${nights} nights)</p>
            </div>
            <div class="available-rooms">
                ${availableRooms.map(room => {
                    const totalPrice = nights * room.price;
                    return `
                        <div class="available-room" style="border-left: 4px solid ${room.color || '#667eea'}">
                            <div class="room-info">
                                <strong>Room ${room.number}</strong>
                                <span>${room.type} • ${room.capacity} guests</span>
                            </div>
                            <div class="room-pricing">
                                <div class="price-per-night">${room.price} RON/night</div>
                                <div class="total-price"><strong>${totalPrice} RON total</strong></div>
                            </div>
                            <button class="btn btn-success btn-sm" onclick="app.quickBook('${room.id}', '${startDate}', '${endDate}')">Book Now</button>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    showDayAvailability(dateStr) {
        const date = new Date(dateStr);
        const dateString = date.toISOString().split('T')[0];
        const nextDay = new Date(date);
        nextDay.setDate(date.getDate() + 1);
        const nextDayString = nextDay.toISOString().split('T')[0];
        
        const availableRooms = this.getAvailableRooms(dateString, nextDayString);
        
        const modal = document.getElementById('dayAvailabilityModal') || this.createDayAvailabilityModal();
        const title = document.getElementById('dayAvailabilityTitle');
        const content = document.getElementById('dayAvailabilityContent');
        
        title.textContent = `Available Rooms - ${date.toLocaleDateString()}`;
        
        if (availableRooms.length === 0) {
            content.innerHTML = '<p class="no-availability">No rooms available for this date</p>';
        } else {
            content.innerHTML = `
                <div class="day-available-rooms">
                    ${availableRooms.map(room => `
                        <div class="day-available-room" style="border-left: 4px solid ${room.color || '#667eea'}">
                            <div class="room-info">
                                <strong>Room ${room.number}</strong>
                                <span>${room.type} • ${room.capacity} guests • ${room.price} RON/night</span>
                            </div>
                            <button class="btn btn-success btn-sm" onclick="app.quickBookSingleDay('${room.id}', '${dateString}'); app.closeModal('dayAvailabilityModal')">Book Now</button>
                        </div>
                    `).join('')}
                </div>
                <p class="availability-note">💡 Click any calendar day for options</p>
            `;
        }
        
        modal.style.display = 'block';
    }

    createDayAvailabilityModal() {
        const modal = document.createElement('div');
        modal.id = 'dayAvailabilityModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <span class="close" onclick="closeModal('dayAvailabilityModal')">&times;</span>
                <h3 id="dayAvailabilityTitle">Available Rooms</h3>
                <div id="dayAvailabilityContent"></div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    quickBook(roomId, startDate, endDate) {
        // Close availability dropdown first
        this.toggleDropdown('availability');
        
        // Show booking modal
        this.showBookingModal();
        
        // Pre-fill the form after modal is shown
        setTimeout(() => {
            document.getElementById('bookingRoom').value = roomId;
            document.getElementById('checkIn').value = startDate;
            document.getElementById('checkOut').value = endDate;
            this.updateCheckOutMinDate();
            this.updateAvailableRooms();
            this.calculateTotalPrice();
        }, 100);
    }

    quickBookSingleDay(roomId, selectedDate) {
        // Show booking modal
        this.showBookingModal();
        
        // Pre-fill the form after modal is shown
        setTimeout(() => {
            document.getElementById('bookingRoom').value = roomId;
            document.getElementById('checkIn').value = selectedDate;
            
            // Set check-out to next day by default
            const nextDay = new Date(selectedDate);
            nextDay.setDate(nextDay.getDate() + 1);
            const nextDayString = nextDay.toISOString().split('T')[0];
            document.getElementById('checkOut').value = nextDayString;
            
            this.updateCheckOutMinDate();
            this.updateAvailableRooms();
            this.calculateTotalPrice();
        }, 100);
    }

    showRoomUnavailableModal(room, checkIn, checkOut) {
        const modal = document.getElementById('roomUnavailableModal') || this.createRoomUnavailableModal();
        
        const conflictingBooking = this.bookings.find(booking => 
            booking.roomId === room.id && 
            !booking.checkedOut &&
            new Date(checkIn) < new Date(booking.checkOut) &&
            new Date(checkOut) > new Date(booking.checkIn)
        );
        
        document.getElementById('unavailableRoomNumber').textContent = room.number;
        document.getElementById('unavailableRoomType').textContent = room.type;
        document.getElementById('unavailableDateRange').textContent = 
            `${new Date(checkIn).toLocaleDateString()} - ${new Date(checkOut).toLocaleDateString()}`;
        
        if (conflictingBooking) {
            document.getElementById('conflictDetails').innerHTML = `
                <div class="conflict-info">
                    <strong>Conflicting Booking:</strong><br>
                    Guest: ${conflictingBooking.guestName}<br>
                    Dates: ${new Date(conflictingBooking.checkIn).toLocaleDateString()} - ${new Date(conflictingBooking.checkOut).toLocaleDateString()}
                </div>
            `;
        } else {
            document.getElementById('conflictDetails').innerHTML = '';
        }
        
        modal.style.display = 'block';
    }

    createRoomUnavailableModal() {
        const modal = document.createElement('div');
        modal.id = 'roomUnavailableModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <span class="close" onclick="closeModal('roomUnavailableModal')">&times;</span>
                <h3>⚠️ Room Unavailable</h3>
                <div class="unavailable-details">
                    <div class="detail-row"><strong>Room:</strong> <span id="unavailableRoomNumber"></span> (<span id="unavailableRoomType"></span>)</div>
                    <div class="detail-row"><strong>Selected Dates:</strong> <span id="unavailableDateRange"></span></div>
                    <div id="conflictDetails"></div>
                </div>
                <div class="unavailable-message">
                    📝 Please select different dates or choose another available room.
                </div>
                <div class="form-actions">
                    <button type="button" class="btn btn-primary" onclick="closeModal('roomUnavailableModal')">OK</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    copyToClipboard(text) {
        navigator.clipboard.writeText(text).then(() => {
            // Show brief feedback
            const notification = document.createElement('div');
            notification.textContent = 'Phone number copied!';
            notification.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                background: #28a745;
                color: white;
                padding: 0.75rem 1rem;
                border-radius: 5px;
                z-index: 10000;
                font-size: 0.9rem;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            `;
            document.body.appendChild(notification);
            setTimeout(() => {
                document.body.removeChild(notification);
            }, 2000);
        }).catch(() => {
            // Fallback for older browsers
            alert(`Phone number: ${text}`);
        });
    }

    closeModal(modalId) {
        document.getElementById(modalId).style.display = 'none';
    }
}

// Global functions for onclick handlers
window.closeModal = function(modalId) {
    document.getElementById(modalId).style.display = 'none';
};

// Initialize app
const app = new HotelBookingApp();
window.app = app;