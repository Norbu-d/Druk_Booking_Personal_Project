# DRUK BOOKING — Project Progress & Handoff Document

---

## How To Use This Document

This document contains everything discussed, planned and decided about the Druk Booking project. If you are continuing this project in a new AI chat session, paste this entire document and say "I am continuing the Druk Booking project. Here is my progress document. Please read it fully before we continue." The AI will have full context of everything.

---

## 1. Project Overview and Goal

Druk Booking is a mobile application being built for the people of Bhutan. It is a unified booking platform where any Bhutanese person can open one single app and book movie tickets, football grounds, futsal courts, basketball courts, archery ranges, event and concert tickets, and hotel rooms all in one place. Restaurant booking has been explicitly dropped from scope — restaurant booking is not widely used in Bhutan and is not worth building.

The app is being built by a solo Bhutanese software engineering college student currently in 3rd year semester 1. The goal is to complete the project before graduation which is approximately 18 months away. The app will be the first unified booking platform in Bhutan and is intended to become a real running business that generates income for the developer after graduation.

The current state of the project is planning and architecture phase. No code has been written yet. All decisions about technology, system design, database structure, API design, user flows and business model have been made and are documented in this file.

---

## 2. The Problem Being Solved

Currently in Bhutan there is no digital booking system for any entertainment or sports venues. People have to call venue owners directly or show up in person to make bookings. There is no way to book movie tickets online, no way to book a futsal court digitally, no centralized way to buy tickets for a touring artist or festival, and no centralized platform for any type of booking. Druk Booking solves this completely.

---

## 3. Booking Modules

The app supports the following booking types. Restaurant booking has been removed from scope entirely.

### Launch Verticals — Build First
- Cinema movie booking with seat selection
- Futsal court booking with time slots

Futsal and movie booking launch together as the first two verticals, replacing the earlier cinema-only, hotels-first plan. These two were chosen because they reuse the same core booking engine (seat/slot locking) while covering both an entertainment use case and a sports use case at launch.

### Build Second
- Football ground booking with time slots
- Basketball court booking with time slots

### Build Third
- Archery range booking (uniquely Bhutanese, stands out globally)
- Event and concert ticket booking (see Section 3A below — new addition)

### Build Fourth
- Hotel room booking

### Explicitly Out of Scope
- Restaurant table booking — dropped. Not widely used in Bhutan; not worth the build effort.
- Druk Air airline booking (requires complex airline partnership, skip for now)

---

## 3A. Events and Concert Ticket Booking (New Module)

This is a new addition to the plan: ticket booking for touring artists, concerts and festivals (e.g. a major artist performing in Bhutan, or a local music festival).

### Core Behavior
An event is visible in the app for a limited window before the event date, not from the moment it's created. The visibility window length is configurable per event (e.g. "last 3 days"), not hardcoded, because different events need different notice periods.

### Event Lifecycle (Three States)
1. **SCHEDULED** — the event exists in the database (venue/admin has created it) but is not yet visible in the app and no notification has been sent.
2. **ACTIVE** — once the current time enters the event's configured notify window (event date minus `notifyDaysBefore`), the event flips to active: it appears in the app's Events feed and a push notification is sent to users.
3. **ENDED** — once the event date has passed, it flips to ended and disappears from the active feed automatically. The record is kept (soft, not deleted) for ticket history and support purposes. A new event can be added independently at any time.

This lifecycle transition runs as a scheduled background job (Bull queue, checked every 15 minutes), not something the admin has to manually toggle.

### Data Model
The Event needs: business/venue owner, title, description, venue location, event date, `notifyDaysBefore` (configurable per event), ticket type (general admission or seated), total tickets, tickets sold, price per ticket, and status (scheduled / active / ended / cancelled).

### Ticket Types
- **General admission** — most concerts/festivals. Uses a simple counter-based hold (Redis `INCR`), not seat-map locking.
- **Seated** — for a large stadium-style show. Reuses the existing cinema seat-map + Socket.io real-time locking system directly rather than building a separate system.

### Reused Infrastructure
The events module does not need new booking infrastructure — it reuses the existing booking engine, Redis-based holds, QR ticket generation, payment flow and webhook idempotency already designed for the cinema module. Only the visibility/lifecycle logic and the notification trigger are new.

---

## 4. Complete Technology Stack

### Language
TypeScript is used everywhere across the entire project — mobile app, backend and admin panel. This ensures consistency and catches errors before they happen.

### Project Structure
The entire project uses Turborepo as a monorepo meaning the backend, mobile app and admin panel all live in one single GitHub repository. This allows TypeScript types to be shared across all three projects so a Booking type defined once is used everywhere with no duplication.

