# ApexLab — F1 Pit-Wall Telemetry & Strategy Simulator

**ApexLab** is an interactive, browser-based Formula 1 race engineering simulator built with **React, TypeScript, Vite, and Three.js**. Adjust aerodynamic and mechanical car setups, inspect a 3D F1 car in the garage, drive live laps on a 3D circuit, visualize airflow in a virtual wind tunnel, and plan pit stop strategies under changing weather conditions.

> **Note:** All telemetry, lap times, and physics outputs are generated from a simplified educational simulation model and do not represent real Formula 1 telemetry.

---

## Features

- **4 Interactive Views**:
  - **Garage**: Rotate and zoom around the 3D F1 car (`Formula_1_mesh.fbx` by *Dil Afroze Ahmad*), click individual components (Front Wing, Rear Wing, Floor, Sidepods, Suspension, Brakes, Tires) for plain-English engineering explanations.
  - **Circuit**: Watch the car drive a closed-loop 3D circuit in real time—braking into corners and accelerating on straights—with `Chase`, `TV Pod`, and `Helicopter` cameras, `Pause`/`Restart`, and `1x` / `2x` / `4x` simulation speed.
  - **Wind Tunnel**: Visualize 3D aerodynamic streamlines, smoke particles, and live Downforce / Drag force vectors with `3/4`, `Side`, `Front`, and `Top` camera angles and a variable wind speed slider.
  - **Strategy**: Compare 3 pit stop strategies (`Soft`, `Medium`, `Hard`, `Intermediate`, `Wet`), toggle mid-race rain, adjust race distance, run the 1-stop/2-stop optimizer, and inspect lap-by-lap pace charts.
- **Persistent Car Setup (`CAR_SETUP`)**: Tune Front Wing, Rear Wing, Suspension Stiffness, Brake Balance, Tire Pressure, Track Wetness, and Tire Compound with instant predicted lap time and baseline delta.
- **Live Telemetry (`LIVE_TELEMETRY`)**: Real-time Speed, Gear/RPM, Throttle, Brake, Lateral G, Tire Temperature, Tire Wear, Fuel Load, Sector/Lap Times, and 10Hz-updated telemetry graphs.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS
- **3D & CFD Visualization**: Three.js (`FBXLoader`, custom particle & streamline shaders)
- **Icons**: Lucide React

---

## Getting Started

```bash
# Install dependencies
npm install

# Start local development server
npm run dev

# Build for production
npm run build
```

---

## 3D Model Credit

- **Formula 1 3D Mesh (`Formula_1_mesh.fbx`)**: Created by **Dil Afroze Ahmad**.

---

## License

MIT
