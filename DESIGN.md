# Puri Donuts Operations Portal — Design Audit & System Specification

> **Source of Truth Reference:**  
> - **Stitch Project Name:** `Puri Donuts Operations Portal`  
> - **Stitch Project Resource ID:** `projects/8405675995632830288`  
> - **Design System Variant:** `FIDELITY` (Artisanal Warm SaaS Theme)  
> - **Primary Font:** Inter  
> - **Icon Set:** Google Material Symbols Outlined  

---

## 1. Screen Inventory

Stitch defines **10 desktop screen designs** and 1 design system asset for this project:

| # | Screen Title | Screen ID | Canvas Dimensions | Device Type | Purpose & Description |
|---|---|---|---|---|---|
| 1 | **Dashboard \| Puri Donuts** | `6f8384cb6d064d3b88132ab762b35c81` | 2560 × 2048 | Desktop | Main executive and operational overview with daily KPIs, revenue/expense cashflow chart, recent orders table, top products, and order status breakdown donut chart. |
| 2 | **Orders \| Puri Donuts** | `1a00199e77ee41dd960328cd98242459` | 3360 × 2048 | Desktop | Full order lifecycle management with filter tabs (All, Pending, In Production, Ready, Completed), search/filter controls, comprehensive order table, and right-hand slide-over order timeline panel (`#orderDetailPanel`). |
| 3 | **Products \| Puri Donuts** | `ccb9c794519b45b5ac98768900558b68` | 2560 × 2048 | Desktop | Product catalog management featuring grid/table view toggle, category segmentation (Signature Glazed, Classic, Box Sets), stock/daily limit tracking, and availability toggles. |
| 4 | **Customers \| Puri Donuts** | `3e4a6285bd894db38c309aa8e3ad4014` | 2560 × 2048 | Desktop | Customer CRM directory with loyalty tiers (Bronze, Silver, Gold badges), total spending metrics, contact details, and split-view customer profile (purchase history & favorite products). |
| 5 | **Cashflow \| Puri Donuts** | `40791f091a5c4e279606feef9d613333` | 2560 × 2108 | Desktop | Financial analytics dashboard with key metrics (Total Income, Total Expenses, Net Profit), Income vs Expense chart, Category expense breakdown donut, and recent transaction log. |
| 6 | **Reports \| Puri Donuts** | `5f8b5667674544f2a7c317ed144e50ab` | 2560 × 2048 | Desktop | Analytical business reporting module with report category switcher (Monthly Sales, Product Performance, Customer Loyalty), growth visualizer, top 5 products, and export triggers (PDF/CSV). |
| 7 | **Settings \| Puri Donuts** | `ebe1bbbdfc5848cca9e8f175f6a3eec0` | 2560 × 2200 | Desktop | Administrative portal configuration with vertical/horizontal tabs for Business Profile (name, address, logo, contact), Account management (password, notifications), and System Preferences (language, currency). |
| 8 | **Sign In \| Puri Donuts** | `29628df3df8946b7a1a4238d16bf5074` | 2560 × 2048 | Desktop | Authentication portal featuring a centered minimalist card, warm brown branding typography, email/password inputs, and primary action button. |
| 9 | **Puri Donuts \| Welcome** | `b03fc372c639489f8885b027abb296e3` | 2560 × 4774 | Desktop | Long-form stakeholder & executive landing page introducing the artisanal management portal, feature highlights, and dashboard preview. |
| 10 | **Puri Donuts Management System** | `e8289f067e2a4172b376f10dc32b84e5` | 1280 × 1024 | Desktop | Alternative compact hero overview / entry portal. |

---

## 2. Screen-by-Screen Detailed Breakdown

### 2.1 Dashboard (`Dashboard | Puri Donuts`)
- **Main Sections:**
  1. **Top Header / App Bar (`TopAppBar`):** Brand search input (`search`), notification bell with counter (`notifications`), help trigger (`help`), and user avatar/role profile.
  2. **Page Greeting Banner:** `Good morning, Puri.` heading with dynamic date badge (`Kamis, 17 September 2026`) and Quick Action buttons: `+ Add New Order` (Primary) and `Add Expense` (Secondary/Outline).
  3. **KPI Metrics Grid (3 Cards):**
     - Today's Revenue: `Rp 4.850.000` (+12.5% vs yesterday)
     - Today's Orders: `64 Orders` (12 pending pickup)
     - In Production: `18 Boxes` (Requires attention)
  4. **Middle Section (2 Columns / Split View):**
     - **Left / Main Column (65% width):** Cashflow Overview Chart (Revenue vs Expense visualizer with weekly toggle) + Recent Orders Table (Order ID, Customer, Items, Status, Total, Action).
     - **Right Column (35% width):** Top Products List (Signature Glazed, Dark Choco Ganache, Cinnamon Sugar) + Order Status Distribution Donut Chart.