### Mobile App
- Framework: Expo with TypeScript using Dev Build (NOT Expo Go)
- Styling: NativeWind which is TailwindCSS for Expo
- Navigation: Expo Router
- State Management: Zustand
- API Calls and Data Fetching: TanStack Query (replaces raw Axios, handles caching and auto refresh)
- Token Storage: Expo SecureStore (never AsyncStorage)
- Push Notifications: Expo Push Notifications
- QR Code: Expo Camera and react-native-qrcode-svg
- Real Time Updates: WebSockets via Socket.io for cinema/seated-event seat maps, TanStack Query polling for sports slots and general-admission events

### Why Expo Dev Build Not Expo Go
Expo Go is a generic test app with limitations. Expo Dev Build creates a real standalone app on the developer's phone. Push notifications, all native libraries and QR code scanning work correctly in Dev Build. The 30 to 40 minute build time only happens once when setting up or when adding new native libraries. Daily coding uses Fast Refresh which updates the app on the phone in 1 to 2 seconds automatically. EAS Build can run the build in the cloud so the laptop stays free during the build process.

### Backend
- Framework: NestJS with TypeScript
- ORM: Prisma
- Validation: Zod (replaces class-validator, works better with TypeScript)
- Authentication: JWT tokens with bcrypt password hashing (salt rounds 12)
- Real Time Seat Locking: Redis
- Background Jobs: Bull queue for emails, notifications, QR generation, and event lifecycle transitions
- Email: Resend (replaces Nodemailer, simpler and has free tier)
- QR Code Generation: qrcode npm package
- WebSockets: Socket.io integrated with NestJS
- API Documentation: Swagger auto generated by NestJS decorators

### Database
- Primary Database: PostgreSQL
- Cache and Seat Locking: Redis

### Admin Panel
- Framework: Vite with React and TypeScript
- Styling: TailwindCSS
- State Management: Zustand
- Data Fetching: TanStack Query
- Charts and Revenue Graphs: Recharts
- Hosting: Vercel (free)

### Payment Strategy
Payment is handled in three phases. During development a simple mock payment button is built that simulates a successful payment so the entire booking flow can be tested without any real payment system. During demo phase Stripe is integrated in test mode which looks and feels completely real with no real money involved and is perfect for showing mBoB during the partnership presentation. After mBoB grants API access Stripe is replaced with the official mBoB payment integration. If mBoB takes too long or declines Stripe can remain as the payment method as it works internationally including in Bhutan.

### Hosting and Deployment
- During Development: Railway (free tier) for backend and database
- Admin Panel: Vercel (free)
- Production when real users arrive: Amazon Web Services (AWS)
  - EC2 for NestJS backend with multiple instances
  - RDS for PostgreSQL database with read replicas
  - ElastiCache for Redis
  - S3 for images and file storage
  - Load balancer for multiple server instances
  - CloudFront CDN for fast image loading across Bhutan
  - CloudWatch for monitoring and alerting

### Target Scale
The developer expects up to 10,000 active users per day if the app succeeds. The AWS setup must be able to handle this load using multiple server instances running simultaneously behind a load balancer.

---

## 5. Three User Roles

### Role 1 — USER (uses the mobile app)
Regular Bhutanese people who download the app, browse venues, make bookings, pay through mBoB and receive QR code tickets.

### Role 2 — VENUE_ADMIN (uses the web admin panel)
Owners or managers of cinemas, sports courts, event organizers and other venues who register their business, manage their schedules and pricing, view their bookings and see their revenue dashboard. They only see their own venue data. Pays a Nu 200/month subscription fee for access to the admin dashboard (see Section 16 — Revenue Model).

### Role 3 — SUPER_ADMIN (the developer himself)
Full control over the entire platform including approving new venues, viewing all bookings across all venues, managing total platform revenue, handling disputes, banning users or venues and featuring venues on the homepage.

---

## 6. Authentication System

Authentication lives entirely in the NestJS backend. Both the mobile app and the admin website connect to the same authentication API.

JWT access tokens expire after 15 minutes. Refresh tokens last 7 days. Passwords are hashed using bcrypt with salt rounds of 12. Tokens are stored securely on the user's device using Expo SecureStore on mobile and httpOnly cookies on the web admin panel.

The JWT token contains the user ID, their role (user, venue_admin or super_admin) and their venue ID if they are a venue admin. The role inside the token controls what each person can access.

### Auth API Endpoints
- POST /auth/register — user registration
- POST /auth/login — login for all roles
- POST /auth/logout — invalidate token
- POST /auth/refresh — refresh JWT token
- POST /auth/verify-email — email verification
- POST /auth/forgot-password — send password reset email
- POST /auth/reset-password — reset password with token

---

## 7. Complete Database Schema

All tables are designed in PostgreSQL. The schema is designed so that one unified structure handles all booking types — cinema seats, sports time slots, event tickets and future airline seats.

