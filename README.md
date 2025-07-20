# API Intern Assignment

This project is a full-stack web application featuring a robust authentication system, real-time analytics, and efficient data management. It is built with a modern tech stack, including a Node.js backend and a Next.js frontend.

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

- **Time Series Collections**: Visitor Events and Dashboard Actions are stored in time series collections for efficient querying and analytics.
- **Data Archiving**: Analytics data older than 6 months is automatically archived to optimize storage and performance.
- **DTO Validation with Zod**: All incoming data for both HTTP and WebSocket endpoints is validated using Zod schemas, ensuring type safety and data integrity.

### Frontend

- **Authentication Flows**

  - User registration, login, login with OTP, logout and refresh token handling.
  - Automatic token refresh for seamless user experience.

- **Session Heartbeat**: The frontend sends periodic heartbeats to the backend to keep the session active and prevent auto-logout due to inactivity.
- **WebSocket Integration**: Authenticated WebSocket connections using WS tickets for secure real-time features.
- **Dashboard and Analytics**: Real-time and historical analytics dashboards powered by efficient backend queries.
- **Form Validation**: All forms use Zod-based validation for consistent and reliable user input handling.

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

### General

- All endpoints require authentication except `/api/auth/*` and `/api/health`
- Use JWT cookies for authentication
- Proper HTTP status codes and error messages

### HTTP Endpoints

#### Auth Endpoints

| Method | Path                       | Description                        |
| ------ | -------------------------- | ---------------------------------- |
| POST   | `/api/auth/register`       | Register a new user                |
| GET    | `/api/auth/me`             | Get current user info (auth check) |
| POST   | `/api/auth/login`          | Login with email/password          |
| POST   | `/api/auth/logout`         | Logout and close session           |
| POST   | `/api/auth/gen-otp`        | Generate OTP for login             |
| POST   | `/api/auth/login-otp`      | Login using OTP                    |
| POST   | `/api/auth/gen-reset-otp`  | Generate OTP for password reset    |
| POST   | `/api/auth/reset-password` | Reset password using OTP           |
| POST   | `/api/auth/refresh`        | Refresh JWT using refresh token    |
| POST   | `/api/auth/gen-ws-ticket`  | Generate WebSocket ticket          |
| POST   | `/api/heartbeat`           | Send session heartbeat             |

#### Visitor Analytics

| Method | Path                      | Description           |
| ------ | ------------------------- | --------------------- |
| POST   | `/api/events`             | Post a visitor event  |
| GET    | `/api/analytics/summary`  | Get analytics summary |
| GET    | `/api/analytics/sessions` | Get session analytics |

### WebSocket API

#### WebSocket Paths

| Path                  | Description                       |
| --------------------- | --------------------------------- |
| `/ws/analytics`       | Analytics real-time updates       |
| `/ws/dashboard-usage` | Dashboard usage real-time updates |

#### WebSocket Events

**Server → Client Events**

| Event               | Description                          |
| ------------------- | ------------------------------------ |
| `initial_data`      | Initial data sent on connection      |
| `visitor_update`    | Real-time visitor analytics update   |
| `user_connected`    | Notification when a user connects    |
| `user_disconnected` | Notification when a user disconnects |
| `session_activity`  | Session activity update              |
| `alert`             | General alerts                       |

**Client → Server Events**

| Event                     | Description                      |
| ------------------------- | -------------------------------- |
| `request_detailed_stats`  | Request detailed analytics stats |
| `track_dashboard_action`  | Track a dashboard action         |
| `request_dashboard_stats` | Request dashboard stats          |

## Folder Structure

- `backend/` — Express API, models, controllers, middleware, utils
- `frontend/` — Next.js app, pages, components, lib

## License

GNU GPLv3