- **Repeated UI Patterns:** Metric cards with subtle background (`surface-container-low`), status pills, elevated container borders (`border-outline-variant/30`).

### 2.2 Orders (`Orders | Puri Donuts`)
- **Main Sections:**
  1. **Header & Actions:** `Orders` title with primary `+ Add New Order` action and export/filter triggers.
  2. **Filter & Status Tabs:** Segmented tab pills: `All Orders`, `Pending`, `In Production`, `Ready`, `Completed`.
  3. **Search & Filter Bar:** Text search by customer/ID, date range picker (`calendar_today`), payment filter dropdown, and batch filter button (`filter_list`).
  4. **Orders Data Table:** 
     - Columns: `Order ID`, `Customer`, `Product / Items`, `Total Price`, `Pickup Time`, `Production Status`, `Payment Status`, `Actions`.
     - Visual badging: Production status (`Pending`, `In Production`, `Ready`, `Completed`) and Payment status (`Paid`, `Unpaid`, `Partial`).
  5. **Order Detail Slide-Over Drawer (`#orderDetailPanel`):**
     - Triggered by clicking any table row (`openSidebar(orderId)`).
     - Contains: Order ID header, status badge, customer contact card, ordered itemized list, payment summary, and visual multi-step Order Timeline (`Order Placed` $\rightarrow$ `Payment Confirmed` $\rightarrow$ `In Production` $\rightarrow$ `Ready for Pickup`).
  6. **Table Pagination:** Rows per page indicator, item count (`Showing 1-10 of 128 orders`), and Previous/Next buttons (`chevron_left`, `chevron_right`).

### 2.3 Products (`Products | Puri Donuts`)
- **Main Sections:**
  1. **Header:** `Product Catalog` title, search bar, category chips (`All`, `Signature`, `Classic`, `Box Sets`), view toggle (`Grid` / `List`), and `+ Add Product` button.
  2. **Product Grid / Cards:**
     - Product image container with badge (`In Stock` / `Low Stock`).
     - Product title (e.g. `Signature Glazed`, `Dark Chocolate Ganache`, `Box of 6 - Mixed`).
     - Category label, Price per unit (`Rp 15.000`), Daily quota / stock progress bar (`45 / 50 available`).
     - Availability switch toggle (`active` / `inactive`).
  3. **Category Quick Actions:** Create new category inline button (`+ Create New Category`).

### 2.4 Customers (`Customers | Puri Donuts`)
- **Main Sections:**
  1. **Header:** `Customers` directory heading with search input and `+ Add Customer` button.
  2. **Customer Table:**
     - Columns: `Customer` (Avatar + Name), `Contact` (Email / WhatsApp), `Total Spend (Rp)`, `Last Order Date`, `Loyalty Tier` (Bronze, Silver, Gold status badges), `Actions`.
  3. **Customer Profile Slide-Over / Split View:**
     - Selected customer header: Avatar, Name, Phone/WhatsApp direct link, loyalty tier.
     - Lifetime stats: Total Orders, Total Spend, Average Order Value.
     - Favorite Products list with purchase frequency.
     - Recent Purchase History table.

### 2.5 Cashflow (`Cashflow | Puri Donuts`)
- **Main Sections:**
  1. **Header:** `Financial Overview` with date range selector (`This Month`, `Custom Range`) and `+ Add Transaction` / `Record Expense` button.
  2. **Top Metric Summary Cards:**
     - `Total Income`: `Rp 48.250.000` (emerald positive trend)
     - `Total Expenses`: `Rp 26.100.000` (rose expense indicator)
     - `Net Profit`: `Rp 22.150.000` (45.9% margin)
  3. **Main Financial Visuals:**
     - Monthly Income vs Expenses area/bar chart.
     - Expense Categories donut chart (`Ingredients`, `Packaging`, `Marketing`, `Utilities`, `Payroll`).
  4. **Recent Transactions Table:** Date, description, category badge, payment method (`QRIS`, `Transfer`, `Cash`), and signed amount (`+Rp` green / `-Rp` red).