### Users Table
Stores all users regardless of role. Fields include id as UUID primary key, full name, email as unique, phone as unique, password hash, role as enum of user or venue_admin or super_admin, is_verified as boolean, avatar URL, created at timestamp and updated at timestamp.

### Venues Table
Stores all venues of all types. Fields include id as UUID primary key, admin_user_id linking to the users table, venue_type as enum of cinema or football or futsal or basketball or archery or event or hotel (restaurant removed), name, description, location, city, phone, email, cover image URL, status as enum of pending or approved or suspended, commission rate defaulting to 8 percent, subscription status for the Nu 200/month admin dashboard fee, created at and updated at timestamps.

### Venue Settings Table
A flexible key value store for venue specific settings. Fields include id, venue_id linking to venues, setting_key as a string like has_vip_seats or slot_duration and setting_value as a string like true or 60.

### Schedules Table
Handles all types of timed bookings — movie showtimes, sports time slots, events. Fields include id, venue_id, title which is the movie name or event name or court name, description, poster URL, start time, end time, total capacity, available count, base price, status as enum of upcoming or active or completed or cancelled, created at and updated at.

### Events Table (New)
Stores concert/festival ticket events specifically, separate from the general Schedules table because events need the notify-window lifecycle. Fields include id, business_id linking to venues, title, description, venue location text, event_date, notify_days_before as integer (configurable per event), ticket_type as enum of general_admission or seated, total_tickets, tickets_sold, price_per_ticket, status as enum of scheduled or active or ended or cancelled, created at.

### Seats Table
Individual seats or time slots within a schedule. Fields include id, schedule_id, identifier which is a seat number like A1 or B2 for cinema or a time range like 6:00-7:00 for sports, seat type as enum of standard or vip or premium, price, status as enum of available or locked or booked, locked_by as nullable UUID linking to the user currently locking it, locked_until as nullable timestamp for the 10 minute lock expiry, and created at.

### Bookings Table
Every confirmed or pending booking. Fields include id, user_id, venue_id, schedule_id, total amount, platform fee which is 8 percent, venue amount which is 92 percent, payment status as enum of pending or paid or failed or refunded, booking status as enum of confirmed or cancelled or completed or no_show, QR code string, QR code URL, cancelled at nullable timestamp, created at and updated at.

### Booking Seats Table
Links bookings to individual seats because one booking can include multiple seats. Fields include id, booking_id, seat_id and price.

### Payments Table
Records every payment transaction. Fields include id, booking_id, user_id, amount, payment method as enum of mbob or bnb or pay2go or cash, transaction reference from the bank, status as enum of pending or success or failed or refunded, paid at nullable timestamp and created at.

### Subscriptions Table (New)
Tracks the Nu 200/month venue admin dashboard subscription. Fields include id, venue_id, status as enum of active or past_due or cancelled, current_period_start, current_period_end, and created at.

### Notifications Table
Stores all notifications for users. Fields include id, user_id, title, body text, type as enum of booking_confirmed or reminder or cancellation or promotion or new_venue or event_tickets_open, is_read boolean, data as JSONB for extra information like booking ID, and created at.

### Reviews Table
User reviews for venues. Fields include id, user_id, venue_id, booking_id linking the review to a verified booking, rating as integer 1 to 5, comment text and created at.

---

## 8. Complete API Endpoints

### Auth Endpoints
- POST /auth/register
- POST /auth/login
- POST /auth/logout
- POST /auth/refresh
- POST /auth/verify-email
- POST /auth/forgot-password
- POST /auth/reset-password

### User Endpoints
- GET /users/me
- PATCH /users/me
- DELETE /users/me
- GET /users/me/bookings
- GET /users/me/notifications
- PATCH /users/me/notifications/read

### Venue Endpoints
- POST /venues
- GET /venues
- GET /venues/:id
- GET /venues/:id/schedules
- PATCH /venues/:id
- GET /venues/type/:type

### Schedule Endpoints
- POST /schedules
- GET /schedules/:id
- GET /schedules/:id/seats
- PATCH /schedules/:id
- DELETE /schedules/:id

### Event Endpoints (New)
- POST /events — venue admin creates an event
- GET /events — public feed, returns only ACTIVE events, cursor paginated
- GET /events/:id
- PATCH /events/:id
- DELETE /events/:id (soft cancel)

### Booking Endpoints
- POST /bookings
- POST /bookings/:id/confirm
- POST /bookings/:id/cancel
- GET /bookings/:id
- GET /bookings/:id/qr

### Payment Endpoints
- POST /payments/initiate
- POST /payments/verify
- POST /payments/webhook
- GET /payments/:id

### Super Admin Endpoints
- GET /admin/venues/pending
- PATCH /admin/venues/:id/approve
- PATCH /admin/venues/:id/suspend
- GET /admin/bookings
- GET /admin/revenue
- GET /admin/users
- PATCH /admin/users/:id/ban
- POST /admin/featured

