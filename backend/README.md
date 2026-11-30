# Lumiere Backend - REST API

**Student name:** YOUR NAME HERE
**Module:** WAMD - TD/TP 3 (ENSTA)

## Description

This is the backend for the Lumiere sleepwear store (TD/TP 2). It is a REST API that stores products and users in MongoDB. Users can register and log in. The routes that create, update, and delete products are protected with a JWT (or a Google OAuth2 token). The API also has rate limiting and CORS for the React app.

## Technologies Used

- Node.js
- Express.js
- MongoDB and Mongoose
- bcryptjs (password hashing)
- jsonwebtoken (JWT)
- express-rate-limit (rate limiting)
- cors and dotenv
- Postman or Thunder Client (testing)

## Project Structure

```
app.js              Express app (routes, CORS, rate limit, errors)
server.js           Starts the server and connects to MongoDB
seed.js             Resets the sample products (optional)
config/             Environment check and database connection
data/products.js    Sample products
models/             Product and User models
routes/             auth and products routes
middleware/         JWT/OAuth2 check and rate limiters
```

## Database Models

**Product**

| Field | Type |
|---|---|
| name | String |
| description | String |
| price | Number |
| category | String |
| imageUrl | String |
| stock | Number |

**User**

| Field | Type |
|---|---|
| name | String |
| email | String (unique) |
| passwordHash | String |

## API Endpoints

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| POST | /api/auth/register | Register a new user | Public |
| POST | /api/auth/login | Log in and get a JWT | Public (5 requests per 15 min) |
| GET | /api/products | Get all products | Public |
| GET | /api/products/:id | Get one product | Public |
| POST | /api/products | Create a product | Token required |
| PUT | /api/products/:id | Update a product | Token required |
| DELETE | /api/products/:id | Delete a product | Token required |

All /api routes are limited to 100 requests per 15 minutes. When a limit is passed, the API returns 429.

Status codes used: 200, 201, 400, 401, 404, 409, 429, 500, 503.
Errors always have this format: `{ "message": "..." }`

## JWT Authentication

1. The user sends email and password to `/api/auth/login`.
2. The server checks the password with bcrypt.
3. If it is correct, the server creates a JWT (valid for 1 hour) signed with `JWT_SECRET` and sends it back.
4. For a protected route, the client sends this header:
   `Authorization: Bearer <TOKEN>`
5. A middleware checks the token. If it is valid, the request continues. If not, the server returns 401.

The same middleware also accepts a Google OAuth2 access token. If the token is not one of our JWTs, the server asks Google (userinfo endpoint) if the token is valid.

## Install and Run

1. Install Node.js (version 18 or newer).
2. Open a terminal in the project folder (the folder that contains `package.json`).
3. Install the packages:

```
npm install
```

4. Create the `.env` file:

```
npm run setup
```

5. Open `.env` and set `MONGODB_URI` (see the next section).
6. Start the server:

```
npm run dev
```

You should see `Server running on http://localhost:3000` and `MongoDB connected`.
If MongoDB cannot be reached, the server stays up, prints the reason, retries every 10 seconds, and the API answers 503 until the database is connected.
The first time, the server adds 10 sample products by itself if the database is empty.
To reset the products later, run `npm run seed`.

## MongoDB and Environment Variables

1. Create a free account and a free M0 cluster on MongoDB Atlas.
2. Database Access: create a user (username and password, letters and numbers only).
3. Network Access: add your IP address (or 0.0.0.0/0 for testing).
4. Click Connect on your cluster, choose Drivers, and copy the connection string.
5. In `.env`, paste it as `MONGODB_URI`. Change two things:
   - Replace the password placeholder with your real password (without < and >).
   - Add `/lumiere` before the `?` so the database is named lumiere.

The `.env` file has these values:

```
PORT=3000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=replace_with_a_local_secret
CLIENT_ORIGIN=http://localhost:5173
```

The `.env` file is in `.gitignore` and must never be pushed to GitHub. Use `.env.example` as the template.

## Common Problems

| Message | What to do |
|---|---|
| MONGODB_URI is not a real connection string | You did not replace the placeholder in `.env` |
| MONGODB_URI still contains example text | Use your own cluster, user, and password |
| The cluster address was not found | The cluster name in `.env` is wrong. Copy it again from Atlas |
| Wrong username or password | Check Atlas > Database Access |
| Cannot reach the database / Atlas refused the connection | Add your IP (or 0.0.0.0/0) in Atlas > Network Access, wait until it is Active, and check the cluster is not paused |
| 503 Database not connected yet | The server is running but MongoDB is not connected. Read the reason in the terminal |
| Frontend: Cannot reach the server | The backend is not running. Run `npm run dev` in the backend folder |

## Screenshots

### Authentication
![Register](screenshots/01-register.png)
![Register duplicate email](screenshots/02-register-duplicate.png)
![Login](screenshots/03-login.png)
![Login invalid](screenshots/04-login-invalid.png)

### Products
![Get all products](screenshots/05-get-products.png)
![Get one product](screenshots/06-get-product.png)
![Create product](screenshots/07-create-product.png)
![Update product](screenshots/08-update-product.png)
![Delete product](screenshots/09-delete-product.png)

### Security and errors
![No token](screenshots/10-no-token.png)
![Invalid token](screenshots/11-invalid-token.png)
![Invalid id](screenshots/12-invalid-id.png)
![Invalid product data](screenshots/13-invalid-data.png)

### OAuth2
![OAuth2 token](screenshots/14-oauth2-token.png)
![OAuth2 request](screenshots/15-oauth2-request.png)

### Rate limiting
![Rate limit login](screenshots/16-rate-limit-login.png)
![Rate limit products](screenshots/17-rate-limit-products.png)