### 2.6 Reports (`Reports | Puri Donuts`)
- **Main Sections:**
  1. **Header:** `Business Reports` with `Export PDF` and `Export CSV` action buttons.
  2. **Report Segment Switcher:** Tabs for `Monthly Sales Report`, `Product Performance`, `Customer Loyalty`.
  3. **Analytical Visuals:**
     - Monthly Revenue Growth chart.
     - Top 5 Products by Sales Volume bar comparison.
     - Customer Revenue Contribution breakdown.
  4. **Financial Summary Table:** Month-by-month breakdown of Gross Sales, COGS (Cost of Goods Sold), Operating Expenses, and Net Margin.

### 2.7 Settings (`Settings | Puri Donuts`)
- **Main Sections:**
  1. **Header:** `System Settings`.
  2. **Navigation Tabs:** `Business Profile`, `Account`, `System Preferences`.
  3. **Tab Panels:**
     - **Business Profile:** Business Name (`Puri Donuts`), Logo uploader placeholder (`Upload New Logo`), Business Address, Contact Email, WhatsApp Hotline.
     - **Account Settings:** User Name, Email, Profile Picture, Change Password, Notification toggles.
     - **System Preferences:** Language selector (`Bahasa Indonesia` / `English`), Currency configuration (`IDR - Indonesian Rupiah`), Tax & Service charge settings.
  4. **Form Action Footer:** Sticky/bottom `Save Changes` primary button and `Cancel` button.

### 2.8 Sign In (`Sign In | Puri Donuts`)
- **Main Sections:**
  1. **Centered Container:** Soft warm background with centered elevated card (`surface-container-lowest`).
  2. **Branding:** `Puri Donuts` logo mark in primary roast brown typography.
  3. **Form Fields:** `Email` input with icon (`mail`), `Password` input with show/hide toggle and icon (`lock`).
  4. **Actions:** `Remember me` checkbox, `Forgot password?` text link, and full-width `Sign In` primary button.

### 2.9 Welcome / Landing (`Puri Donuts | Welcome`)
- **Main Sections:**
  1. **Hero Section:** `Artisanal Operations for Premium Donuts.` minimal title, value proposition, and `Enter System` call-to-action button.
  2. **Feature Showcase Grid:** 4 key pillars: `Order Tracking`, `Customer CRM`, `Financial Oversight`, `Precision Reporting`.
  3. **High-Fidelity Dashboard Mockup Preview:** Large framed representation of the operational interface.
  4. **Minimalist Footer:** Operational branding, copyright, documentation, and support links.

---

## 3. Design System & Design Tokens

The Stitch design system is grounded in a warm, artisanal bakery palette with Material Design 3 tokens.

### 3.1 Color Palette

```
+-------------------------------------------------------------------------------+
| COLOR TOKEN                      | HEX CODE  | ROLE / USAGE                   |
+-------------------------------------------------------------------------------+
| background                       | #faf9f7   | App canvas / body background   |
| surface                          | #faf9f7   | Default surface baseline       |
| surface-container-lowest         | #ffffff   | Pure white card/table background|
| surface-container-low            | #f4f3f1   | Secondary card / panel back    |
| surface-container                | #efeeec   | Elevated container background  |
| surface-container-high           | #e9e8e6   | Hover state / elevated pills   |
| surface-container-highest        | #e3e2e0   | Selected tabs / active states  |
| surface-variant                  | #e3e2e0   | Subtle backgrounds             |
| on-background / on-surface       | #1a1c1b   | Primary text & headings        |
| on-surface-variant               | #50453e   | Secondary / muted body text    |
| outline                          | #82746d   | Subtle borders & dividers      |
| outline-variant                  | #d4c3ba   | Table borders & card strokes   |
+-------------------------------------------------------------------------------+
| primary                          | #553722   | Deep Roast Brown (Brand CTA)   |
| primary-container                | #6f4e37   | Warm Roast Coffee Container    |
| on-primary                       | #ffffff   | Text/icon on primary buttons   |
| on-primary-container             | #eec1a4   | Highlighted brown text/pill    |
| primary-fixed                    | #ffdcc6   | Soft Peach/Apricot accent tint |
| secondary                        | #60603e   | Olive Matcha Green Accent      |
| secondary-container              | #e6e5b9   | Soft Matcha container tint     |
| on-secondary-container           | #666643   | Olive text on container        |
| tertiary                         | #24434b   | Deep Slate Teal Accent         |
| tertiary-container               | #3c5a63   | Slate Teal Container           |
| error                            | #ba1a1a   | Error / Rose Outflow Accent    |
| error-container                  | #ffdad6   | Light Rose Error Container     |
| on-error-container               | #93000a   | High-contrast dark red text    |
+-------------------------------------------------------------------------------+
```