### Venue Admin Endpoints
- GET /venue-admin/dashboard
- GET /venue-admin/bookings
- GET /venue-admin/revenue
- POST /venue-admin/schedules
- PATCH /venue-admin/seats/bulk

---

## 9. Seat Locking and Race Condition Handling

This is one of the most critical systems in the app. It handles the scenario where multiple users try to book the same seat or time slot at the same time.

### Three Layer Protection System

**Layer 1 — Redis Locking**
The moment a user taps a seat or time slot the backend immediately asks Redis if that slot is already locked. Redis processes this in microseconds. If not locked it locks it for that user for 10 minutes. If already locked the second user immediately receives a message saying the slot was just taken. Redis handles millions of operations per second so even simultaneous taps are processed one at a time.

**Layer 2 — Database Unique Constraint**
Even if somehow two bookings slip past Redis the database has a hard constraint that physically prevents two confirmed bookings from existing for the same seat in the same schedule. The database accepts the first and rejects the second. The second user gets a friendly error message.

**Layer 3 — Real Time Screen Updates**
The app keeps all users screens up to date automatically so users see unavailable slots before they even try to tap them.

### Slot Color States on Screen
- Green means available and tappable
- Yellow means someone is currently in the payment process for this slot
- Grey means already booked and cannot be tapped
- Red means unavailable due to maintenance or admin block

### Real Time Update Strategy
Cinema and seated-event maps use WebSockets because many people rush to book the same showtime simultaneously and updates need to happen in under one second. Sports time slots and general-admission events use polling every 10 seconds because fewer people compete for the same slot and 10 second delay is acceptable. When a user leaves the booking screen the WebSocket connection or polling timer stops automatically to save battery and mobile data.

### What Happens to the Losing User
The losing user immediately sees a friendly message saying the slot was just taken by someone else. They are taken back to the slot selection screen where the taken slot already shows as unavailable. Their payment is never charged.

### What Happens During Payment System Downtime
If mBoB API goes down while a user is trying to pay the app detects this and shows a friendly message. The seat lock is automatically extended by 5 more minutes. The system retries the payment connection every 30 seconds. When mBoB comes back online the user can complete their payment without reselecting seats.

### What Happens If User Loses Internet During Booking
The seat lock timer continues counting in the background on the server. When the user's internet returns the app checks if the lock is still valid. If still valid the user continues to payment. If the lock expired the app shows a message saying the seat selection expired and the user must start again.

---

## 10. Venue Registration and Approval Flow

Venue owners register themselves on the platform. The developer does not manually add venues. The flow works as follows:

The venue owner fills out a registration form with their business name, venue type, location, contact details, photos, business license document and personal ID. After submission the system saves their application with a status of pending. The developer receives a notification and email immediately. The developer reviews the documents in the super admin panel. If approved the venue owner receives an email with their admin dashboard login credentials and is prompted to set up their Nu 200/month subscription. If rejected they receive an email explaining the reason.

Once approved the venue owner logs into their dashboard and sets up everything themselves including photos, description, location, operating hours, time slots or seat layouts, pricing and refund policy.

When the venue marks itself as live it automatically appears in the mobile app for all users. No action is needed from the developer. The mobile app always fetches venues dynamically from the backend so new venues appear immediately without any app update required.

When a new venue goes live the system automatically sends a push notification to all users in that city and features the venue on the homepage with a new badge for seven days.

---

## 11. Reviews and Ratings System

Only users who have completed a booking can leave a review for that venue. This prevents fake reviews. Users can only review a venue once per booking. The review window is open for 7 days after the booking date and closes automatically after that.

A review contains a star rating from 1 to 5 and an optional written comment. Reviews show the user's name and visit date. Venue admins can see all their reviews and respond to them but cannot delete or edit them. The super admin can delete abusive or fake reviews. Venues with higher ratings are featured more prominently on the homepage.

---

## 12. Notification System

The app aims to have the best notification system of any Bhutanese app. Notification types include booking confirmed which sends immediately after payment, booking reminder which sends one hour before the show or game, booking cancelled which sends when a booking is cancelled, new venue which sends when a new venue joins in the user's city, event tickets open which sends when an event enters its notify window (see Section 3A), special deals which sends promotional notifications from venues and system notifications for app updates.

Users can control which notification types they receive through their profile settings. Notifications are rich meaning they include images like movie posters or event flyers. Notifications deep link directly to the relevant screen in the app so tapping a booking reminder opens that specific booking. Expo Push Notifications handles all of this and is free and built into Expo.

---

## 13. Security Plan

Passwords are never stored in plain text and are always hashed using bcrypt. JWT access tokens expire after 15 minutes. Refresh tokens expire after 7 days. Tokens are stored in encrypted storage on device. API rate limiting prevents 100 requests per minute per user. All input is validated before processing using Zod. Prisma ORM prevents SQL injection. All communication is HTTPS only. Helmet.js adds security headers to all API responses. Payment webhook signatures from mBoB are verified to prevent fake payment confirmations. Card and banking details are never stored directly.

