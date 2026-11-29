# Lumiere - Women's Sleepwear Store

Lumiere is a full-stack online store for women's sleepwear. The frontend is built with React, the backend is a REST API built with Node.js and Express, and the data is stored in MongoDB.

## Technologies

| Part | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, Tailwind CSS |
| Backend | Node.js, Express |
| Database | MongoDB (Atlas or local) with Mongoose |
| Authentication | JSON Web Tokens (JWT) and bcryptjs for password hashing |
| Security | CORS, express-rate-limit |

## Project structure

```
lumiere/
  backend/
    server.js            starts the server, connects to MongoDB
    app.js               Express app, middleware and routes
    config/
      db.js              MongoDB connection
      checkEnv.js        checks that .env is correct
      ensureAdmin.js     creates the first admin account
    models/
      User.js            name, email, passwordHash, role
      Product.js         name, description, price, category, imageUrl, stock
      Order.js           order number, items, totals, customer info, status
    routes/
      auth.js            register and login
      products.js        product CRUD
      orders.js          create orders, list orders, change status
      admin.js           dashboard statistics and user management
    middleware/
      auth.js            JWT check, optional auth, admin check
      rateLimit.js       request limits
    data/products.js     10 sample products
    seed.js              resets the products to the samples
  frontend/
    src/
      api.js             all calls to the backend
      context/Store.jsx  global state (cart, session, products, orders)
      pages/             Home, Shop, Product, Cart, Checkout, Account, Dashboard...
      components/        Layout, ProductCard, ProductImage...
```

## What I did on the backend

1. **Users and roles.** I added a `role` field to the User model (`user` or `admin`). Anyone who registers on the website is always a normal user. Nobody can make themselves admin from the website.
2. **First admin account.** When the server starts, `ensureAdmin.js` reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the `.env` file and creates the admin account if it does not exist yet.
3. **Protected product management.** Before, any logged-in user could add, edit or delete products. Now these routes need an admin. The admin check reads the role from the database on every request, so it cannot be faked by changing the token.
4. **Orders.** I created an `Order` model and the `/api/orders` routes. An order is saved in MongoDB with its items, totals, customer information and a status (Received, Processing, Shipped, Delivered, Cancelled).
5. **Server-side price calculation.** The server never trusts prices sent by the browser. It reads the real prices from the database and calculates the subtotal, the discount code, the delivery fee and the total itself.
6. **Stock management.** When an order is placed, the stock of each product goes down. This is done with an atomic MongoDB update, so the stock can never become negative, even if two customers buy the last item at the same time. If one item is out of stock, the whole order is refused and the stock already taken is given back. When an admin cancels an order, the stock is returned.
7. **Admin API.** The `/api/admin` routes give the dashboard its data: totals, revenue, sales for the last 7 days (MongoDB aggregation), top products, low stock products, and user management.
8. **Safer input.** Product routes only accept the allowed fields (name, description, price, category, imageUrl, stock). Ids are validated before any database query.
9. **Rate limiting.** A general limit protects the API, and a stricter limit on login protects against password guessing (only failed attempts are counted).
10. **Database not ready.** If MongoDB is not connected, the API answers with a clear 503 message instead of crashing, and the server keeps retrying the connection.

## API endpoints

| Method | Route | Access | Description |
|---|---|---|---|
| POST | /api/auth/register | public | create a customer account |
| POST | /api/auth/login | public | returns a JWT token and the user |
| GET | /api/products | public | list products |
| GET | /api/products/:id | public | one product |
| POST | /api/products | admin | create a product |
| PUT | /api/products/:id | admin | update a product |
| DELETE | /api/products/:id | admin | delete a product |
| POST | /api/orders | guest or user | place an order |
| GET | /api/orders/mine | logged-in user | my orders |
| GET | /api/orders | admin | all orders |
| PATCH | /api/orders/:id/status | admin | change the order status |
| GET | /api/admin/stats | admin | dashboard statistics |
| GET | /api/admin/users | admin | list users |
| PATCH | /api/admin/users/:id/role | admin | make a user admin or normal user |
| DELETE | /api/admin/users/:id | admin | delete a user |

## Frontend and backend integration

This is how the two parts work together.

### 1. One place for all API calls

Every request to the backend is in `frontend/src/api.js`. It has one `request()` function that:
- builds the URL from `VITE_API_URL` (default `http://localhost:3000/api`),
- sends the data as JSON,
- adds the header `Authorization: Bearer <token>` automatically when the user is logged in,
- turns server errors into normal JavaScript errors with the message from the backend, so the pages can show them to the user,
- shows "Cannot reach the server" if the backend is not running.

### 2. CORS