### 3.2 Typography Tokens

- **Font Family:** `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Icon Font:** `Material Symbols Outlined` (variable font with weights 100..700, fill 0..1)

| Token | Font Size | Font Weight | Line Height | Letter Spacing |
|---|---|---|---|---|
| `display` | `36px` (`2.25rem`) | `700` (Bold) | `44px` | `-0.02em` |
| `h1` | `30px` (`1.875rem`) | `600` (SemiBold) | `38px` | `-0.02em` |
| `h1-mobile` | `24px` (`1.5rem`) | `600` (SemiBold) | `32px` | `normal` |
| `h2` | `24px` (`1.5rem`) | `600` (SemiBold) | `32px` | `-0.01em` |
| `h3` | `20px` (`1.25rem`) | `600` (SemiBold) | `28px` | `-0.01em` |
| `body-lg` | `16px` (`1rem`) | `400` / `500` | `24px` | `normal` |
| `body-md` | `14px` (`0.875rem`) | `400` / `500` | `20px` | `normal` |
| `label-md` | `13px` (`0.8125rem`) | `500` (Medium) | `18px` | `normal` |
| `label-sm` | `11px` (`0.6875rem`) | `600` (SemiBold) | `16px` | `0.02em` |

### 3.3 Spacing & Layout Tokens

- **Base Unit:** `8px` (`0.5rem`)
- **Spacing Scale:**
  - `xs`: `4px` (`0.25rem`)
  - `sm` / `base`: `8px` (`0.5rem`)
  - `md`: `16px` (`1rem`)
  - `lg` / `gutter`: `24px` (`1.5rem`)
  - `xl`: `32px` (`2rem`)
  - `2xl`: `48px` (`3rem`)
- **Container Max Width:** `1440px`
- **Sidebar Fixed Width:** `260px` - `280px` (`w-64` to `w-72`)
- **Top Bar Height:** `64px` (`h-16`)

### 3.4 Border Radius, Borders & Elevation

- **Radii:**
  - Standard Cards & Tables: `rounded-xl` (`12px` / `0.75rem`) or `rounded-lg` (`8px` / `0.5rem`)
  - Buttons & Inputs: `rounded-lg` (`8px`) or `rounded-md` (`6px`)
  - Status Pills & Avatars: `rounded-full` (`9999px`)
- **Borders:**
  - Subtle dividers: `1px solid rgba(212, 195, 186, 0.3)` (`border-outline-variant/30`)
  - Active Tab/Border: `2px solid #553722` (`border-primary`)
- **Shadows:**
  - Cards: `shadow-sm` (`0 1px 2px 0 rgb(0 0 0 / 0.05)`)
  - Slide-Over Drawer / Modals: `shadow-2xl` (`0 25px 50px -12px rgb(0 0 0 / 0.25)`)
  - Elevated Buttons: `shadow-sm hover:shadow-md`

---

## 4. Component System

The Stitch designs establish the following reusable component building blocks:

### 4.1 Navigation Components
1. **`SideNavBar` (Sidebar Navigation):**
   - **Header:** Brand Logo (`bakery_dining` mark) + `Puri Donuts` title + `Internal Management` caption.
   - **Primary Action:** `+ Add New Order` primary CTA button embedded directly in the sidebar.
   - **Navigation Menu List:**
     - `Dashboard` (`icon: dashboard`)
     - `Orders` (`icon: shopping_cart`)
     - `Customers` (`icon: group`)
     - `Products` (`icon: bakery_dining`)
     - `Cashflow` (`icon: payments`)
     - `Reports` (`icon: analytics`)
     - `Settings` (`icon: settings`)
   - **Footer:** Current User Card (`Manager` / `Owner` role, avatar, logout trigger).
   - **Active State:** Solid pill or warm background (`bg-surface-container-highest font-semibold text-on-surface border-l-4 border-primary`).