---

## 14. Payment System Plan

The primary payment method is mBoB which is the Bank of Bhutan mobile banking system. Before launching the developer plans to visit the mBoB office in person with a working demo and professional presentation to request official API access. BNB Pay and Pay2Go will be explored as backup payment options.

The commission is 8 percent per booking. Every booking automatically calculates the platform fee and the venue payout amount. Venues are paid out weekly or monthly via bank transfer. In addition, venue admins pay a flat Nu 200/month subscription fee for access to the admin dashboard (see Section 16 — Revenue Model), billed separately from per-booking commission.

If a payment is made but the server crashes before the booking is confirmed the system handles this using the payment transaction reference from the bank. When the server recovers it checks all payment references and automatically confirms any paid bookings that were not confirmed due to the crash.

---

## 15. Crash Recovery and Fault Tolerance

### Database Crashes
PostgreSQL is backed up every 6 hours. AWS RDS provides point in time recovery meaning the database can be restored to any specific moment. Read replicas run simultaneously so if the main database dies the replica takes over automatically.

### Server Crashes
AWS automatically restarts crashed servers. Multiple server instances run simultaneously behind a load balancer. If one server crashes the others handle all traffic with only a tiny delay for users.

### Redis Crashes
Redis has its own backup system called AOF that saves every operation. If Redis crashes seats that were locked simply unlock automatically. No permanent booking data is lost because all confirmed bookings are in PostgreSQL.

### General Recovery
All code is always on GitHub so code is never lost. All uploaded images are continuously synced to AWS S3. Environment variables and configuration are stored securely separately from the code.

---

## 16. Revenue Model

The platform earns revenue two ways:

1. **Commission** — 8 percent commission on every booking. For example on a 200 Ngultrum movie ticket the platform keeps 16 Ngultrum and the venue receives 184 Ngultrum.
2. **Subscription** — venue admins pay a flat Nu 200/month fee for access to the admin dashboard (schedule management, revenue reporting, bookings view). This replaces the earlier commission-only model.

At the expected scale of 10,000 active users per day with approximately 500 bookings per day at an average booking value of 150 Ngultrum the platform earns approximately 6,000 Ngultrum per day from commission alone, around 180,000 Ngultrum per month, plus recurring subscription revenue that scales directly with the number of onboarded venues.

Additional revenue streams include featured placement fees where venues pay to be highlighted on the homepage and potentially in-app advertising from local Bhutanese businesses in the future.

---

## 17. Refund Policy System

Each venue sets their own refund policy. For example a cinema might offer full refund if cancelled more than 24 hours before showtime, 50 percent refund if cancelled more than 2 hours before and no refund after showtime. The app clearly shows the refund policy to the user before they confirm booking. The user must agree to the policy before proceeding. The platform provides venue contact information for disputes and only the super admin intervenes in serious unresolved complaints.

---

## 18. Folder Structure Plan

### Backend NestJS
The src folder contains auth module, users module, venues module, schedules module, seats module, events module, bookings module, payments module, notifications module, admin module, common folder containing guards and decorators and filters and interceptors, config folder and prisma folder.

### Mobile App Expo
The app folder uses Expo Router file based routing with an auth group containing login and register screens, a tabs group containing home, bookings, profile and notifications tabs, individual folders for movies, football, futsal, basketball, archery, events and booking flows. A components folder contains ui components, booking components, seat map components and venue components.

### Admin Panel Vite
The src folder contains pages for auth, dashboard, venues, schedules, events, bookings and revenue, plus components, hooks and services folders.

---

## 19. Build Order and Timeline

### Phase 1 — Foundation (Month 1 to 3)
Learn and master TypeScript deeply. Build small NestJS practice projects. Learn PostgreSQL with Prisma. Build small Expo practice apps. Set up GitHub repository and project folder structure. Set up Railway and Vercel accounts.

### Phase 2 — Core Backend (Month 3 to 6)
Build authentication system with all three roles. Build venue registration and approval flow. Implement full database schema using Prisma. Set up Redis for seat locking. Build QR code generation system. Build basic notification infrastructure.

### Phase 3 — Cinema and Futsal Launch Modules (Month 6 to 10)
Build cinema admin dashboard using Vite. Build movie management system. Build showtime scheduling. Build seat map screen in Expo with real time WebSocket updates. Build futsal court time-slot booking in parallel, reusing the same booking engine. Build complete booking and payment flow. Build QR ticket screen. Target getting one cinema partner and one futsal court partner in Thimphu or Phuentsholing.

### Phase 4 — Sports Expansion Module (Month 10 to 13)
Build football ground booking. Build basketball court booking. Implement time slot based booking which reuses most of the cinema/futsal booking engine. Target getting 2 to 3 additional sports venues onboarded.

