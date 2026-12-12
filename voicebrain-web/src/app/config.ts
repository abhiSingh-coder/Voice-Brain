const local = location.hostname === 'localhost';

// localhost -> your local API, anywhere else -> the live site
export const API_URL = local
  ? 'http://localhost:5155/api/v1'
  : 'https://voicebrain.runasp.net/api/v1';