2. **`TopAppBar` (Top Header):**
   - Left: Mobile hamburger trigger (`menu`), optional breadcrumb or page title.
   - Center/Right: Universal search bar (`search`), notification bell with badge (`notifications`), help trigger (`help`), user profile icon.

### 4.2 Buttons & Action Controls
1. **Primary Button:** `bg-primary text-on-primary hover:bg-primary-container px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 shadow-sm`
2. **Secondary / Outline Button:** `bg-transparent border border-outline-variant text-on-surface hover:bg-surface-container-high px-4 py-2 rounded-lg font-medium text-sm`
3. **Icon Button:** `p-2 rounded-full hover:bg-surface-container-high text-on-surface-variant flex items-center justify-center`
4. **Export / Action Button:** `bg-surface-container-lowest border border-outline-variant text-on-surface px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5`

### 4.3 Form Inputs & Filters
1. **Text Input:** `bg-surface-container-lowest border border-outline-variant focus:border-primary focus:ring-1 focus:ring-primary rounded-lg px-3.5 py-2 text-sm text-on-surface placeholder:text-outline`
2. **Search Input with Icon:** Left-aligned `search` icon with inset padding.
3. **Filter Pills / Segmented Tabs:** `px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors`. Active: `bg-primary text-white`, Inactive: `bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high`.
4. **Switch / Toggle:** Pill container with circular toggle thumb for product availability (`active` green/brown vs `inactive` gray).

### 4.4 Data Display & Tables
1. **Data Table Container:** `w-full bg-surface-container-lowest border border-outline-variant/30 rounded-xl overflow-hidden shadow-sm`
2. **Table Header (`th`):** `bg-surface-container-low/50 text-left text-xs font-semibold text-on-surface-variant uppercase tracking-wider px-4 py-3 border-b border-outline-variant/30`
3. **Table Row (`tr`):** `hover:bg-surface-container-low/60 transition-colors cursor-pointer border-b border-outline-variant/20 last:border-0`
4. **Table Cell (`td`):** `px-4 py-3.5 text-sm text-on-surface align-middle`

### 4.5 Status Badges & Indicators
- **Production Status:**
  - `Pending`: Amber badge (`bg-amber-100 text-amber-900 border border-amber-200`)
  - `In Production`: Blue/Teal badge (`bg-tertiary-fixed text-on-tertiary-fixed border border-tertiary/20`)
  - `Ready`: Olive/Matcha badge (`bg-secondary-container text-on-secondary-fixed border border-secondary/20`)
  - `Completed`: Warm Brown badge (`bg-primary-fixed text-on-primary-fixed border border-primary/20`)
- **Payment Status:**
  - `Paid`: Emerald badge (`bg-emerald-100 text-emerald-800 border border-emerald-200`)
  - `Unpaid`: Crimson badge (`bg-error-container text-on-error-container border border-error/20`)
- **Customer Loyalty Badges:**
  - `Gold Tier`: Gold/Amber filled badge with `workspace_premium` icon
  - `Silver Tier`: Slate/Silver filled badge
  - `Bronze Tier`: Warm Bronze filled badge

### 4.6 Overlays, Drawers & Modals
1. **Order Detail Slide-Over Drawer (`#orderDetailPanel`):**
   - Fixed right-aligned drawer (`fixed inset-y-0 right-0 w-[420px] bg-surface-container-lowest border-l border-outline-variant/40 shadow-2xl z-50 overflow-y-auto`).
   - Contains header with close button (`close`), status pill, customer information, line item table, timeline stepper, and bottom action buttons (`Update Status`, `Print Receipt`).

### 4.7 Charts & Visualizations
1. **Area / Line Chart (Cashflow & Revenue Growth):** Multi-series comparison (Revenue vs Expense) with gradient fills and tooltips.
2. **Donut / Breakdown Chart:** Segmented category breakdown (Order Statuses, Expense Categories).
3. **Progress Bar / Quota Indicator:** Horizontal rounded bar showing daily limits (e.g. `45/50 sold`).