### Phase 5 — Archery and Events Modules (Month 13 to 14)
Build archery range booking. Build the events module (Section 3A) — event lifecycle job, notify-window logic, general admission and seated ticket flows, reusing the existing booking engine.

### Phase 6 — Polish and Security (Month 14 to 16)
Complete push notification system with all types. Build reviews and ratings system. Performance optimization for 10,000 daily users. Full security audit. Automated testing pass (see Section 27 — Testing Strategy). Beta testing with real users. Bug fixes from beta feedback.

### Phase 7 — Launch (Month 16 to 18)
Submit to Google Play Store. Submit to Apple App Store. Migrate hosting from Railway to AWS. Begin marketing in Bhutan through social media and word of mouth. Onboard more venues. Monitor platform and scale as needed.

---

## 20. Key Business Milestones

By month 6 the developer will have a working demo ready and will visit the mBoB office to begin payment API negotiations. By month 8 the first cinema and futsal partners should be signed. By month 10 a beta version launches with real users. By month 13 sports venues are live. By month 14 archery and events modules are live. By month 16 the full public version launches on app stores. By month 18 which is graduation the developer has a live running business.

**Before further build investment**, the developer should validate demand directly with at least one real venue owner (e.g. a cinema or futsal court) to confirm willingness to list on the platform and pay the Nu 200/month subscription fee — this is a bigger open risk than any remaining technical decision.

---

## 21. Legal and Business

Before public launch the app requires a privacy policy and terms of service document which Google Play Store and Apple App Store both require for submission. Formal business registration in Bhutan and tax planning will be handled after the demo is complete. Formal venue contracts will be introduced as the platform grows.

Specific items still needed:
- Decide business structure in Bhutan (sole proprietorship vs. registered company) — affects legal ability to collect commission and subscription payments
- Draft refund/cancellation policy language that satisfies both app store requirements and local consumer expectations
- Plan for tax treatment of commission and subscription revenue once real transactions begin

---

## 22. What Makes Druk Booking Unique

It is the first unified booking platform in Bhutan. No other app combines movie booking, sports court booking, archery booking and event ticket booking in one place. It is built by a Bhutanese person for Bhutanese people. It aims to have the strongest security and best notification system of any app built in Bhutan. The platform scales automatically because venues manage themselves. New venue types can be added quickly because the core booking engine already handles all types — the events module is the clearest proof of this, reusing the existing booking engine with only a lifecycle/notification layer added on top.

---

## 23. Production System Design Checklist

This checklist must be worked through during development. Every item must be completed before public launch. This is not a daily checklist — it is a pre-launch gate to be used at three specific moments: after Phase 2 backend is complete but before the first cinema/futsal partner is onboarded, before beta launch when real users start booking, and before migrating from Railway to AWS production.

### Security
Items already planned include JWT authentication on all protected routes, bcrypt password hashing with salt rounds of 12, Prisma ORM preventing SQL injection, rate limiting, HTTPS only, secrets in environment variables never in code, Expo SecureStore for tokens and backend validates everything regardless of frontend. Items still to implement include CORS policy configured specifically to whitelist only the Expo app origin and the admin panel domain and never open to all origins with a wildcard, security headers using Helmet.js, npm audit in CI pipeline, never logging tokens or passwords, authorization checks on every single endpoint so users can only access their own data, and API versioning using the api v1 prefix.

### Venue and Multi-Tenancy Isolation
This is a Druk Booking specific security requirement that must be explicitly checked. The app has three roles and venue admins are the highest risk for data leakage. Every single venue admin API endpoint must be verified to confirm that a venue admin cannot access another venue's bookings, revenue, schedules or user data. The backend must extract the venue ID from the authenticated JWT token and never trust a venue ID sent from the frontend. A venue admin must only ever see data where the venue ID matches their own token. This must be tested specifically by trying to access another venue's data with a valid venue admin token and confirming the API returns 403 forbidden.

### Payment Idempotency and Webhook Security
The mBoB payment webhook is a real risk because banks sometimes send the same webhook multiple times if they do not receive an acknowledgment quickly enough. Every incoming webhook must check the transaction reference against the payments table before processing. If the transaction reference already exists the webhook must be silently acknowledged and ignored without creating a duplicate booking or charging the user again. This is called webhook idempotency and it must be implemented before accepting any real payments. The webhook endpoint must also verify the signature from mBoB to reject fake payment confirmations from attackers.

### Seat Locking Under Load
This is a Druk Booking specific concurrency requirement. The seat locking system must be tested under simultaneous requests meaning multiple users hitting the same seat booking endpoint at the exact same millisecond. The test must confirm that only one booking is created, no double bookings occur, the losing users receive a proper error response and the seat status in the database is consistent after all requests complete. This test must be run before any real cinema, sports venue, or seated event goes live.

