# Hotel Booking Management App

A modern desktop application for managing hotel room bookings, built with Electron.

## 🏨 Features

- **Room Management**: Add, edit, and delete hotel rooms with pricing and details
- **Smart Calendar**: Visual calendar showing bookings and availability
- **Booking System**: Create and manage guest bookings with conflict detection
- **Availability Checker**: Check room availability for any date range
- **Check-in/Check-out**: Professional check-in and check-out process
- **History Tracking**: Complete booking history with undo functionality
- **Dark/Light Theme**: Toggle between themes
- **Data Persistence**: All data saved locally in JSON format
- **Contact Integration**: Click-to-email and click-to-copy phone numbers

## 📦 Installation

### Option 1: Download Installer (Recommended)
1. Go to [Releases](../../releases)
2. Download the latest `.exe` installer for Windows
3. Run the installer and follow the setup wizard

### Option 2: Build from Source
1. Install [Node.js](https://nodejs.org/) (version 16 or higher)
2. Clone this repository:
   ```bash
   git clone https://github.com/yourusername/hotel-booking-app.git
   cd hotel-booking-app
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Run the app:
   ```bash
   npm start
   ```

## 🔨 Building

### Create Installer
```bash
# Windows
npm run build-win

# macOS
npm run build-mac

# Linux
npm run build-linux
```

Or use the provided batch file:
```bash
build-installer.bat
```

## 🚀 Usage

### Getting Started
1. **Add Rooms**: Start by adding your hotel rooms with details and pricing
2. **Create Bookings**: Add guest bookings with dates and contact information
3. **Check Availability**: Use the availability checker to find free rooms
4. **Manage Check-ins**: Process guest arrivals and departures
5. **View History**: Track completed bookings and generate reports

### Key Features
- **Dashboard**: Overview of occupancy, reservations, and upcoming arrivals
- **Calendar View**: Visual representation of all bookings
- **Smart Booking**: Prevents conflicts and validates dates
- **Guest Management**: Store contact information and booking history

## 📁 Project Structure

```
BookingApp/
├── main.js              # Electron main process
├── index.html           # Main application window
├── styles/
│   └── main.css         # Application styles
├── js/
│   └── app.js           # Application logic
├── data/
│   └── bookings.json    # Data storage (auto-created)
├── assets/              # Icons and images
└── dist/                # Built installers (created during build)
```

## 💾 Data Storage

- All booking and room data is stored in `data/bookings.json`
- Data is automatically saved when changes are made
- The app creates the data directory and file automatically on first run

## 🎨 Customization

You can customize:
- Room types in the dropdown (edit `index.html`)
- Pricing calculations (edit `js/app.js`)
- UI colors and styling (edit `styles/main.css`)
- Add new features as needed

## 🔧 Development

### Prerequisites
- Node.js 16+
- Git

### Setup
```bash
git clone https://github.com/yourusername/hotel-booking-app.git
cd hotel-booking-app
npm install
```

### Development Mode
```bash
npm run dev
```

### Building
```bash
npm run build
```

## 📝 License

MIT License - feel free to modify and distribute.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📞 Support

For support or questions, please open an issue on GitHub.

---

**Perfect for small hotels, cabins, B&Bs, and lodges!** 🏕️