### 4.8 Elements Not Explicitly Specified by Stitch
The following states were not explicitly drawn as full screens in Stitch and represent implementation decisions:
- **Empty States:** *(Not specified by Stitch. Implementation decision: standard warm placeholder card with icon and CTA).*
- **Skeleton / Loading States:** *(Not specified by Stitch. Implementation decision: shimmer effect matching `surface-container-low` background).*
- **Toast Notifications:** *(Not specified by Stitch. Implementation decision: floating pill in top-right or bottom-right with matching token colors).*

---

## 5. Responsive Design Rules

| Viewport Breakpoint | Stitch Specification State | Implementation Behavior |
|---|---|---|
| **Desktop ($\ge 1280\text{px}$)** | **Explicitly Designed in Stitch** (Canonical canvas: 2560px & 1280px) | Full 2-column layout, persistent 260px `SideNavBar`, expanded data tables, multi-column dashboard widgets, inline slide-over drawer. |
| **Tablet ($768\text{px} - 1279\text{px}$)** | *Not explicitly defined in Stitch (Implementation decision)* | Collapsible icon-only or drawer sidebar, stacked 1-column dashboard widgets, horizontally scrollable data tables. |
| **Mobile ($< 768\text{px}$)** | *Not explicitly defined in Stitch (Implementation decision)* | Full off-canvas mobile drawer with hamburger trigger (`menu`), card-based order list or stacked tables, bottom sheet for order timeline drawer. |

---

## 6. Interaction & State Patterns

1. **Navigation:**
   - Clicking any sidebar item navigates to the respective module (`/dashboard`, `/orders`, `/products`, `/customers`, `/cashflow`, `/reports`, `/settings`).
   - Active route highlighted with `bg-surface-container-highest` and primary border accent.
2. **Orders Slide-Over Interaction:**
   - Clicking any order row invokes `openSidebar(orderId)`, smoothly sliding the `#orderDetailPanel` from the right edge.
   - Clicking outside or on the close icon dismisses the panel.
3. **Filtering & Tabs:**
   - Tab switching instantly filters table records without reloading the page.
   - Search input filters rows by customer name, order ID, or product keyword in real-time.
4. **Product Availability Toggle:**
   - Clicking the switch toggle updates product stock status immediately with visual state feedback.
5. **Settings Tabs:**
   - Switching between `Business Profile`, `Account`, and `System Preferences` preserves unsaved form state.

---

## 7. Visual Priority & Aesthetic Guidelines

To maintain the exact high-end Stitch aesthetic:
1. **Artisanal SaaS Warmth:** Maintain the gentle off-white canvas (`#faf9f7`) paired with rich roasted coffee browns (`#553722`, `#6f4e37`) and subtle organic accents (matcha `#60603e` and slate teal `#24434b`). Avoid harsh cold grays or generic saturated blues.
2. **Subtle Contrast & Soft Borders:** All card containers must use soft container backgrounds (`#ffffff` or `#f4f3f1`) with delicate border strokes (`rgba(212, 195, 186, 0.3)`).
3. **Generous Whitespace:** Maintain consistent 16px/24px padding inside cards and 24px/32px section gaps to preserve the premium executive feel.
4. **Typography Hierarchy:** Clean Inter font rendering with tight tracking on headings (`-0.02em`) and medium/semibold badges.
5. **No Visual Inventions:** All icons must match Google Material Symbols Outlined as established in Stitch.

---

## 8. Performance Implications

1. **Charts:** Use a lightweight charting library (e.g. Chart.js, Recharts, or lightweight SVG) to prevent re-render jank on the dashboard and cashflow screens.
2. **Large Tables:** Implement client-side pagination (10-25 items per page) or virtualization for orders and customer tables to keep DOM node counts minimal.
3. **Icons & Fonts:** Preload `Inter` and `Material Symbols Outlined` via optimized `<link>` tags with `display=swap`.
4. **Image Optimization:** Product images and donut placeholders should use responsive dimensions with lazy loading.

---

## 9. Stitch Source of Truth Implementation Rules

1. **Strict Fidelity:** The Stitch project `projects/8405675995632830288` is the sole visual source of truth.
2. **No Unapproved Redesigns:** Colors, typography, spacing scales, and layout structures must adhere strictly to the tokens documented above.
3. **Explicit Fallbacks:** Any UI state or responsive behavior not explicitly defined in Stitch must be implemented following the established design system tokens without introducing arbitrary new color schemes or typography.