### QR Code Security
QR codes are the tickets in this system and must be treated with the same seriousness as physical tickets. Each QR code must be single use only meaning once it is scanned at the venue entrance it is immediately marked as used in the database and cannot be scanned again. The QR code must contain a cryptographically signed token not just a plain booking ID so it cannot be forged by someone who guesses or increments booking IDs. The venue scan endpoint must verify the signature before accepting the QR code as valid.

### Availability
Items already planned include multiple AWS EC2 instances, load balancer on AWS, database replication on AWS RDS and auto restart on crash via AWS. Items still to implement include health check endpoint at GET api health that returns 200 which the AWS load balancer needs to verify servers are alive, circuit breaker pattern for mBoB payment API so if mBoB goes down the app shows a friendly error instead of crashing, graceful shutdown so in-flight bookings finish processing before a server restarts, and multi-AZ deployment on AWS so if one data center fails another takes over automatically.

### Scalability
Items already planned include Redis caching, stateless servers using JWT, AWS auto scaling, CDN via CloudFront and Bull message queue. Items still to implement include database connection pooling via Prisma, cursor-based pagination on every single list endpoint so the app never returns thousands of records at once and never degrades under OFFSET at scale, and read replicas for heavy database read queries.

### Performance
All items still to implement include database indexes on all foreign key columns like venue_id, user_id and schedule_id, avoiding N plus 1 queries using Prisma eager loading, gzip compression on all API responses, slow query logging enabled, all API responses targeting under 200 milliseconds for 95 percent of requests, and all operations taking over 500 milliseconds moved to background jobs including QR generation, email sending and push notifications.

### Reliability and Error Handling
Items already planned include database transactions for seat locking and booking confirmation, retry logic for payment failures and Redis handling seat lock expiry automatically. Items still to implement include global error handler in NestJS so unhandled errors return proper 500 responses and never crash the server, timeouts on all mBoB API calls so if mBoB takes more than 10 seconds the request times out gracefully, idempotency keys on payment endpoints so tapping pay twice only charges once, dead letter queue for failed notifications with 3 retry attempts before logging failure, all async operations wrapped in try catch, and input validation returning 400 status not 500.

### Observability
Currently nothing is planned in this area and it is the biggest gap in the entire system. All items to implement include structured JSON logging instead of console.log, correct log levels of ERROR WARN INFO and DEBUG used appropriately, request ID attached to every API request so a single user's full journey can be traced through all logs, Sentry error tracking on free tier which reports exactly when and where errors happen with full stack traces, AWS CloudWatch for metrics and dashboards, alerting configured so the developer receives a notification if error rate spikes or response times degrade, and a real time system health dashboard visible to the super admin.

### Data Safety
Items already planned include automated backups every 6 hours and backup restoration plan. Items still to implement include all database schema changes versioned using Prisma Migrate so every change is tracked and reversible, soft deletes on all important records so cancelled bookings, ended events and deleted users are marked as deleted and never physically removed from the database, sensitive data encrypted at rest on AWS RDS, and a data retention policy defining how long old booking records are kept for legal and financial purposes.

### Deployment and Operations
Currently nothing in this area is set up and it must all be built before going to production. Items to implement include GitHub Actions CI pipeline that automatically runs tests when code is pushed and blocks merging if tests fail, CD pipeline that automatically deploys to staging when tests pass, zero downtime deployments on AWS using rolling updates so the app never goes offline during updates, three separate environments of local development and Railway staging and AWS production, Docker containers so the app runs identically in every environment, all configuration in environment variables with absolutely no hardcoded URLs or secrets, and all dependency versions pinned in package.json with no floating latest versions.

### API Design
Items already planned include RESTful resource naming with nouns, correct HTTP methods and API versioning. Items still to implement include a consistent error response format across every single endpoint where every error always returns an object containing status code, human readable message and a machine readable error code like SEAT_LOCKED or VENUE_NOT_FOUND, Swagger documentation auto generated by NestJS decorators so the API is always documented and up to date, and idempotency keys specifically on the payment initiation and booking confirmation endpoints.

---

## 24. Current Status

### Completed
- Full project concept and validation
- Complete business model and revenue strategy, including commission plus Nu 200/month venue subscription
- Complete technology stack decisions including Turborepo monorepo, Expo Dev Build, TanStack Query, Zod, Resend and Stripe test mode for payment demo
- Complete database schema design, including new Events and Subscriptions tables
- Complete API endpoint planning, including new Event endpoints
- Complete user role system design
- Complete seat locking and race condition solution design with three layer protection
- Complete WebSocket strategy for real time cinema and seated-event maps
- Complete venue registration and approval flow design
- Complete notification system design, including event-tickets-open notification type
- Complete security plan including venue multi-tenancy isolation, QR code security and webhook idempotency
- Complete crash recovery and fault tolerance plan
- Complete reviews and ratings system design
- Complete build order and 18 month timeline, revised for futsal+movie launch order and new archery/events phase
- Complete folder structure plan, updated for events module
- Complete production system design checklist with Druk Booking specific items
- Payment strategy decided with three phases of mock payment, Stripe test mode and mBoB integration
- Expo Dev Build strategy decided with EAS Build for cloud builds
- Events and concert ticket booking module fully designed (Section 3A) — lifecycle, data model, ticket types, reused infrastructure
- Restaurant booking explicitly dropped from scope

