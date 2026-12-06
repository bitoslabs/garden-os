# GardenOS — Interactive Farm & Tree Simulator Specification (`docs/simulator-spec.md`)

> **Goal:** Deliver a dual-mode, cross-platform simulator powered by the same deterministic agronomic equations in `rust-core/crates/garden-sim` across **Web (`apps/web/src/routes/simulator`)**, **Desktop (`apps/desktop-ui`)**, and **Mobile (`apps/ios`, `apps/android`)**.

---

## 1. Two Complementary Simulator Modes

### Mode A — Education & Agronomy Lab (Manual & Auto Time-Lapse)
Designed for **home gardeners, students, agronomists, and new farmers** who want to experiment safely before planting:

- **Time Control**:
  - **Manual Stepping**: `+1 Day`, `+7 Days`, or drag the **Day Scrubber** to inspect any day in the cycle.
  - **Auto Time-Lapse**: Play / Pause at `1x`, `4x`, or `10x` speed watching the crop or orchard tree grow from **Seed → Germinating → Seedling → Vegetative → Flowering → Fruiting → Ready**.
- **Interactive Interventions (Hands-On Learning)**:
  - **💧 Watering (`รดน้ำ`)**: Adds +15 mm root-zone moisture on the current day.
  - **🧪 Fertilizing (`ใส่ปุ๋ย N-P-K / ปุ๋ยอินทรีย์`)**: Boosts soil fertility index (`+0.15`), accelerates biomass accumulation, and pins a fertilizer marker on the growth timeline.
  - **☀️ Weather Shock Sandbox**: Toggle drought or heatwave stress to learn how water deficit and high heat (> `maxTempC`) reduce Grade A yield.
- **Annual Crops + Perennial Trees**:
  - Seasonal crops (*Roma Tomato*, *Bird's Eye Chili*, *Jasmine Rice*, *Butterhead Lettuce*).
  - Perennial orchard trees (*Coconut Palm*, *Durian*, *Mango*) with multi-month / multi-year canopy & fruiting progression.

### Mode B — Live Digital Twin (Synced with Real `Plantings` & `Orchards`)
Designed for **active farmers (Smallholder → Commercial → Enterprise)** to forecast and optimize real fields:

- **Live State Hydration**:
  - Select any real **Planting** (`garden.state.plantings`) or **Orchard** (`garden.state.orchards` + `orchardTrees`) from your farm.
  - Uses actual `plantedAt`, current `GrowthStage`, `Plot.area`, `Plot.sunExposure`, and logged care activities (`garden.state.activities` — watering/fertilizing).
- **Real Past + Simulated Future**:
  - Splits the timeline at **Today**: actual logged history on the left, projected growth, moisture, and harvest window on the right.
- **What-If Action Preview**:
  - Test *"What happens if I apply fertilizer today (`ใส่ปุ๋ยวันนี้`) and increase irrigation to 4 mm/day?"*
  - Displays projected yield gain (`+kg`), revenue impact, and **Monte Carlo P10 / P50 / P90** profit confidence bands.
  - **1-Click Action**: Convert the simulated care plan into a real farm **Task** (`garden.addTask(...)`) so nothing is forgotten in the field.

---

## 2. Recommended UX / UI Patterns (Fertilizing & Day-by-Day Growth)

1. **Living Visual Plant / Tree Canvas (SVG Stage Renderer)**:
   - Displays a dynamic visual of the crop or orchard tree that scales smoothly with `progressPct` (0–100%), changes leaf vibrancy based on `stressIndex` (healthy lime → stressed amber), shows soil moisture depth underneath, and displays fruit/flower icons at `flowering` / `fruiting` / `ready` stages.
2. **Pinned Care Timeline (`การใส่ปุ๋ย & การเติบโตตามวันเวลา`)**:
   - Interactive scrubber bar with visual badges pinned to exact days (`💧 Water`, `🧪 NPK Fertilizer`, `🌸 Flowering`, `🧺 Harvest Ready`).
   - Hovering or scrubbing to any day updates the live HUD: **Day**, **Stage**, **Cumulative GDD**, **Soil Moisture (mm)**, **Fertility (%)**, **Stress (%)**, and **Projected Yield (kg)**.
3. **Dual-Curve Chart**:
   - Overlays **Growth Progress (%)** in GardenOS Lime (`#84cc16`) and **Soil Moisture (mm)** in Sky (`#38bdf8`) so learners immediately see why moisture dips cause growth plateaus.
4. **Progressive Scale Tier Switcher**:
   - Unified `Personal → Smallholder → Commercial → Enterprise` selector showing unlocked capabilities (2D Bed Planner, Orchard QR Tracking, Livestock, Multi-Worker RBAC, GIS Maps, IoT Telemetry, Monte Carlo Simulator, GAP Compliance) matching `garden-contract::ScaleTier`.
