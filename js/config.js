// Use localhost only during local development; hosted visitors must use the deployed API.
const isLocalDevelopment = ['localhost', '127.0.0.1'].includes(window.location.hostname);

export const API_URL = isLocalDevelopment
  ? 'http://localhost:3000/api'
  : 'https://my-school-backend-q6cg.onrender.com/api';