### Not Started Yet
- GitHub repository setup
- Project folder structure creation
- Any actual code
- Backend NestJS project initialization
- Mobile app Expo project initialization
- Admin panel Vite project initialization
- Database schema in actual Prisma code
- Any API endpoints in actual code
- Payment integration with mBoB
- Partnership with any venue
- Automated testing suite (see Section 27)
- Business registration and formal legal setup (see Section 21)
- Localization plan (see Section 28)

---

## 25. Immediate Next Steps

The very next things to do in order are:

First, set up a GitHub repository for the project and create three folders — one for the backend, one for the mobile app and one for the admin panel.

Second, initialize the NestJS project in the backend folder with TypeScript configuration.

Third, initialize the Expo project in the mobile app folder with TypeScript configuration.

Fourth, initialize the Vite React project in the admin panel folder with TypeScript and TailwindCSS.

Fifth, write the complete Prisma schema file based on the database design in this document, including the new Events and Subscriptions tables.

Sixth, set up Railway for free backend hosting during development.

Seventh, go have a casual conversation with one real venue owner (cinema or futsal court) in Thimphu or Phuentsholing to validate willingness to list on the platform and pay the monthly subscription fee — before sinking further months into the mobile app build.

---

## 26. How To Continue In a New Claude Chat

Copy this entire document. Open a new Claude chat. Paste the document and say exactly this:

"I am building an app called Druk Booking. This is my complete project planning document. Please read it fully. I am a software engineering student in Bhutan in 3rd year semester 1 building this as a solo project before graduation. The project is currently in planning phase and no code has been written yet. I want to continue planning and eventually start building. Please confirm you have read and understood the document before we continue."

The AI will read everything and be fully up to speed on all decisions made so far.

---

## 27. Testing Strategy (New — Identified Gap)

This was missing from the original plan despite the CI/CD pipeline assuming tests exist. Minimum required before real money is involved:

- **Unit tests** for booking and seat-lock logic, especially the three-layer race condition protection (Section 9) and the event lifecycle transition job (Section 3A).
- **Integration tests** for the payment webhook idempotency logic (Section 23 — a duplicate webhook must never create a duplicate booking or double-charge).
- **A basic end-to-end smoke test** covering the full path: create user → browse → book → pay → receive QR ticket. This should run automatically before every deploy, not be a manual pre-launch check.
- **Load test** for seat locking specifically simulating many simultaneous requests for the same seat/slot, confirming exactly one booking succeeds and losing users get a clean error.

---

## 28. Localization (New — Identified Gap)

Dzongkha is Bhutan's official language. Not currently planned at all. Worth deciding early since retrofitting i18n after the UI is built is far more painful than building it in from the start. Minimum viable approach: key screens (onboarding, booking flow, payment) and push notifications support both English and Dzongkha; full app translation can follow later.

---

## 29. Network Resilience (New — Identified Gap)

Connectivity in Bhutan is patchy outside Thimphu and Phuentsholing. Not explicitly planned despite the stack (TanStack Query, offline-capable patterns) being able to handle it. Needed:
- Clear behavior when a booking or payment request times out mid-flight on bad signal — idempotency keys (already planned for payments, Section 23) extend to cover this case, not just double-tap prevention.
- Local caching of recently viewed venues/schedules so the app remains partially usable offline.
- Clear, non-alarming UI messaging when a request is retrying due to poor connectivity, rather than a generic error.

---

## 30. Customer Support and Dispute Handling (New — Identified Gap)

Not currently planned. Needed before real payments go live:
- A basic support-ticket mechanism (even a simple table + admin view) for cases like "payment succeeded but no ticket was issued."
- A clear escalation path from venue-level disputes (Section 17 — refund policy) to super-admin intervention for unresolved cases.
- A documented internal process for the developer to follow when a payment/booking mismatch is reported, tied to the payment transaction reference reconciliation already planned in Section 14.

---

*Document last updated after discussing the events/concert ticket booking module, dropping restaurant booking from scope, confirming the futsal+movie launch order, the commission-plus-subscription revenue model, and identifying testing, localization, network resilience, customer support and legal/business gaps not covered in the original plan. Developer is currently preparing for college exams and will begin coding during the upcoming vacation. No code has been written yet.*