The frontend runs on port 5173 and the backend on port 3000, so the browser treats them as different origins. The backend uses the `cors` package and only accepts the address written in `CLIENT_ORIGIN` in the `.env` file.

### 3. Login and JWT

1. The user sends email and password to `POST /api/auth/login`.
2. The backend compares the password with the bcrypt hash and, if correct, returns a JWT signed with `JWT_SECRET`. The token contains the user id, email, name and role and expires after 1 hour.
3. The frontend saves the token in `localStorage` and keeps the name, email and role in the session inside `Store.jsx`.
4. For every protected request, the token is sent in the `Authorization` header. The `auth` middleware verifies it, and for admin routes the `requireAdmin` middleware checks the role in MongoDB.
5. If the token is expired (401), the frontend logs the user out and asks them to sign in again.

### 3b. Roles in the interface

The role is read from the token, so the header shows a "Dashboard" button only to admins. The `/dashboard` page also shows "Admins only" to normal users. This is only for the user experience. The real protection is on the server: even if someone opens the page by force, every `/api/admin` call is refused with 403 unless the database says the user is an admin.

### 4. Products

`Store.jsx` loads the products from `GET /api/products` when the app starts. The database stores the basic fields (name, price, stock, category...). The extra display fields (colors, sizes, material) come from `src/data/products.js` when the product name matches, or from default values for new products. Product photos are matched automatically by file name from `src/assets`, so adding a product with the same name as an image shows that image.

### 5. Checkout and orders

1. The cart is kept in the browser. At checkout the frontend sends only the product ids, quantities, size, color, customer information and the discount code to `POST /api/orders`. It does not send prices.
2. The backend finds the real products, checks the stock, takes the stock, calculates all totals and saves the order.
3. After the order is saved, the frontend reloads the product list, so the new stock is shown immediately in the shop.
4. Guests can order too. If the user is logged in, the order is linked to their account.

### 6. Admin dashboard

The page `frontend/src/pages/Dashboard.jsx` uses the admin API:
- **Overview:** `GET /api/admin/stats` gives revenue, order count, number of products and customers, a 7-day sales chart, top products, low stock and recent orders.
- **Products:** add, edit and delete products with the product routes. The product list refreshes after each change, so the shop updates too.
- **Orders:** list all orders, filter by status, open the details and change the status with `PATCH /api/orders/:id/status`. Cancelling an order gives the stock back and the shop list is refreshed.
- **Users:** change a user's role or delete a user. An admin cannot remove their own admin rights or delete their own account.

### 7. Error handling between the two parts

| Situation | Backend answer | What the frontend does |
|---|---|---|
| Backend not running | no answer | shows "Cannot reach the server" with a Try again button |
| MongoDB not connected | 503 | shows the message from the server |
| Bad data | 400 | shows the validation message |
| Not logged in or token expired | 401 | logs out and asks to sign in again |
| Not an admin | 403 | message "Admins only" |
| Product out of stock | 409 | shows which product has not enough stock |

## How to run the project

### 1. MongoDB (Atlas)

1. Create a free account and an M0 cluster on https://www.mongodb.com/cloud/atlas.
2. Database Access: create a user with a password and the role "Read and write to any database".
3. Network Access: add the IP address 0.0.0.0/0 (or your own IP).
4. Click Connect, then Drivers, and copy the connection string. Put your password in it and add the database name `lumiere` before the `?`.

You do not need to create the database or the collections by hand. Mongoose creates `users`, `products` and `orders` automatically. If you prefer a local MongoDB, use `mongodb://127.0.0.1:27017/lumiere`.

### 2. Backend

```bash
cd backend
npm install
npm run setup
```

Open `backend/.env` and fill it:

```
PORT=3000
MONGODB_URI=your_connection_string
JWT_SECRET=any_long_random_text
CLIENT_ORIGIN=http://localhost:5173
ADMIN_NAME= ....
ADMIN_EMAIL= ....
ADMIN_PASSWORD= ....
```

Then start it:

```bash
npm run dev
```

The terminal should show: server running, MongoDB connected, 10 sample products added (first time only), and the admin account created.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

### 4. Use the dashboard

Sign in with the admin email and password from the `.env` file. A "Dashboard" button appears in the header and opens `/dashboard`.

## Security notes

- Passwords are hashed with bcrypt and never stored or returned in plain text.
- The `.env` file is in `.gitignore` and must never be pushed to GitHub. Only `.env.example` is pushed.
- Prices and totals are always calculated on the server.
- Admin rights are checked on the server for every admin request.
- Login attempts are limited to protect against brute force.

## Possible improvements

- Online card payment (for example Stripe).
- Image upload for products.
- Show the customer's orders from the database in the Account page (the route `GET /api/orders/mine` already exists).
- Password reset by email.
