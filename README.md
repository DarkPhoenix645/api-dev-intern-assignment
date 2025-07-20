# API Intern Assignment

This project is a full-stack web application featuring a robust authentication system, real-time analytics, and efficient data management. It is built with a modern tech stack, including a Node.js backend and a Next.js frontend.

## Table of Contents

- Project Overview
- Features
  - Backend
  - Frontend
- Environment Variables
  - Backend `.env` Example
  - Frontend `.env` Example
- Getting Started
- Project Structure

## Project Overview

The application provides a secure authentication system using JWTs, real-time session analytics, and efficient data storage and archiving. It is designed for extensibility and security, with a focus on developer experience and maintainability.

## Features

### Backend

- **Complete JWT Auth Stack**

  - **Signed JWTs**: All protected routes require a valid, signed JWT for access.
  - **Refresh Tokens**: Users receive refresh tokens for seamless session renewal, improving user experience.
  - **Session Management**: Each user session is tracked for analytics, including login/logout times and activity.
  - **IP-based Country Detection**: On session creation, the backend detects the user's country based on their IP and stores this in the session info.
  - **Secure WebSocket Communication**: Authenticated users receive a WS ticket (derived from their JWT) to initiate secure WebSocket connections.

- **Auto Session Close**

  - Sessions are automatically closed when:
    - The user logs out.
    - The session exceeds the idle timeout (30 minutes).
      - The frontend sends a heartbeat to the backend every 10 minutes to keep the session alive.
      - If no heartbeat or visitor event is received within the cutoff time, a cron job (running every 5 minutes) marks the session as closed.
      - The effective session length is the idle cutoff time plus the cron job interval.

- **Time Series Collections**

  - Visitor events and dashboard actions are stored in time series collections for efficient querying and analytics.

- **Data Archiving**

  - Analytics data older than 6 months is automatically archived to optimize storage and performance.

- **DTO Validation with Zod**
  - All incoming data for both HTTP and WebSocket endpoints is validated using Zod schemas, ensuring type safety and data integrity.

### Frontend

- **Authentication Flows**

  - User registration, login, and logout with JWT and refresh token handling.
  - Automatic token refresh for seamless user experience.

- **Session Heartbeat**

  - The frontend sends periodic heartbeats to the backend to keep the session active and prevent auto-logout due to inactivity.

- **WebSocket Integration**

  - Authenticated WebSocket connections using WS tickets for secure real-time features.

- **Dashboard and Analytics**

  - Real-time and historical analytics dashboards powered by efficient backend queries.

- **Form Validation**
  - All forms use Zod-based validation for consistent and reliable user input handling.

## Environment Variables

### Backend `.env` Example

```
NODE_ENV=development
PORT=8000
GMAIL_USER="your_email@gmail.com"
GOOGLE_APP_PASSWORD="your_google_app_password"
JWT_SECRET=your_jwt_secret
SITE_URL=https://your-site-url.com

CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

MONGODB_USERNAME=your_mongodb_username
MONGODB_PASSWORD=your_mongodb_password
MONGODB_HOST=your_mongodb_connection_string
```

### Frontend `.env` Example

```
# API and WS root for backend
NEXT_PUBLIC_API_URL=<your_backend_url>
NEXT_PUBLIC_WS_URL=<your_ws_url>
```

## API Documentation (Backend)

### Notes API

- `POST   /api/notes` — Create note
- `GET    /api/notes` — List/search notes (`?q=searchTerm&tags=tag1,tag2`)
- `GET    /api/notes/:id` — Get note by ID
- `PUT    /api/notes/:id` — Update note
- `DELETE /api/notes/:id` — Delete note

### Bookmarks API

- `POST   /api/bookmarks` — Create bookmark
- `GET    /api/bookmarks` — List/search bookmarks (`?q=searchTerm&tags=tag1,tag2`)
- `GET    /api/bookmarks/:id` — Get bookmark by ID
- `PUT    /api/bookmarks/:id` — Update bookmark
- `DELETE /api/bookmarks/:id` — Delete bookmark

### Auth API

- `POST   /api/auth/register` — Register
- `POST   /api/auth/login` — Login (email/password)
- `POST   /api/auth/gen-otp` — Request OTP
- `POST   /api/auth/otp-login` — Login with OTP
- `POST   /api/auth/logout` — Logout
- `GET    /api/auth/me` — Get current user

### General

- All endpoints require authentication except `/api/auth/*` and `/api/health`
- Use JWT cookies for authentication
- Proper HTTP status codes and error messages

## Folder Structure

- `backend/` — Express API, models, controllers, middleware, utils
- `frontend/` — Next.js app, pages, components, lib

## License

GNU GPLv3
